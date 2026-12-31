/* ============================================================
   CONSTELA EVENTOS — Importar pessoas para o Credenciamento
   ------------------------------------------------------------
   Aceita um arquivo do Excel (.xlsx), um CSV ou linhas coladas.
   Nada é gravado antes de a pessoa ver o resumo e confirmar.

   1. Achar as colunas
   2. Linhas → pessoas
   3. A janela

   Ler o arquivo e converter data e CPF fica no planilha-comum.js.
   ============================================================ */


/* ------------------------------------------------------------
   1. AS COLUNAS
   Os títulos aceitos, sem acento e minúsculos. A planilha pode
   ter logo e textos em cima: procuramos a linha dos títulos.
   O que o site não acertar, a pessoa escolhe na janela.
   ------------------------------------------------------------ */
const TITULOS_DE_NOME = ['nome completo', 'nome', 'nome do participante', 'nome do hospede', 'nome do convidado',
  'participante', 'hospede', 'convidado', 'passageiro', 'pax', 'name'];

const CAMPOS_DA_PLANILHA = [
  { chave: 'nome', rotulo: 'Nome', aceita: null },
  { chave: 'cpf', rotulo: 'CPF', aceita: /\bcpf\b/ },
  { chave: 'nascimento', rotulo: 'Data de nascimento', aceita: /\bnasc|aniversario|^d\.?n\.?$/ },
  { chave: 'grupo', rotulo: 'Grupo', aceita: /^(grupo|empresa|equipe|filial|setor|delegacao)\b/ },
  { chave: 'tipo', rotulo: 'Tipo', aceita: /^(tipo|categoria)( de (participante|pax|convidado))?$|^participante$/ },
  { chave: 'observacao', rotulo: 'Observação', aceita: /^obs/ },
];

const arrumarTitulo = (titulo) => normalizarTexto(titulo).replace(/[:*]/g, '').replace(/\s+/g, ' ').trim();

/*
  Acha a linha dos títulos: { inicio, titulos, nome }.
    titulos → um para cada coluna. Se houver uma segunda linha de
              títulos ("Camiseta" em cima, "Tamanho" embaixo),
              junta os dois: "Camiseta - Tamanho"
    nome    → o título da coluna do nome
*/
function acharCabecalho(tabela) {
  for (let i = 0; i < Math.min(tabela.length, 20); i++) {
    const arrumados = tabela[i].map(arrumarTitulo);
    // Pela ordem da lista: "Nome completo" ganha de "Participante"
    const aceito = TITULOS_DE_NOME.find((titulo) => arrumados.includes(titulo));
    if (aceito) {
      const coluna = arrumados.indexOf(aceito);
      const seguinte = tabela[i + 1] || [];
      const temSegunda = !seguinte[coluna] && seguinte.some((texto) => /\p{L}/u.test(texto));
      let ultimo = '';
      const total = Math.max(tabela[i].length, temSegunda ? seguinte.length : 0);
      const titulos = Array.from({ length: total }, (_, c) => {
        const [cima, baixo] = [tabela[i][c] || '', (temSegunda && seguinte[c]) || ''];
        if (cima) ultimo = cima;
        return baixo ? `${ultimo} - ${baixo}` : cima;
      });
      return { inicio: i + (temSegunda ? 2 : 1), titulos, nome: titulos[coluna] };
    }
  }
  return null;
}

/*
  Junta as abas em uma lista só: [{ titulos, linhas }]. Entram as
  que têm a MESMA coluna de nome da primeira: assim uma aba de
  resumo ou de estoque não vira gente.
*/
function lerAbas(abas) {
  const lidas = abas.map(({ tabela }) => ({ tabela, cabecalho: acharCabecalho(tabela) }));
  const principal = lidas.find(({ cabecalho }) => cabecalho);
  if (!principal) {
    // Sem títulos: a ordem Nome, CPF, Nascimento
    const titulos = Array.from({ length: Math.max(0, ...abas.map(({ tabela }) => (tabela[0] || []).length)) },
      (_, i) => ['Nome', 'CPF', 'Data de nascimento'][i] || `Coluna ${i + 1}`);
    return { partes: abas.map(({ tabela }) => ({ titulos, linhas: tabela })), comTitulos: false };
  }
  return {
    partes: lidas.filter(({ cabecalho }) => cabecalho && cabecalho.nome === principal.cabecalho.nome)
      .map(({ tabela, cabecalho }) => ({ titulos: cabecalho.titulos, linhas: tabela.slice(cabecalho.inicio) })),
    nome: principal.cabecalho.nome,
    comTitulos: true,
  };
}

// Os títulos de todas as abas, sem repetir
const titulosDasPartes = (partes) => [...new Set(partes.flatMap(({ titulos }) => titulos).filter(Boolean))];

