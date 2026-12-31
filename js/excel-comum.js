/* ============================================================
   CONSTELA EVENTOS — Peças que se repetem em todos os Excel
   ------------------------------------------------------------
   É o "irmão" do pdf-comum.js: a mesma faixa com o logo, as
   mesmas cores e os mesmos textos, só que em células.
   Usado por rooming-excel.js, estrutura-excel.js, malha-excel.js
   e vendas-exportar.js.

   A diferença importante para o PDF: aqui datas e valores são
   datas e números DE VERDADE. Assim a pessoa pode somar,
   ordenar e filtrar no Excel.

   Biblioteca: ExcelJS (js/vendor/exceljs.min.js). Ela é grande,
   então só é baixada quando alguém pede um Excel.

   1. Carregar a biblioteca
   2. Cores, datas e formatos
   3. Escrever nas células
   4. Cabeçalho com a marca e informações do evento
   5. Montar e baixar o arquivo
   ============================================================ */


/* ------------------------------------------------------------
   1. CARREGAR A BIBLIOTECA
   Cria uma tag <script> na hora. A Promise avisa quando chegou.
   ------------------------------------------------------------ */
let bibliotecaExcel = null;

function carregarExcelJS() {
  if (!bibliotecaExcel) {
    bibliotecaExcel = new Promise((pronto, falhou) => {
      const script = document.createElement('script');
      script.src = 'js/vendor/exceljs.min.js';
      script.onload = pronto;
      script.onerror = () => {
        bibliotecaExcel = null;            // deixa tentar de novo
        script.remove();
        falhou(new Error('Não foi possível carregar a biblioteca do Excel.'));
      };
      document.head.appendChild(script);
    });
  }
  return bibliotecaExcel;
}


/* ------------------------------------------------------------
   2. CORES, DATAS E FORMATOS
   ------------------------------------------------------------ */

// [27, 31, 59] → 'FF1B1F3B' (o FF do começo = sem transparência)
function corExcel(rgb) {
  return `FF${rgbEmCor(rgb).slice(1).toUpperCase()}`;
}

const FORMATO_EXCEL = {
  moeda: '"R$" #,##0.00',
  data: 'dd/mm/yyyy',
  dataHora: 'dd/mm hh:mm',
  hora: 'hh:mm',
};

/*
  '2027-02-23' (e '10:30') → data do Excel. Usamos Date.UTC
  porque a biblioteca ignora o fuso horário: sem isso, a data
  poderia sair um dia antes.
*/
function dataExcel(data, horario = '00:00') {
  if (!data) return null;
  const [ano, mes, dia] = data.split('-').map(Number);
  const [hora, minuto] = horario.split(':').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia, hora, minuto));
}

// Para o Excel, um horário é uma fração do dia: 12:00 = 0,5
function horaExcel(horario) {
  const [hora, minuto] = horario.split(':').map(Number);
  return (hora * 60 + minuto) / (24 * 60);
}

// 1 → 'A', 28 → 'AB'
function letraDaColuna(numero) {
  let letras = '';
  for (let n = numero; n > 0; n = Math.floor((n - 1) / 26)) {
    letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  }
  return letras;
}


/* ------------------------------------------------------------
   3. ESCREVER NAS CÉLULAS
   ------------------------------------------------------------ */

