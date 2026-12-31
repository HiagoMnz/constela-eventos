/* ============================================================
   CONSTELA EVENTOS — Ler planilhas
   ------------------------------------------------------------
   Peças usadas por quem importa uma planilha: a Rooming List
   (rooming-importar.js) e o Credenciamento
   (credenciamento-importar.js).

   1. Texto colado ou CSV → tabela (linhas e colunas)
   2. Arquivo do Excel (.xlsx) → tabela
   3. Conversões: data e CPF
   ============================================================ */


/* ------------------------------------------------------------
   1. TEXTO → TABELA
   ------------------------------------------------------------ */

/*
  Descobre o separador das colunas:
    - colou do Excel → TAB (\t)
    - CSV brasileiro → ponto e vírgula (;)
    - CSV americano  → vírgula (,)
*/
function descobrirSeparador(texto) {
  const primeiraLinha = texto.split('\n')[0];
  if (primeiraLinha.includes('\t')) return '\t';
  const pontoVirgula = primeiraLinha.split(';').length;
  const virgula = primeiraLinha.split(',').length;
  return pontoVirgula >= virgula ? ';' : ',';
}

/*
  Lê o texto caractere por caractere e monta as linhas.
  Por que não um simples split? Porque um campo pode estar
  entre aspas e ter o separador dentro dele:
      "Silva; Maria";123   → 2 colunas, não 3
  Aspas duplicadas ("") dentro de aspas valem por uma aspa.
*/
function lerTabela(texto) {
  const separador = descobrirSeparador(texto);
  const linhas = [];
  let linha = [];
  let campo = '';
  let dentroDeAspas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];

    if (dentroDeAspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }   // "" → "
      else if (c === '"') dentroDeAspas = false;
      else campo += c;
    } else if (c === '"' && campo === '') {
      dentroDeAspas = true;
    } else if (c === separador) {
      linha.push(campo); campo = '';
    } else if (c === '\n') {
      linha.push(campo); linhas.push(linha);
      linha = []; campo = '';
    } else if (c !== '\r') {        // \r = "fim de linha" do Windows: ignoramos
      campo += c;
    }
  }
  linha.push(campo);
  linhas.push(linha);

  // Remove linhas totalmente vazias e espaços nas pontas
  return linhas
    .map((l) => l.map((v) => v.trim()))
    .filter((l) => l.some((v) => v !== ''));
}

/*
  ARQUIVO CSV
  O Excel salva "CSV UTF-8" ou "CSV" (que usa outra tabela
  de letras, a windows-1252). Se lendo como UTF-8 aparecer
  o caractere "\uFFFD" (letra estragada), lemos de novo no outro
  formato. TextDecoder é quem transforma bytes em texto.
*/
async function lerArquivoCsv(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  let texto = new TextDecoder('utf-8').decode(bytes);
  if (texto.includes('\uFFFD')) texto = new TextDecoder('windows-1252').decode(bytes);
  return texto.replace(/^\uFEFF/, '');   // tira a "marca" invisível do início
}


/* ------------------------------------------------------------
   2. EXCEL → TABELA
   Usa a biblioteca ExcelJS, que só é baixada nessa hora
   (carregarExcelJS, no excel-comum.js).
   ------------------------------------------------------------ */

// O conteúdo de uma célula, sempre como texto
function textoDaCelula(celula) {
  let valor = celula.value;
  // Fórmula: interessa o resultado dela
  if (valor && typeof valor === 'object' && 'result' in valor) valor = valor.result;
  // A biblioteca entrega as datas em UTC: '2027-02-23T00:00...'
  if (valor instanceof Date) return isNaN(valor) ? '' : valor.toISOString().slice(0, 10);
  if (valor === null || valor === undefined || valor.error) return '';
  // Texto com partes em negrito, ou um link
  if (valor.richText) return valor.richText.map((parte) => parte.text).join('').trim();
  if (typeof valor === 'object') return valor.text ? textoDaCelula({ value: valor.text }) : '';
  return String(valor).trim();
}

// Devolve as abas do arquivo: [{ nome, tabela }], sem as vazias
async function lerArquivoExcel(arquivo) {
  await carregarExcelJS();
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(await arquivo.arrayBuffer());
  return livro.worksheets.filter((aba) => aba.state === 'visible').map((aba) => {
    const tabela = [];
    aba.eachRow((linha) => {
      const valores = [];
      linha.eachCell({ includeEmpty: true }, (celula, coluna) => {
        // Célula mesclada: o texto fica só na primeira
        valores[coluna - 1] = celula.isMerged && celula.master !== celula ? '' : textoDaCelula(celula);
      });
      if (valores.some(Boolean)) tabela.push(Array.from(valores, (valor) => valor || ''));
    });
    return { nome: aba.name, tabela };
  }).filter(({ tabela }) => tabela.length > 0);
}


/* ------------------------------------------------------------
   3. CONVERSÕES (texto da planilha → dado do sistema)
   ------------------------------------------------------------ */

/*
  Datas: aceita 23/02/2027, 23/02/27 e 2027-02-23.
  Devolve sempre no formato do sistema (2027-02-23),
  '' se vazia, ou null se não for uma data válida.
*/
function converterData(texto) {
  const t = String(texto).trim();
  if (!t) return '';

  let ano, mes, dia;
  let partes = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);   // dd/mm/aaaa
  if (partes) {
    [, dia, mes, ano] = partes;
    if (ano.length === 2) ano = '20' + ano;
  } else {
    partes = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);              // aaaa-mm-dd
    if (!partes) return null;
    [, ano, mes, dia] = partes;
  }

  const resultado = `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
  // Confere se a data existe (31/02 não existe!)
  const data = paraData(resultado);
  if (isNaN(data) || data.getDate() !== Number(dia) || data.getMonth() + 1 !== Number(mes)) return null;
  return resultado;
}

/*
  CPF: deixa só os números e coloca a máscara 000.000.000-00
  aos poucos, conforme a pessoa digita.
  slice(início, fim) recorta um pedaço do texto.
*/
function formatarCpf(texto) {
  const n = String(texto ?? '').replace(/\D/g, '').slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
  if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
}

/*
  O CPF tem os 2 últimos números calculados a partir dos 9
  primeiros (os "dígitos verificadores"). Refazemos a conta:
  cada número × um peso (10, 9, 8...), soma tudo, e o resto
  da divisão por 11 diz qual deveria ser o dígito.
*/
function digitosDoCpfConferem(numeros) {
  return [9, 10].every((tamanho) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(numeros[i]) * (tamanho + 1 - i);
    return (soma * 10) % 11 % 10 === Number(numeros[tamanho]);
  });
}

/*
  CPF: aceita 111.444.777-35 e 11144477735. Devolve com a
  máscara, '' se vazio, ou null se não for um CPF.

  Zeros à esquerda: numa célula de NÚMERO, o Excel transforma
  012.345.678-90 em 1234567890. Colocamos os zeros de volta,
  mas só se os dígitos verificadores conferirem: assim um CPF
  digitado pela metade não vira outro CPF.
*/
function converterCpf(texto) {
  const t = String(texto).trim();
  if (!t) return '';
  if (/[^\d.\-\s]/.test(t)) return null;      // letras, "1,23E+10", "#####"...
  const numeros = t.replace(/\D/g, '');
  if (numeros.length === 11) return formatarCpf(numeros);
  if (numeros.length < 8 || numeros.length > 11) return null;
  const completo = numeros.padStart(11, '0');
  return digitosDoCpfConferem(completo) ? formatarCpf(completo) : null;
}