function acharOpcao(nome, texto) {
  return opcoesDoItem(nome).find((item) => item.opcao && normalizarTexto(item.opcao) === normalizarTexto(texto));
}

/*
  O palpite do site: { nome: 'Nome Completo', cpf: 'CPF', ... }.
  Para um item com tamanhos, vale a coluna que tem o nome dele no
  título e em que mais linhas têm um tamanho conhecido.
*/
function sugerirColunas({ partes, nome }) {
  const titulos = titulosDasPartes(partes);
  const escolha = { nome: nome || 'Nome' };
  CAMPOS_DA_PLANILHA.filter(({ aceita }) => aceita).forEach(({ chave, aceita }) => {
    escolha[chave] = titulos.find((titulo) => titulo !== escolha.nome && aceita.test(arrumarTitulo(titulo))) || '';
  });
  nomesComOpcoes().forEach((item) => {
    let melhor = 0;
    escolha[`item ${item}`] = '';
    titulos.filter((titulo) => arrumarTitulo(titulo).includes(normalizarTexto(item))).forEach((titulo) => {
      const acertos = partes.reduce((soma, { titulos: daAba, linhas }) => {
        const coluna = daAba.indexOf(titulo);
        return coluna < 0 ? soma : soma + linhas.filter((linha) => linha[coluna] && acharOpcao(item, linha[coluna])).length;
      }, 0);
      if (acertos > melhor) {
        melhor = acertos;
        escolha[`item ${item}`] = titulo;
      }
    });
  });
  return escolha;
}


/* ------------------------------------------------------------
   2. LINHAS → PESSOAS
   ------------------------------------------------------------ */

/*
  '1985-05-12' ou '' (vazia) ou null (inválida).
  Ano com dois dígitos: o converterData entende "85" como 2085.
  Se a data cair no futuro, é do século passado.
*/
function converterNascimento(texto) {
  const data = converterData(String(texto).trim().replace(/[.-](?=\d{1,2}[.-]\d{2,4}$)|[.-](?=\d{2,4}$)/g, (sinal, posicao, tudo) => (
    /^\d{4}/.test(tudo) ? sinal : '/')));
  if (!data || data <= hojeEmTexto()) return data;
  if (/\d{4}/.test(texto)) return null;
  return `${Number(data.slice(0, 4)) - 100}${data.slice(4)}`;
}

/*
  Já está na lista? Vale o CPF. Se faltar o CPF de um dos dois,
  comparamos o nome, desde que o nascimento não seja diferente.
*/
function criarProcuraDeRepetidos(lista) {
  const cpfs = new Set();
  const porNome = new Map();
  const guardar = (p) => {
    if (p.cpf) cpfs.add(p.cpf);
    const nome = normalizarTexto(p.nome);
    porNome.set(nome, [...(porNome.get(nome) || []), p]);
  };
  lista.forEach(guardar);
  const repetida = (p) => (p.cpf && cpfs.has(p.cpf))
    || (porNome.get(normalizarTexto(p.nome)) || []).some((outra) => !(p.cpf && outra.cpf)
      && !(p.nascimento && outra.nascimento && p.nascimento !== outra.nascimento));
  return { guardar, repetida };
}

function interpretarPessoas(partes, escolha) {
  const { guardar, repetida } = criarProcuraDeRepetidos(pessoas);
  const resultado = { novas: [], repetidas: 0, semNome: 0, avisos: [] };
  const comOpcoes = nomesComOpcoes();
  const desconhecidos = new Map();           // 'Camiseta "XXG"' → quantas pessoas

  partes.forEach(({ titulos, linhas }) => {
    const posicao = Object.fromEntries(Object.entries(escolha)
      .map(([chave, titulo]) => [chave, titulo ? titulos.indexOf(titulo) : -1]));
    linhas.forEach((linha) => {
      const valor = (chave) => (posicao[chave] >= 0 ? linha[posicao[chave]] || '' : '').replace(/\s+/g, ' ').trim();
      const nome = valor('nome').toUpperCase().slice(0, 80);
      if (!/\p{L}/u.test(nome)) {            // linha de total, numeração...
        if (valor('cpf') || valor('nascimento')) resultado.semNome += 1;
        return;
      }
      const cpf = converterCpf(valor('cpf'));
      const nascimento = converterNascimento(valor('nascimento'));
      const pessoa = {
        nome,
        cpf: cpf || '',
        nascimento: nascimento || null,
        grupo: valor('grupo').toUpperCase().slice(0, 40),
        tipo: tipoOficial(valor('tipo').slice(0, 30)),
        observacao: valor('observacao').slice(0, 300),
        previstos: [],
      };
      if (repetida(pessoa)) {
        resultado.repetidas += 1;
        return;
      }
      comOpcoes.forEach((item) => {
        const texto = valor(`item ${item}`);
        const opcao = texto && acharOpcao(item, texto);
        if (opcao) pessoa.previstos.push(opcao.id);
        else if (texto) desconhecidos.set(`${item} "${texto}"`, (desconhecidos.get(`${item} "${texto}"`) || 0) + 1);
      });
      guardar(pessoa);
      resultado.novas.push(pessoa);
      if (cpf === null) resultado.avisos.push(`${nome}: CPF "${valor('cpf')}" inválido, entra sem CPF`);
      if (nascimento === null) resultado.avisos.push(`${nome}: nascimento "${valor('nascimento')}" inválido, entra sem a data`);
    });
  });
  // Estes valem para muita gente: um aviso só, e no começo
  resultado.avisos.unshift(...[...desconhecidos].map(([item, total]) => (
    `${item} não está em Itens e estoque: ${plural(total, 'pessoa entra', 'pessoas entram')} sem o tamanho previsto`)));
  return resultado;
}

