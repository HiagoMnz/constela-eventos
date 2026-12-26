/* ============================================================
   CONSTELA EVENTOS — Importar vários quartos de uma vez
   ------------------------------------------------------------
   A IDEIA: o agente preenche uma planilha simples, em que
   CADA LINHA É UM QUARTO, copia as linhas no Excel e cola
   aqui (também aceita um arquivo CSV).

     Categoria | Tipo | Camas | Hóspede 1 | CPF 1 ... Hóspede 4 | CPF 4 | Check-in | Check-out

   Só Categoria e Hóspede 1 são obrigatórios:
     - Tipo vazio   → conta os nomes (2 nomes = Duplo)
     - Datas vazias → usa as datas padrão do hotel
     - CPF vazio    → pode completar depois, no quarto
   Planilhas antigas, sem as colunas de CPF, continuam valendo.
   Nascimento e contatos são completados depois, no próprio
   quarto (botão de editar).

   Por que "copiar e colar" e não abrir o .xlsx direto?
   Quando você copia células do Excel, ele entrega um TEXTO
   simples: colunas separadas por TAB e linhas por ENTER.
   Isso o JavaScript lê sem nenhuma biblioteca.

   O caminho dos dados:
     texto colado → linhas e colunas (lerTabela)
                  → quartos (interpretarLinhas)
                  → resumo do que será importado
                  → botão Importar (adiciona na rooming)

   Este arquivo usa funções e variáveis do rooming.js
   (rooming, OCUPACOES, salvar...), carregado antes dele.
   ============================================================ */


/* ------------------------------------------------------------
   1. AS COLUNAS DA PLANILHA
   Para cada coluna: o título no modelo e os "apelidos"
   aceitos no cabeçalho (sem acento e minúsculos). Assim a
   importação entende "Hospede 1", "Nome 1" ou "Hóspede".
   A ORDEM aqui é a ordem do modelo (a planilha que o
   rooming-modelo.js baixa).
   ------------------------------------------------------------ */
const COLUNAS_IMPORTACAO = [
  { chave: 'categoria',  titulo: 'Categoria',  apelidos: ['categoria', 'categoria do quarto'] },
  { chave: 'tipo',       titulo: 'Tipo',       apelidos: ['tipo', 'ocupacao', 'tipo de quarto', 'acomodacao'] },
  { chave: 'camas',      titulo: 'Camas',      apelidos: ['camas', 'cama', 'disposicao das camas', 'disposicao', 'tipo de cama'] },
  { chave: 'hospede1',   titulo: 'Hóspede 1',  apelidos: ['hospede 1', 'hospede1', 'nome 1', 'hospede', 'nome'] },
  { chave: 'cpf1',       titulo: 'CPF 1',      apelidos: ['cpf 1', 'cpf1'] },
  { chave: 'hospede2',   titulo: 'Hóspede 2',  apelidos: ['hospede 2', 'hospede2', 'nome 2'] },
  { chave: 'cpf2',       titulo: 'CPF 2',      apelidos: ['cpf 2', 'cpf2'] },
  { chave: 'hospede3',   titulo: 'Hóspede 3',  apelidos: ['hospede 3', 'hospede3', 'nome 3'] },
  { chave: 'cpf3',       titulo: 'CPF 3',      apelidos: ['cpf 3', 'cpf3'] },
  { chave: 'hospede4',   titulo: 'Hóspede 4',  apelidos: ['hospede 4', 'hospede4', 'nome 4'] },
  { chave: 'cpf4',       titulo: 'CPF 4',      apelidos: ['cpf 4', 'cpf4'] },
  { chave: 'checkin',    titulo: 'Check-in',   apelidos: ['check-in', 'checkin', 'check in', 'entrada'] },
  { chave: 'checkout',   titulo: 'Check-out',  apelidos: ['check-out', 'checkout', 'check out', 'saida'] },
  { chave: 'observacao', titulo: 'Observações', apelidos: ['observacoes', 'observacao', 'obs'] },
];

// A ordem do modelo ANTIGO, sem CPF (para colagens sem cabeçalho)
const COLUNAS_SEM_CPF = COLUNAS_IMPORTACAO.filter((c) => !c.chave.startsWith('cpf'));

/*
  Apelidos aceitos para o TIPO de quarto.
  Ex.: "DBL", "duplo", "Double" e "2" viram 'duplo'.
*/
const APELIDOS_TIPO = {
  single: ['single', 'sgl', 'individual', 'simples', '1'],
  duplo: ['duplo', 'dbl', 'double', 'casal', 'twin', '2'],
  triplo: ['triplo', 'tpl', 'triple', '3'],
  quadruplo: ['quadruplo', 'qpl', 'quad', 'quadruple', '4'],
};