/*
  Escreve um valor na linha, da coluna "de" até "ate" (mescladas
  se forem diferentes). Opções do estilo:
    fundo, cor (RGB), negrito, italico, tamanho, alinhar
    ('left', 'center', 'right'), formato, borda, linhas (quantas
    linhas a célula ocupa para baixo)
*/
function escreverExcel(aba, linha, de, ate, valor, estilo = {}) {
  const ultimaLinha = linha + (estilo.linhas || 1) - 1;
  if (ate > de || ultimaLinha > linha) aba.mergeCells(linha, de, ultimaLinha, ate);

  const fio = { style: 'thin', color: { argb: corExcel(PDF_CORES.borda) } };
  const celula = aba.getCell(linha, de);
  // A borda precisa ir em todas as células mescladas, não só na 1ª
  for (let l = linha; l <= ultimaLinha; l++) {
    for (let c = de; c <= ate; c++) {
      const parte = aba.getCell(l, c);
      parte.font = {
        name: 'Calibri',
        size: estilo.tamanho || 10,
        bold: Boolean(estilo.negrito),
        italic: Boolean(estilo.italico),
        color: { argb: corExcel(estilo.cor || PDF_CORES.noite) },
      };
      parte.alignment = {
        vertical: 'middle',
        horizontal: estilo.alinhar || 'left',
        indent: estilo.alinhar === 'center' ? 0 : 1,      // respiro entre o texto e a borda
        wrapText: true,
      };
      if (estilo.fundo) {
        parte.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: corExcel(estilo.fundo) } };
      }
      if (estilo.borda !== false) parte.border = { top: fio, left: fio, bottom: fio, right: fio };
      if (estilo.formato) parte.numFmt = estilo.formato;
    }
  }
  celula.value = valor;
  return celula;
}

/*
  O Excel não aumenta sozinho a altura de linhas com células
  mescladas. Aqui calculamos quantas linhas de texto cabem na
  largura da coluna. textos = [[texto, largura], ...]
*/
function ajustarAltura(aba, linha, textos, minima = 18) {
  const quantas = ([texto, largura]) => String(texto ?? '').split('\n')
    .reduce((soma, parte) => soma + Math.max(1, Math.ceil(parte.length * 1.1 / largura)), 0);
  const altura = Math.max(minima, Math.max(1, ...textos.map(quantas)) * 13.5 + 4);
  // 409 é a altura máxima que o Excel aceita
  aba.getRow(linha).height = Math.min(409, Math.max(altura, aba.getRow(linha).height || 0));
}

// Soma das larguras das colunas "de" até "ate"
function larguraExcel(aba, de, ate) {
  let soma = 0;
  for (let c = de; c <= ate; c++) soma += aba.getColumn(c).width;
  return soma;
}

// Os títulos das colunas: fundo escuro, como no PDF
function escreverTitulosExcel(aba, linha, titulos) {
  titulos.forEach((titulo, i) => escreverExcel(aba, linha, i + 1, i + 1, titulo, {
    fundo: PDF_CORES.noite, cor: PDF_CORES.linho, negrito: true, alinhar: 'center',
  }));
  ajustarAltura(aba, linha, titulos.map((t, i) => [t, aba.getColumn(i + 1).width]), 22);
}

/*
  As linhas de total: o rótulo vai de "de" até "ate" e o valor na
  coluna seguinte. totais = [{ rotulo, valor, destaque }]
  Devolve o número da próxima linha livre.
*/
function escreverTotaisExcel(aba, linha, de, ate, totais) {
  totais.forEach(({ rotulo, valor, destaque }) => {
    const estilo = destaque
      ? { fundo: PDF_CORES.noite, cor: PDF_CORES.linho, negrito: true, alinhar: 'right' }
      : { alinhar: 'right' };
    escreverExcel(aba, linha, de, ate, rotulo, estilo);
    escreverExcel(aba, linha, ate + 1, ate + 1, valor, { ...estilo, formato: FORMATO_EXCEL.moeda });
    ajustarAltura(aba, linha, [[rotulo, larguraExcel(aba, de, ate)]]);
    linha++;
  });
  return linha;
}


/* ------------------------------------------------------------
   4. CABEÇALHO E INFORMAÇÕES
   ------------------------------------------------------------ */