// "participante" na planilha = o tipo "Participante" do evento
function tipoOficial(texto) {
  const igual = tiposDoEvento.find((tipo) => normalizarTexto(tipo.nome) === normalizarTexto(texto));
  return igual ? igual.nome : texto;
}


/* ------------------------------------------------------------
   3. A JANELA
   ------------------------------------------------------------ */
const janelaImportar = document.querySelector('#janela-importar');
const textoImportar = document.querySelector('#importar-texto');
const arquivoImportar = document.querySelector('#importar-arquivo');
const nomeDoArquivo = document.querySelector('#importar-nome-arquivo');
const abaImportar = document.querySelector('#importar-aba');
const resultadoImportar = document.querySelector('#importar-resultado');
const botaoImportar = document.querySelector('#botao-confirmar-importacao');

const colunasImportar = document.querySelector('#importar-colunas');

let abasDoArquivo = [];
let abasEmUso = [];          // o que está sendo analisado: [{ nome, tabela }]
let leitura = null;          // o resultado do lerAbas
let escolhaDeColunas = {};   // { cpf: 'título da coluna' }
let pessoasParaImportar = [];

function limparArquivo() {
  arquivoImportar.value = '';
  nomeDoArquivo.textContent = '';
  abasDoArquivo = [];
  document.querySelector('#importar-escolha-aba').hidden = true;
}

function analisar(abas) {
  abasEmUso = abas.filter(({ tabela }) => tabela.length > 0);
  leitura = abasEmUso.length > 0 ? lerAbas(abasEmUso) : null;
  if (leitura) escolhaDeColunas = sugerirColunas(leitura);
  mostrarColunas();
  calcular();
}

// Uma lista de escolha para cada informação
function mostrarColunas() {
  colunasImportar.hidden = !leitura;
  if (!leitura) return;
  const titulos = titulosDasPartes(leitura.partes);
  const campos = [...CAMPOS_DA_PLANILHA,
    ...nomesComOpcoes().map((nome) => ({ chave: `item ${nome}`, rotulo: `${nome}: tamanho` }))];
  document.querySelector('#importar-campos').replaceChildren(...campos.map(({ chave, rotulo }, i) => {
    const caixa = criar('div');
    const nome = criar('label', 'janela__rotulo', rotulo);
    nome.htmlFor = `importar-campo-${i}`;
    const campo = criar('select', 'janela__campo janela__campo--normal');
    campo.id = nome.htmlFor;
    if (chave !== 'nome') campo.appendChild(new Option('Não importar', ''));
    campo.append(...titulos.map((titulo) => new Option(titulo, titulo)));
    campo.value = escolhaDeColunas[chave];
    campo.addEventListener('change', () => {
      escolhaDeColunas[chave] = campo.value;
      calcular();
    });
    caixa.append(nome, campo);
    return caixa;
  }));
}

function calcular() {
  pessoasParaImportar = [];
  resultadoImportar.replaceChildren();
  if (leitura) mostrarAnalise(interpretarPessoas(leitura.partes, escolhaDeColunas), leitura.comTitulos);
  botaoImportar.disabled = pessoasParaImportar.length === 0;
  botaoImportar.textContent = pessoasParaImportar.length > 0
    ? `Importar ${plural(pessoasParaImportar.length, 'pessoa', 'pessoas')}` : 'Importar';
}