/* ------------------------------------------------------------
   2. TEXTO → TABELA (linhas e colunas)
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


/* ------------------------------------------------------------
   3. CONVERSÕES (texto da planilha → dado do sistema)
   ------------------------------------------------------------ */

// "duplo", "DBL", "2"... → 'duplo'. Desconhecido → null
function converterTipo(texto) {
  const t = normalizarTexto(texto);
  if (!t) return null;
  for (const [chave, apelidos] of Object.entries(APELIDOS_TIPO)) {
    if (apelidos.includes(t)) return chave;
  }
  return 'invalido';
}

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
  Camas: compara com a lista DISPOSICOES_CAMAS aceitando
  pequenas diferenças de escrita. Para comparar, deixamos
  os dois textos "no mesmo formato":
    - sem acento e minúsculo   (normalizarTexto)
    - hífen vira espaço        ("sofá-cama" = "sofa cama")
    - tira zeros à esquerda    ("01 cama" = "1 cama")
    - um espaço só entre palavras
  Devolve o texto oficial da lista, '' se vazio, ou null se
  não reconhecer.
*/
function padronizarCamas(texto) {
  return normalizarTexto(texto)
    .replace(/-/g, ' ')
    .replace(/\b0+(\d)/g, '$1')
    .replace(/\s+/g, ' ');
}