/*
  O Excel só aceita imagem PNG ou JPG. Então DESENHAMOS a marca
  num <canvas> (uma folha de desenho do navegador) e pegamos o
  resultado como PNG. Fica no dobro do tamanho, para não borrar.
  Devolve { base64, largura, altura } em pixels de tela.
*/
async function desenharMarcaExcel() {
  const tela = document.createElement('canvas');
  const pincel = tela.getContext('2d');
  const altura = 40;

  if (usaMarcaConstela()) {
    tela.width = tela.height = altura * 2;
    pincel.fillStyle = rgbEmCor(PDF_CORES.estrela);
    pincel.beginPath();
    // A mesma estrela de 4 pontas do pdf-comum.js
    for (let i = 0; i < 8; i++) {
      const angulo = (Math.PI / 4) * i - Math.PI / 2;
      const raio = i % 2 === 0 ? altura : altura * 0.22;
      pincel.lineTo(altura + raio * Math.cos(angulo), altura + raio * Math.sin(angulo));
    }
    pincel.fill();
    return { base64: tela.toDataURL('image/png'), largura: altura, altura };
  }
  if (!AGENCIA.logo) return null;

  const logo = new Image();
  logo.src = AGENCIA.logo;
  await logo.decode();
  const escala = Math.min(110 / logo.naturalWidth, 34 / logo.naturalHeight);
  const [l, a] = [logo.naturalWidth * escala, logo.naturalHeight * escala];
  const largura = Math.ceil(l) + 10;
  tela.width = largura * 2;
  tela.height = altura * 2;
  pincel.scale(2, 2);
  pincel.fillStyle = '#FFFFFF';            // quadro branco, como no PDF
  pincel.fillRect(0, 0, largura, altura);
  pincel.drawImage(logo, 5, (altura - a) / 2, l, a);
  return { base64: tela.toDataURL('image/png'), largura, altura };
}

/*
  Faixa escura do topo (linhas 1 e 2): marca à esquerda, título
  e versão à direita.
*/
async function escreverCabecalhoExcel(livro, aba, colunas, titulo, subtitulo) {
  const meio = metadeDasColunas(aba, colunas);
  aba.getRow(1).height = 26;
  aba.getRow(2).height = 20;

  const faixa = { fundo: PDF_CORES.noite, borda: false };
  const marca = await desenharMarcaExcel();
  // O recuo (indent) deixa espaço para a imagem. Cada nível tem uns 9 pixels
  const recuo = marca ? Math.ceil((marca.largura + 18) / 9) : 1;
  const nome = escreverExcel(aba, 1, 1, meio, AGENCIA.nome,
    { ...faixa, cor: PDF_CORES.linho, negrito: true, tamanho: 15, linhas: 2 });
  nome.alignment = { vertical: 'middle', horizontal: 'left', indent: recuo };

  escreverExcel(aba, 1, meio + 1, colunas, titulo,
    { ...faixa, cor: PDF_CORES.linho, negrito: true, tamanho: 14, alinhar: 'right' });
  escreverExcel(aba, 2, meio + 1, colunas, subtitulo.toUpperCase(),
    { ...faixa, cor: PDF_CORES.estrelaNoEscuro, tamanho: 9, alinhar: 'right' });

  if (marca) {
    const imagem = livro.addImage({ base64: marca.base64, extension: 'png' });
    // Posição em EMU, a medida do Excel: 1 pixel = 9525
    aba.addImage(imagem, {
      tl: { nativeCol: 0, nativeColOff: 8 * 9525, nativeRow: 0, nativeRowOff: 10 * 9525 },
      ext: { width: marca.largura, height: marca.altura },
      editAs: 'oneCell',
    });
  }
}

// A coluna onde termina a metade esquerda da planilha
function metadeDasColunas(aba, colunas) {
  const total = larguraExcel(aba, 1, colunas);
  let coluna = 1;
  while (coluna < colunas - 1 && larguraExcel(aba, 1, coluna + 1) <= total * 0.55) coluna++;
  return coluna;
}