function mostrarAnalise({ novas, repetidas, semNome, avisos }, comTitulos) {
  pessoasParaImportar = novas;
  const escrever = (classe, texto) => resultadoImportar.appendChild(criar('p', classe, texto));
  if (novas.length > 0) {
    const com = (campo) => novas.filter((p) => p[campo]).length;
    const previstos = novas.filter((p) => p.previstos.length > 0).length;
    escrever('importar__ok', `✓ ${plural(novas.length, 'pessoa pronta', 'pessoas prontas')}: `
      + `${com('cpf')} com CPF, ${com('nascimento')} com data de nascimento`
      + (previstos > 0 ? `, ${previstos} com tamanho previsto` : ''));
    const [primeira] = novas;
    escrever('janela__dica', `A primeira: ${[primeira.nome, primeira.cpf, primeira.nascimento && formatarData(primeira.nascimento),
      primeira.grupo, primeira.tipo].filter(Boolean).join(' · ')}`);
  }
  if (!comTitulos) escrever('texto-alerta', 'Não encontrei a coluna "Nome". Li na ordem Nome, CPF, Data de nascimento: confira se está certo.');
  if (repetidas > 0) escrever('janela__dica', `${plural(repetidas, 'linha repetida ou de quem já está na lista não entra', 'linhas repetidas ou de quem já está na lista não entram')}.`);
  if (semNome > 0) escrever('texto-alerta', `${plural(semNome, 'linha sem nome não será importada', 'linhas sem nome não serão importadas')}.`);
  if (novas.length === 0 && repetidas === 0) escrever('texto-alerta', 'Nenhuma pessoa encontrada.');
  if (avisos.length > 0) {
    escrever('texto-alerta', `Para conferir (${avisos.length}):`);
    const lista = criar('ul', 'importar__problemas');
    lista.append(...avisos.map((aviso) => criar('li', '', aviso)));
    resultadoImportar.appendChild(lista);
  }
}

textoImportar.addEventListener('input', () => {
  limparArquivo();
  analisar([{ nome: '', tabela: textoImportar.value.trim() ? lerTabela(textoImportar.value) : [] }]);
});

arquivoImportar.addEventListener('change', async () => {
  const arquivo = arquivoImportar.files[0];
  if (!arquivo) return;
  limparArquivo();                           // deixa escolher o mesmo arquivo de novo
  textoImportar.value = '';
  analisar([]);
  nomeDoArquivo.textContent = `Lendo ${arquivo.name}...`;
  try {
    if (/\.xls$/i.test(arquivo.name)) throw new Error('Este é um Excel antigo (.xls). Abra no Excel, salve como .xlsx e tente de novo.');
    abasDoArquivo = /\.xls[xm]$/i.test(arquivo.name)
      ? await lerArquivoExcel(arquivo)
      : [{ nome: '', tabela: lerTabela(await lerArquivoCsv(arquivo)) }];
    if (abasDoArquivo.length === 0) throw new Error('Esta planilha está vazia.');
    nomeDoArquivo.textContent = arquivo.name;
    abaImportar.replaceChildren(new Option('Todas as abas com lista de pessoas', 'todas'),
      ...abasDoArquivo.map(({ nome }, i) => new Option(`Só ${nome}`, i)));
    document.querySelector('#importar-escolha-aba').hidden = abasDoArquivo.length < 2;
    analisar(abasDoArquivo);
  } catch (falha) {
    console.error(falha);
    nomeDoArquivo.textContent = '';
    resultadoImportar.replaceChildren(criar('p', 'texto-alerta',
      /^(Este é|Esta planilha|Não foi)/.test(falha.message) ? falha.message : 'Não consegui ler este arquivo. Tente copiar as linhas e colar abaixo.'));
  }
});

abaImportar.addEventListener('change', () => {
  analisar(abaImportar.value === 'todas' ? abasDoArquivo : [abasDoArquivo[abaImportar.value]]);
});

document.querySelector('#form-importar').addEventListener('submit', async (e) => {
  e.preventDefault();                        // fecha só depois que o banco confirmar
  if (pessoasParaImportar.length === 0) return;
  const total = pessoasParaImportar.length;
  botaoImportar.disabled = true;
  try {
    avisar('salvando');
    await inserirCredenciados(servico.id, pessoasParaImportar);
    await atualizarTudo();
    avisar('salvo', `${plural(total, 'pessoa importada', 'pessoas importadas')} ✓`);
    janelaImportar.close();
  } catch (falha) {
    // Parte pode ter entrado: refaz a conta com o que está no banco
    await atualizarTudo().catch(() => {});
    calcular();
    resultadoImportar.prepend(criar('p', 'texto-alerta', `${falha.message} Confira a lista e tente de novo.`));
  }
});

document.querySelector('#cancelar-importacao').addEventListener('click', () => janelaImportar.close());
document.querySelector('#botao-importar').addEventListener('click', () => {
  limparArquivo();
  textoImportar.value = '';
  analisar([]);
  document.querySelector('#importar-dica-itens').textContent = nomesComOpcoes().length > 0 ? ''
    : 'A planilha tem o tamanho de cada pessoa? Crie antes os tamanhos em "Itens e estoque", e eles entram junto.';
  janelaImportar.showModal();
});