function converterCamas(texto) {
  if (!String(texto).trim()) return '';
  const procurado = padronizarCamas(texto);
  const achado = DISPOSICOES_CAMAS.find((opcao) => padronizarCamas(opcao) === procurado);
  return achado || null;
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

function buscarCategoriaPorNome(nome) {
  return rooming.categorias.find((c) => normalizarTexto(c.nome) === normalizarTexto(nome));
}


/* ------------------------------------------------------------
   4. TABELA → QUARTOS (uma linha = um quarto)
   ------------------------------------------------------------ */

/*
  Qual coluna do cabeçalho tem o CPF de cada hóspede?
    - com número ("CPF 2", "CPF do hóspede 2") → hóspede 2
    - só "CPF" → o hóspede mais próximo à ESQUERDA dela
      (Hóspede 1 | CPF | Hóspede 2 | CPF)
  Preenche posicao.cpf1 ... posicao.cpf4.
*/
function acharColunasDeCpf(cabecalho, posicao) {
  let hospedeAnterior = 1;
  cabecalho.forEach((titulo, i) => {
    for (let n = 1; n <= 4; n++) {
      if (posicao[`hospede${n}`] === i) hospedeAnterior = n;
    }
    if (!titulo.includes('cpf')) return;
    const numero = titulo.match(/[1-4]/);
    const chave = `cpf${numero ? numero[0] : hospedeAnterior}`;
    if (posicao[chave] === -1) posicao[chave] = i;
  });
}

/*
  Colou SEM cabeçalho: é a ordem nova (com CPF) ou a antiga?
  Na nova, as colunas 5 e 7 são CPF; na antiga, são os nomes
  dos hóspedes 2 e 4. Então:
    - tem letras ali            → antiga
    - tem um CPF ali            → nova
    - nada ali: a antiga só tem 10 colunas; mais que isso → nova
*/
function colunasSemCabecalho(tabela) {
  const valores = tabela.flatMap((l) => [l[4], l[6]]).filter(Boolean);
  if (valores.some((v) => /[a-z]/.test(normalizarTexto(v)))) return COLUNAS_SEM_CPF;
  const passaDaAntiga = tabela.some((l) => l.slice(COLUNAS_SEM_CPF.length).some((v) => v !== ''));
  return valores.length > 0 || passaDaAntiga ? COLUNAS_IMPORTACAO : COLUNAS_SEM_CPF;
}

/*
  A planilha modelo tem o logo, o hotel e as datas ACIMA dos
  títulos das colunas. Se a pessoa copiar a planilha inteira,
  essas linhas vêm junto: aqui pulamos direto para a linha que
  tem "Categoria" e "Hóspede 1". Não achou? Devolve tudo.
*/
function pularTopoDaPlanilha(tabela) {
  const [categoria, hospede1] = ['categoria', 'hospede1']
    .map((chave) => COLUNAS_IMPORTACAO.find((c) => c.chave === chave).apelidos);
  const inicio = tabela.slice(0, 15).findIndex((linha) => {
    const titulos = linha.map(normalizarTexto);
    return titulos.some((t) => categoria.includes(t)) && titulos.some((t) => hospede1.includes(t));
  });
  return inicio > 0 ? tabela.slice(inicio) : tabela;
}

function interpretarLinhas(tabelaColada) {
  const problemas = [];
  const tabela = pularTopoDaPlanilha(tabelaColada);

  // A primeira linha é cabeçalho? (tem alguma coluna conhecida)
  const cabecalho = tabela[0].map(normalizarTexto);
  const temCabecalho = cabecalho.some((v) => COLUNAS_IMPORTACAO.some((c) => c.apelidos.includes(v)));

  // posicao['hospede1'] = em qual coluna está o Hóspede 1
  const posicao = {};
  if (temCabecalho) {
    COLUNAS_IMPORTACAO.forEach((coluna) => {
      posicao[coluna.chave] = cabecalho.findIndex((v) => coluna.apelidos.includes(v));
    });
    acharColunasDeCpf(cabecalho, posicao);
  } else {
    // sem cabeçalho: ordem do modelo
    colunasSemCabecalho(tabela).forEach((coluna, i) => { posicao[coluna.chave] = i; });
  }

  if (temCabecalho && posicao.hospede1 === -1) {
    return { quartos: [], problemas: ['Não encontrei a coluna "Hóspede 1" no cabeçalho.'] };
  }

  const linhasDeDados = temCabecalho ? tabela.slice(1) : tabela;

  // Pega o valor de uma coluna numa linha (ou '' se não existir)
  const valor = (linha, chave) => (posicao[chave] >= 0 ? linha[posicao[chave]] || '' : '');

  const quartos = [];
  linhasDeDados.forEach((linha, i) => {
    // Para avisar "Quarto 5 (MARIA SILVA): ...". Não usamos o número da
    // linha do Excel porque o texto colado não diz em que linha começou.
    const primeiroNome = valor(linha, 'hospede1').toUpperCase();
    const onde = `Quarto ${i + 1}${primeiroNome ? ` (${primeiroNome})` : ''}`;
    const erros = [];

    // Hóspedes: cada nome com o SEU CPF, só os que têm nome
    const hospedes = [];
    for (let n = 1; n <= 4; n++) {
      const nome = valor(linha, `hospede${n}`).toUpperCase();
      const textoCpf = valor(linha, `cpf${n}`);
      const cpf = converterCpf(textoCpf);
      if (cpf === null) {
        erros.push(`${onde}: CPF ${n} "${textoCpf}" inválido (confira os 11 números; no Excel, use a coluna como Texto)`);
      } else if (cpf && !nome) {
        erros.push(`${onde}: CPF ${n} preenchido sem o nome do hóspede ${n}`);
      }
      if (nome) hospedes.push({ nome, cpf: cpf || '', nascimento: '', email: '', telefone: '' });
    }

    // Tipo: o da planilha, ou deduzido pela quantidade de nomes
    let tipo = converterTipo(valor(linha, 'tipo'));
    if (tipo === 'invalido') {
      erros.push(`${onde}: tipo "${valor(linha, 'tipo')}" desconhecido`);
    } else if (!tipo) {
      if (hospedes.length === 0) erros.push(`${onde}: sem hóspede e sem tipo`);
      else tipo = OCUPACOES[hospedes.length - 1].chave;
    }
    const ocupacao = buscarOcupacao(tipo);
    if (ocupacao && hospedes.length > ocupacao.vagas) {
      erros.push(`${onde}: ${hospedes.length} hóspedes não cabem em um ${ocupacao.rotulo}`);
    }

    // Categoria: vazia → só aceita se o hotel tiver UMA categoria
    const nomeCategoria = valor(linha, 'categoria');
    let categoria = null;
    if (nomeCategoria) {
      categoria = buscarCategoriaPorNome(nomeCategoria);
      if (!categoria) erros.push(`${onde}: categoria "${nomeCategoria}" não existe neste hotel`);
    } else if (rooming.categorias.length === 1) {
      categoria = rooming.categorias[0];
    } else {
      erros.push(`${onde}: falta a categoria`);
    }

    // Camas (opcional, mas se preencher tem que ser da lista)
    const camas = converterCamas(valor(linha, 'camas'));
    if (camas === null) erros.push(`${onde}: camas "${valor(linha, 'camas')}" não está na lista`);

    // Datas (vazia = padrão do hotel)
    const checkin = converterData(valor(linha, 'checkin'));
    const checkout = converterData(valor(linha, 'checkout'));
    if (checkin === null) erros.push(`${onde}: check-in inválido (use dd/mm/aaaa)`);
    if (checkout === null) erros.push(`${onde}: check-out inválido (use dd/mm/aaaa)`);
    const entrada = checkin || rooming.checkin;
    const saida = checkout || rooming.checkout;
    if (checkin !== null && checkout !== null) {
      if (!entrada || !saida) erros.push(`${onde}: sem datas (e o hotel não tem data padrão)`);
      else if (saida <= entrada) erros.push(`${onde}: check-out antes do check-in`);
    }

    if (erros.length > 0) {
      problemas.push(...erros);
      return;      // linha com problema não é importada
    }

    quartos.push({
      id: novoId(),
      tipo,
      categoriaId: categoria.id,
      camas,
      // igual ao padrão → guarda vazio (acompanha o padrão)
      checkin: checkin === rooming.checkin ? '' : checkin,
      checkout: checkout === rooming.checkout ? '' : checkout,
      observacao: valor(linha, 'observacao'),
      hospedes,
    });
  });

  return { quartos, problemas };
}


/* ------------------------------------------------------------
   5. A JANELA "IMPORTAR QUARTOS"
   ------------------------------------------------------------ */
const janelaImportar = document.querySelector('#janela-importar');
const formImportar = document.querySelector('#form-importar');
const textoImportar = document.querySelector('#importar-texto');
const arquivoImportar = document.querySelector('#importar-arquivo');
const resultadoImportar = document.querySelector('#importar-resultado');
const botaoConfirmarImportacao = document.querySelector('#botao-confirmar-importacao');
const nomeArquivo = document.querySelector('#importar-nome-arquivo');

let quartosParaImportar = [];

function abrirImportar() {
  if (!rooming.hotel) {
    alert('Antes de importar, preencha os dados do hotel (categorias e datas).');
    abrirConfig();
    return;
  }
  textoImportar.value = '';
  arquivoImportar.value = '';
  nomeArquivo.textContent = '';
  mostrarResultadoImportacao({ quartos: [], problemas: [] });
  janelaImportar.showModal();
}

// Lê o que está na caixa de texto e mostra o resultado
function analisarTextoImportado() {
  const texto = textoImportar.value;
  mostrarResultadoImportacao(texto.trim() ? interpretarLinhas(lerTabela(texto)) : { quartos: [], problemas: [] });
}

function mostrarResultadoImportacao({ quartos, problemas }) {
  quartosParaImportar = quartos;
  botaoConfirmarImportacao.disabled = quartos.length === 0;
  botaoConfirmarImportacao.textContent = quartos.length > 0
    ? `Importar ${quartos.length} ${quartos.length === 1 ? 'quarto' : 'quartos'}`
    : 'Importar';

  resultadoImportar.innerHTML = '';
  if (quartos.length === 0 && problemas.length === 0) return;

  if (quartos.length > 0) {
    const hospedes = quartos.reduce((soma, q) => soma + q.hospedes.length, 0);
    const comCpf = quartos.reduce((soma, q) => soma + q.hospedes.filter((h) => h.cpf).length, 0);
    const porTipo = {};
    OCUPACOES.forEach((o) => { porTipo[o.chave] = quartos.filter((q) => q.tipo === o.chave).length; });
    resultadoImportar.appendChild(criar('p', 'importar__ok',
      `✓ ${quartos.length} ${quartos.length === 1 ? 'quarto pronto' : 'quartos prontos'} ` +
      `(${textoPorTipo(porTipo)}) com ${hospedes} ${hospedes === 1 ? 'hóspede' : 'hóspedes'}` +
      (comCpf > 0 ? `, ${comCpf} com CPF` : '')));
  }

  if (problemas.length > 0) {
    resultadoImportar.appendChild(criar('p', 'texto-alerta',
      `${problemas.length} ${problemas.length === 1 ? 'linha não será importada' : 'linhas não serão importadas'}:`));
    const lista = criar('ul', 'importar__problemas');
    problemas.forEach((p) => lista.appendChild(criar('li', '', p)));
    resultadoImportar.appendChild(lista);
  }
}

// Analisa enquanto cola/digita
textoImportar.addEventListener('input', analisarTextoImportado);

/*
  ARQUIVO CSV
  O Excel salva "CSV UTF-8" ou "CSV" (que usa outra tabela
  de letras, a windows-1252). Se lendo como UTF-8 aparecer
  o caractere "�" (letra estragada), lemos de novo no outro
  formato. TextDecoder é quem transforma bytes em texto.
  "async/await" = "espere o arquivo ser lido antes de seguir".
*/
arquivoImportar.addEventListener('change', async () => {
  const arquivo = arquivoImportar.files[0];
  if (!arquivo) return;

  const bytes = await arquivo.arrayBuffer();
  let texto = new TextDecoder('utf-8').decode(bytes);
  if (texto.includes('\uFFFD')) texto = new TextDecoder('windows-1252').decode(bytes);
  texto = texto.replace(/^\uFEFF/, '');   // tira a "marca" invisível do início

  nomeArquivo.textContent = arquivo.name;
  textoImportar.value = texto;
  analisarTextoImportado();
});

formImportar.addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;
  if (quartosParaImportar.length === 0) {
    e.preventDefault();
    return;
  }
  rooming.quartos.push(...quartosParaImportar);   // "..." coloca todos de uma vez
  salvar();
  mostrarTudo();
});

document.querySelector('#botao-importar').addEventListener('click', abrirImportar);