/*
  "RÓTULO  valor" em duas colunas, a partir da linha 4.
    pares    → [[rótulo, valor], ...], preenchidos de cima para
               baixo: metade à esquerda e metade à direita
    inteiros → os compridos, que usam a largura toda
  Devolve o número da próxima linha livre.
*/
function escreverInformacoesExcel(aba, colunas, pares, inteiros = []) {
  const meio = metadeDasColunas(aba, colunas);
  const escrever = (linha, de, ate, [rotulo, valor]) => {
    const texto = String(valor || '—');
    escreverExcel(aba, linha, de, ate, {
      // richText = um texto com mais de um estilo na mesma célula
      richText: [
        { text: `${rotulo.toUpperCase()}   `, font: { name: 'Calibri', size: 8, bold: true, color: { argb: corExcel(PDF_CORES.cinza) } } },
        { text: texto, font: { name: 'Calibri', size: 10, color: { argb: corExcel(PDF_CORES.noite) } } },
      ],
    }, { borda: false });
    ajustarAltura(aba, linha, [[`${rotulo}   ${texto}`, larguraExcel(aba, de, ate)]], 16);
  };

  let linha = 4;
  const porLado = Math.ceil(pares.length / 2);
  for (let i = 0; i < porLado; i++) {
    escrever(linha, 1, meio, pares[i]);
    if (pares[i + porLado]) escrever(linha, meio + 1, colunas, pares[i + porLado]);
    linha++;
  }
  inteiros.forEach((par) => {
    escrever(linha, 1, colunas, par);
    linha++;
  });

  // Fio dourado separando as informações da tabela
  aba.getRow(linha).height = 8;
  for (let c = 1; c <= colunas; c++) {
    aba.getCell(linha, c).border = { top: { style: 'medium', color: { argb: corExcel(PDF_CORES.estrela) } } };
  }
  return linha + 1;
}


/* ------------------------------------------------------------
   5. MONTAR E BAIXAR
   ------------------------------------------------------------ */

/*
  Cria o arquivo com uma aba, já pronta para imprimir em A4.
  larguras = a de cada coluna, em caracteres.
*/
async function criarExcel(nomeDaAba, larguras, opcoes) {
  const livro = await criarLivroExcel();
  return { livro, aba: acrescentarAbaExcel(livro, nomeDaAba, larguras, opcoes) };
}

// Para arquivos com mais de uma aba: o livro primeiro, depois cada aba
async function criarLivroExcel() {
  await carregarExcelJS();
  const livro = new ExcelJS.Workbook();
  livro.creator = AGENCIA.nome;
  livro.created = new Date();
  return livro;
}

function acrescentarAbaExcel(livro, nomeDaAba, larguras, { deitada = true } = {}) {
  const aba = livro.addWorksheet(nomeDaAba, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,                        // 9 = A4
      orientation: deitada ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,                       // a largura cabe em 1 folha...
      fitToHeight: 0,                      // ...e a altura usa quantas precisar
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.6, header: 0.2, footer: 0.3 },
    },
  });
  larguras.forEach((largura, i) => { aba.getColumn(i + 1).width = largura; });

  // Rodapé da impressão. No Excel, & é um código: "&&" escreve um & normal
  const contato = [AGENCIA.nome, AGENCIA.email_contato, `Gerado em ${new Date().toLocaleDateString('pt-BR')}`]
    .filter(Boolean).join(' · ').replace(/&/g, '&&');
  aba.headerFooter.oddFooter = `&L&8${contato}&R&8Página &P de &N`;
  return aba;
}

/*
  Os títulos das colunas ficam parados ao rolar e se repetem em
  cada folha impressa. Se o topo for alto demais (muitos filtros),
  não congelamos: ele tomaria a tela toda.
*/
function fixarTitulosExcel(aba, linha) {
  let altura = 0;
  for (let l = 1; l <= linha; l++) altura += aba.getRow(l).height || 15;
  if (altura <= 230) aba.views = [{ state: 'frozen', ySplit: linha, showGridLines: false }];
  aba.pageSetup.printTitlesRow = `${linha}:${linha}`;
}

async function baixarExcel(livro, nome) {
  const conteudo = await livro.xlsx.writeBuffer();
  const arquivo = new Blob([conteudo],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(arquivo);
  link.download = `${nome}.xlsx`;
  link.click();
  // Libera a memória um pouco depois (dá tempo do download começar)
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/*
  Usada nas janelas de exportar: o Excel demora um instante, então
  o botão fica desligado e a janela só fecha quando dá certo.
*/
async function exportarExcelDaJanela(janela, botao, areaDoErro, gerar) {
  botao.disabled = true;
  areaDoErro.textContent = '';
  try {
    await gerar();
    janela.close();
  } catch (falha) {
    console.error(falha);
    areaDoErro.textContent = 'Não foi possível gerar o Excel. Confira a internet e tente de novo.';
  } finally {
    botao.disabled = false;
  }
}
