/* ============================================================
   CONSTELA EVENTOS — Peças comuns das listas de pessoas
   ------------------------------------------------------------
   O Registro de contatos (contatos.js), a Lista de vendas
   (vendas.js) e o Credenciamento (credenciamento.js) funcionam
   do mesmo jeito: uma tabela com busca, filtros, ordem por
   coluna e uma janela para editar. O que é igual fica AQUI; o
   que muda vem no objeto LISTA de cada um:

     tabela       → 'contatos', 'vendas'... (também é o tipo do
                    cartão e o nome no endereço da página)
     titulo       → nome da página
     um, varios   → 'venda', 'vendas'
     colunas      → [{ chave, titulo, texto(p), ordem(p), classe }]
     filtros      → [{ seletor, valor(p), rotulo }]
                    valor pode devolver uma lista: a pessoa aparece
                    em cada uma dessas opções (ex.: os itens que pegou)
                    opcional: true = some da tela quando ninguém usa
                    (ex.: o grupo, que não existe em todo evento)
     busca(p)     → os textos em que a busca procura
     acoes(p)     → botões extras de cada linha
     montarTipos()→ refaz a escolha de tipo na janela aberta
     tiposEmUso() → os tipos que as pessoas da lista têm
     conferir(d,p)→ devolve o que há de errado nos dados da
                    janela, ou '' (opcional)
     topo()       → preenche os números do topo
     limite       → quantas linhas desenhar de uma vez (opcional):
                    uma lista com milhares deixaria o celular lento
     vazio        → aviso da lista sem ninguém
     ordem        → coluna que classifica a lista no começo

   1. Qual lista abrir? (lê o endereço)
   2. Funções de apoio
   3. Topo, filtros e tabela
   4. Janela de adicionar e editar
   5. Janela "Produtos do evento"
   6. Janela "Tipos de pax"
   7. Início
   ============================================================ */


/* ------------------------------------------------------------
   1. QUAL LISTA?
   vendas.html?evento=<id do evento>&vendas=<id do serviço>
   ------------------------------------------------------------ */
const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('evento');

let evento = null;
let servicos = [];       // todos os cartões do evento
let servico = null;      // o cartão desta lista
let pessoas = [];        // as linhas do banco
let produtos = [];       // [{ id, nome, valor, faixas, descricao }]
let tiposDoEvento = [];  // [{ id, nome }]: Participante, Acompanhante, CHD...
let gruposDoEvento = []; // grupos já criados na Malha Aérea (viram sugestão)


/* ------------------------------------------------------------
   2. FUNÇÕES DE APOIO
   ------------------------------------------------------------ */
const ICONE_EDITAR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const ICONE_EXCLUIR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';

function criarBotaoIcone(icone, descricao, classe, aoClicar) {
  const botao = criar('button', `botao-icone ${classe}`.trim());
  botao.type = 'button';
  botao.innerHTML = icone;            // SVG do nosso código: seguro
  botao.setAttribute('aria-label', descricao);
  botao.title = descricao;
  botao.addEventListener('click', aoClicar);
  return botao;
}

function plural(total, um, varios) {
  return `${total} ${total === 1 ? um : varios}`;
}

// Hoje, no formato do banco ('2027-02-24') e no horário daqui
function hojeEmTexto() {
  const hoje = new Date();
  const dois = (numero) => String(numero).padStart(2, '0');
  return `${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`;
}

function buscarProduto(id) {
  return produtos.find((produto) => produto.id === id) || null;
}

function nomeDoProduto(pessoa) {
  const produto = buscarProduto(pessoa.produto_id);
  return produto ? produto.nome : '';
}

// 0 = isento; vazio = ainda não sabemos
function textoDoPreco(valor) {
  if (valor === null || valor === undefined) return 'a definir';
  return valor === 0 ? 'isento' : formatarMoeda(valor);
}

// Todos os preços do produto: o de adulto e as outras faixas
const FAIXA_PADRAO = 'Adulto';
function precosDoProduto(produto) {
  return [{ nome: FAIXA_PADRAO, valor: produto.valor }, ...produto.faixas];
}

// Preenche um <datalist> (sugestões) sem repetir
function preencherSugestoes(seletor, valores) {
  const unicos = [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  document.querySelector(seletor).replaceChildren(...unicos.map((valor) => {
    const opcao = criar('option');
    opcao.value = valor;
    return opcao;
  }));
}


/* ------------------------------------------------------------
   3. TOPO, FILTROS E TABELA
   ------------------------------------------------------------ */
const campoBusca = document.querySelector('#campo-busca');
const botaoLimpar = document.querySelector('#limpar-filtros');
let ordem = { ...LISTA.ordem };
let mostrarTodas = false;      // ver LISTA.limite

function mostrarCabecalhoDaPagina() {
  const codigo = formatarCodigo(evento);
  document.title = `${LISTA.titulo} - ${codigo} | Constela Eventos`;
  const trilhaEvento = document.querySelector('#trilha-evento');
  trilhaEvento.textContent = codigo;
  trilhaEvento.href = `evento.html?id=${encodeURIComponent(idEvento)}`;
  document.querySelector('#botao-voltar').href = trilhaEvento.href;
  document.querySelector('#lista-evento').textContent = `${codigo} · ${evento.cliente} · ${evento.nome}`;
}

// Dados novos: refaz tudo
function mostrarTudo() {
  LISTA.topo();
  montarFiltros();
  mostrarLista();
}

function montarFiltros() {
  LISTA.filtros.forEach(({ seletor, valor, opcional, rotulo = (texto) => texto }) => {
    const campo = document.querySelector(seletor);
    const escolhido = campo.value;
    const opcoes = new Map();
    pessoas.forEach((p) => [valor(p)].flat().forEach((texto) => {
      if (texto && !opcoes.has(normalizarTexto(texto))) opcoes.set(normalizarTexto(texto), rotulo(texto));
    }));
    while (campo.options.length > 1) campo.remove(1);      // mantém o "Todos"
    [...opcoes].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
      .forEach(([chave, texto]) => campo.appendChild(new Option(texto, chave)));
    campo.value = opcoes.has(escolhido) ? escolhido : '';
    if (opcional) campo.closest('.filtros__item').hidden = opcoes.size === 0;
  });
}

// As colunas opcionais só aparecem se alguém tiver esse dado
function colunasEmUso() {
  return LISTA.colunas.filter((coluna) => !coluna.opcional || pessoas.some((p) => coluna.texto(p)));
}

function filtrar() {
  const busca = normalizarTexto(campoBusca.value);
  return pessoas.filter((p) => (!busca || normalizarTexto(LISTA.busca(p)).includes(busca))
    && LISTA.filtros.every(({ seletor, valor }) => {
      const escolhido = document.querySelector(seletor).value;
      return !escolhido || [valor(p)].flat().some((texto) => normalizarTexto(texto) === escolhido);
    }));
}

// Os vazios ficam sempre no fim, na ordem crescente e na inversa
function comparar(a, b, crescente = true) {
  const vazio = (valor) => valor === '' || valor === null || valor === undefined;
  if (vazio(a) || vazio(b)) return Number(vazio(a)) - Number(vazio(b));
  const resultado = typeof a === 'number' ? a - b : a.localeCompare(b, 'pt-BR');
  return crescente ? resultado : -resultado;
}

function classificar(lista) {
  const coluna = LISTA.colunas.find((c) => c.chave === ordem.chave);
  const valor = coluna.ordem || coluna.texto;
  return [...lista].sort((a, b) => comparar(valor(a), valor(b), ordem.crescente) || comparar(a.nome, b.nome));
}

function mostrarLista() {
  const colunas = colunasEmUso();
  if (!colunas.some((c) => c.chave === ordem.chave)) ordem = { ...LISTA.ordem };
  const lista = classificar(filtrar());
  mostrarTitulosDaTabela(colunas);

  // O fragmento junta tudo e entra na página de uma vez (mais rápido)
  const fragmento = document.createDocumentFragment();
  const cabem = LISTA.limite && !mostrarTodas ? lista.slice(0, LISTA.limite) : lista;
  cabem.forEach((p) => fragmento.appendChild(criarLinha(p, colunas)));
  if (cabem.length < lista.length) fragmento.appendChild(criarLinhaDoResto(cabem.length, lista.length, colunas.length + 1));
  document.querySelector('#lista-corpo').replaceChildren(fragmento);

  const campos = LISTA.filtros.map(({ seletor }) => document.querySelector(seletor));
  campos.forEach((campo) => campo.classList.toggle('filtros__campo--ativo', campo.value !== ''));
  botaoLimpar.hidden = !campoBusca.value && campos.every((campo) => campo.value === '');

  const total = plural(pessoas.length, LISTA.um, LISTA.varios);
  document.querySelector('#lista-contador').textContent =
    lista.length === pessoas.length ? total : `${lista.length} de ${total}`;

  const vazio = document.querySelector('#lista-vazia');
  vazio.hidden = lista.length > 0;
  vazio.textContent = pessoas.length > 0 ? 'Ninguém com esses filtros.' : LISTA.vazio;
  document.querySelector('#lista-tabela').hidden = lista.length === 0;
  // Sem ninguém na tela, não há o que exportar
  document.querySelectorAll('#botao-previa, #botao-exportar, #botao-excel')
    .forEach((botao) => { botao.disabled = lista.length === 0; });
}

function criarLinhaDoResto(cabem, total, colunas) {
  const linha = criar('tr');
  const celula = criar('td', 'tabela-malha__resto', `Mostrando ${cabem} de ${total}. Use a busca ou os filtros, ou `);
  celula.colSpan = colunas;
  const botao = criar('button', 'botao-link', 'mostre todas');
  botao.type = 'button';
  botao.addEventListener('click', () => {
    mostrarTodas = true;
    mostrarLista();
  });
  celula.appendChild(botao);
  linha.appendChild(celula);
  return linha;
}

// Clicar no título classifica pela coluna; de novo, inverte
function mostrarTitulosDaTabela(colunas) {
  const cabecalho = document.querySelector('#lista-cabecalho');
  const linha = criar('tr');
  colunas.forEach((coluna) => {
    const ativa = coluna.chave === ordem.chave;
    const celula = criar('th');
    celula.scope = 'col';
    if (ativa) celula.setAttribute('aria-sort', ordem.crescente ? 'ascending' : 'descending');
    const botao = criar('button', 'tabela-malha__ordenar', coluna.titulo);
    botao.type = 'button';
    botao.dataset.coluna = coluna.chave;
    const seta = criar('span', '', ativa ? (ordem.crescente ? ' ▲' : ' ▼') : '');
    seta.setAttribute('aria-hidden', 'true');
    botao.appendChild(seta);
    botao.addEventListener('click', () => {
      ordem = { chave: coluna.chave, crescente: ativa ? !ordem.crescente : true };
      mostrarLista();
      // A tabela foi refeita: devolve o foco do teclado ao título
      cabecalho.querySelector(`[data-coluna="${coluna.chave}"]`).focus();
    });
    celula.appendChild(botao);
    linha.appendChild(celula);
  });
  const acoes = criar('th');
  acoes.appendChild(criar('span', 'visualmente-oculto', 'Ações'));
  linha.appendChild(acoes);
  cabecalho.replaceChildren(linha);
}

function criarLinha(p, colunas) {
  const linha = criar('tr');
  colunas.forEach((coluna) => {
    const primeira = coluna.chave === 'nome';
    const classe = typeof coluna.classe === 'function' ? coluna.classe(p) : coluna.classe;
    const celula = criar(primeira ? 'th' : 'td', primeira ? 'tabela-malha__nome' : classe);
    if (primeira) celula.scope = 'row';
    const texto = coluna.texto(p);
    // etiqueta(p) = a classe da etiqueta colorida (situação)
    if (coluna.etiqueta && texto) celula.appendChild(criar('span', `situacao situacao--${coluna.etiqueta(p)}`, texto));
    else celula.textContent = texto;
    linha.appendChild(celula);
  });
  const acoes = criar('td', 'tabela-malha__fixo tabela-malha__acoes');
  acoes.append(
    ...(LISTA.acoes ? LISTA.acoes(p) : []),
    criarBotaoIcone(ICONE_EDITAR, `Editar ${p.nome}`, '', () => abrirJanela(p)),
    criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${p.nome}`, 'botao-icone--perigo', () => excluir(p)),
  );
  linha.appendChild(acoes);
  return linha;
}

let esperaDaBusca = null;
campoBusca.addEventListener('input', () => {
  clearTimeout(esperaDaBusca);
  esperaDaBusca = setTimeout(mostrarLista, 200);
});
LISTA.filtros.forEach(({ seletor }) => {
  document.querySelector(seletor).addEventListener('change', mostrarLista);
});
botaoLimpar.addEventListener('click', () => {
  campoBusca.value = '';
  LISTA.filtros.forEach(({ seletor }) => { document.querySelector(seletor).value = ''; });
  mostrarLista();
});

async function recarregar() {
  pessoas = await carregarPessoas(LISTA.tabela, servico.id);
  mostrarTudo();
}

async function excluir(p) {
  if (!confirm(`Excluir ${p.nome}?${LISTA.avisoAoExcluir ? LISTA.avisoAoExcluir(p) : ''}`)) return;
  try {
    avisar('salvando');
    await excluirPessoa(LISTA.tabela, p.id);
    pessoas = pessoas.filter((outra) => outra.id !== p.id);
    mostrarTudo();
    avisar('salvo');
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
}


/* ------------------------------------------------------------
   4. JANELA DE ADICIONAR E EDITAR
   Cada campo do formulário tem o name igual ao da coluna do
   banco, então ler e preencher vale para as duas listas.
   Produto, tipo e grupo são opcionais: o Credenciamento não tem
   esses campos, e as partes deles são puladas.
   ------------------------------------------------------------ */
const janela = document.querySelector('#janela-pessoa');
const formPessoa = document.querySelector('#form-pessoa');
const erroPessoa = document.querySelector('#erro-pessoa');
const campos = formPessoa.elements;
const EM_MAIUSCULAS = ['nome', 'grupo'];

let editando = null;       // null = pessoa nova

// inicial = o que já vem preenchido em uma pessoa nova
function abrirJanela(p, inicial = {}) {
  editando = p;
  formPessoa.reset();
  if (campos.produto_id) montarOpcoesDeProduto();
  if (campos.tipo) montarOpcoesDeTipo(campos.tipo, (p || inicial).tipo || '');
  Object.entries({ ...LISTA.novo(), ...inicial, ...(p || {}) }).forEach(([chave, valor]) => {
    if (campos[chave]) campos[chave].value = valor ?? '';
  });
  document.querySelector('#janela-pessoa-titulo').textContent = p ? LISTA.tituloEditar : LISTA.tituloNovo;
  if (campos.grupo) preencherSugestoes('#lista-grupos', [...gruposDoEvento, ...pessoas.map((outra) => outra.grupo)]);
  if (LISTA.aoAbrir) LISTA.aoAbrir(p);
  erroPessoa.textContent = '';
  janela.showModal();
}

function montarOpcoesDeProduto() {
  const escolhido = campos.produto_id.value;
  campos.produto_id.replaceChildren(new Option(LISTA.semProduto, ''),
    ...produtos.map((produto) => new Option(produto.nome, produto.id)));
  campos.produto_id.value = buscarProduto(escolhido) ? escolhido : '';
}

function lerJanela() {
  const dados = {};
  [...campos].filter((campo) => campo.name).forEach((campo) => {
    const texto = campo.value.trim().replace(/\s+/g, ' ');
    if (campo.type === 'date' || campo.name === 'produto_id') dados[campo.name] = texto || null;
    else if (campo.type === 'number') dados[campo.name] = texto === '' ? null : Number(texto);
    else dados[campo.name] = EM_MAIUSCULAS.includes(campo.name) ? texto.toUpperCase() : texto;
  });
  return dados;
}

document.querySelector('#botao-adicionar').addEventListener('click', () => abrirJanela(null));
document.querySelector('#cancelar-pessoa').addEventListener('click', () => janela.close());

// Primeiro o banco confirma, depois a janela fecha: se a
// internet cair, nada do que foi digitado se perde
formPessoa.addEventListener('submit', async (e) => {
  e.preventDefault();
  const lido = lerJanela();
  const dados = LISTA.aoSalvar ? LISTA.aoSalvar(lido, editando) : lido;
  if (!dados.nome) erroPessoa.textContent = 'Digite o nome.';
  // checkValidity = o navegador confere valor negativo, data impossível...
  else if (!formPessoa.checkValidity()) erroPessoa.textContent = 'Confira os campos: há um valor, data, e-mail ou link inválido.';
  else erroPessoa.textContent = LISTA.conferir ? LISTA.conferir(dados, editando) : '';
  if (erroPessoa.textContent) return;

  const botao = document.querySelector('#salvar-pessoa');
  botao.disabled = true;               // evita salvar duas vezes
  avisar('salvando');
  try {
    await salvarPessoa(LISTA.tabela, servico.id, editando, dados);
    avisar('salvo');
    janela.close();
    await recarregar();
  } catch (falha) {
    erroPessoa.textContent = falha.message;
  } finally {
    botao.disabled = false;
  }
});


/* ------------------------------------------------------------
   5. JANELA "PRODUTOS DO EVENTO"
   É a mesma nas duas páginas, por isso é montada aqui, e não
   repetida em cada HTML. O texto abaixo é nosso (seguro usar
   innerHTML); o que a pessoa digita entra com textContent.
   ------------------------------------------------------------ */
const janelaProdutos = criar('dialog', 'janela janela--larga');
janelaProdutos.setAttribute('aria-labelledby', 'janela-produtos-titulo');
janelaProdutos.innerHTML = `
  <h2 class="janela__titulo" id="janela-produtos-titulo">Produtos deste evento</h2>
  <p class="janela__dica">
    Aparecem no Registro de contatos e na Lista de vendas deste evento. Mudar o valor aqui
    não muda as vendas já registradas.
  </p>
  <ul class="produtos" id="produtos-lista"></ul>
  <form class="grupo" id="form-produto" novalidate>
    <h3 class="grupo__titulo" id="produto-titulo">Novo produto</h3>
    <div class="janela__grade">
      <div>
        <label for="produto-nome" class="janela__rotulo">Nome</label>
        <input type="text" id="produto-nome" class="janela__campo janela__campo--normal"
               maxlength="60" autocomplete="off" placeholder="Ex.: Pacote completo">
      </div>
      <div>
        <label for="produto-valor" class="janela__rotulo">Valor de adulto (R$) <span class="janela__opcional">(opcional)</span></label>
        <input type="number" id="produto-valor" class="janela__campo janela__campo--normal"
               min="0" max="9999999" step="0.01" inputmode="decimal" placeholder="Ex.: 3000">
      </div>
      <div class="janela__grade-cheia">
        <label for="produto-descricao" class="janela__rotulo">Descrição <span class="janela__opcional">(opcional)</span></label>
        <input type="text" id="produto-descricao" class="janela__campo janela__campo--normal"
               maxlength="300" autocomplete="off" placeholder="Ex.: Hospedagem e transfer">
      </div>
    </div>
    <p class="janela__rotulo">Preço por idade <span class="janela__opcional">(opcional)</span></p>
    <p class="janela__dica">Só para quem paga diferente do adulto. Use 0 para isento.</p>
    <div id="produto-faixas"></div>
    <button type="button" class="botao-texto" id="mais-faixa">+ Outro preço</button>
    <p class="janela__rotulo">O que pedir de cada pax <span class="janela__opcional">(opcional)</span></p>
    <p class="janela__dica">Só o que você marcar ou criar aqui aparece na hora de preencher a venda.</p>
    <div class="bolinhas" id="produto-documentos"></div>
    <div id="produto-itens"></div>
    <button type="button" class="botao-texto" id="mais-item">+ Item adicional</button>
    <p class="janela__dica" id="dica-itens" hidden>
      Separe as opções com vírgula. Sem opções, a resposta é escrita. Quer tamanho e cor? Crie um item para cada.
    </p>
    <p class="janela__erro" id="erro-produto" role="alert"></p>
    <div class="janela__acoes">
      <button type="button" class="botao botao--secundario" id="cancelar-produto" hidden>Cancelar edição</button>
      <button type="submit" class="botao" id="salvar-produto">Adicionar produto</button>
    </div>
  </form>
  <div class="janela__acoes">
    <button type="button" class="botao botao--secundario" id="fechar-produtos">Fechar</button>
  </div>`;
document.body.appendChild(janelaProdutos);

const produtoNome = document.querySelector('#produto-nome');
const produtoValor = document.querySelector('#produto-valor');
const produtoDescricao = document.querySelector('#produto-descricao');
const erroProduto = document.querySelector('#erro-produto');
const areaFaixas = document.querySelector('#produto-faixas');
const EXEMPLOS_DE_FAIXA = ['Criança acima de 6 anos', 'Criança até 6 anos'];
let produtoEditando = null;

function acrescentarFaixa(faixa = { nome: '', valor: null }) {
  const linha = criar('div', 'produtos__faixa');
  const nome = criar('input', 'janela__campo janela__campo--normal');
  nome.type = 'text';
  nome.maxLength = 40;
  nome.value = faixa.nome;
  nome.placeholder = `Ex.: ${EXEMPLOS_DE_FAIXA[Math.min(areaFaixas.children.length, 1)]}`;
  nome.setAttribute('aria-label', 'Nome do preço');
  const valor = criar('input', 'janela__campo janela__campo--normal');
  Object.assign(valor, { type: 'number', min: 0, max: 9999999, step: 0.01, inputMode: 'decimal', placeholder: 'R$' });
  valor.value = faixa.valor ?? '';
  valor.setAttribute('aria-label', 'Valor em reais');
  linha.append(nome, valor, criarBotaoIcone(ICONE_EXCLUIR, 'Tirar este preço', 'botao-icone--perigo', () => linha.remove()));
  areaFaixas.appendChild(linha);
  return nome;
}

function lerFaixas() {
  return [...areaFaixas.children].map((linha) => {
    const [nome, valor] = linha.querySelectorAll('input');
    return { nome: nome.value.trim().replace(/\s+/g, ' '), valor: valor.value === '' ? null : Number(valor.value) };
  }).filter((faixa) => faixa.nome || faixa.valor !== null);
}

/*
  O QUE PEDIR: documentos (caixinhas) e itens adicionais. Cada
  item tem um id que não muda: assim, corrigir o nome dele não
  perde as respostas das vendas já feitas.
*/
const DOCUMENTOS = { cpf: 'CPF', rg: 'RG', nascimento: 'Data de nascimento' };
const areaItens = document.querySelector('#produto-itens');
const areaDocumentos = document.querySelector('#produto-documentos');
areaDocumentos.append(...Object.entries(DOCUMENTOS).map(([chave, nome]) => {
  const opcao = criar('label', 'bolinhas__opcao');
  const caixa = criar('input');
  caixa.type = 'checkbox';
  caixa.value = chave;
  opcao.append(caixa, nome);
  return opcao;
}));
const EXEMPLOS_DE_ITEM = [['Tamanho da camiseta', 'P, M, G, GG'], ['Cor da camiseta', 'Azul, Branca']];

function acrescentarItem(item = { id: novoId(), nome: '', opcoes: [] }) {
  const linha = criar('div', 'produtos__item-pedido');
  linha.dataset.id = item.id;
  const exemplo = EXEMPLOS_DE_ITEM[Math.min(areaItens.children.length, 1)];
  const [nome, opcoes] = [[item.nome, 'Nome do item'], [item.opcoes.join(', '), 'Opções, separadas por vírgula']]
    .map(([valor, descricao], indice) => {
      const campo = criar('input', 'janela__campo janela__campo--normal');
      campo.type = 'text';
      campo.maxLength = indice === 0 ? 40 : 300;
      campo.autocomplete = 'off';
      campo.value = valor;
      campo.placeholder = `Ex.: ${exemplo[indice]}`;
      campo.setAttribute('aria-label', descricao);
      return campo;
    });
  linha.append(nome, opcoes, criarBotaoIcone(ICONE_EXCLUIR, 'Tirar este item', 'botao-icone--perigo', () => {
    linha.remove();
    document.querySelector('#dica-itens').hidden = areaItens.children.length === 0;
  }));
  areaItens.appendChild(linha);
  document.querySelector('#dica-itens').hidden = false;
  return nome;
}

function lerPedido() {
  const itens = [...areaItens.children].map((linha) => {
    const [nome, opcoes] = [...linha.querySelectorAll('input')].map((campo) => campo.value.trim().replace(/\s+/g, ' '));
    return { id: linha.dataset.id, nome, opcoes: [...new Set(opcoes.split(',').map((texto) => texto.trim()).filter(Boolean))] };
  }).filter((item) => item.nome || item.opcoes.length > 0);
  return { documentos: [...areaDocumentos.querySelectorAll('input:checked')].map((caixa) => caixa.value), itens };
}

document.querySelector('#mais-item').addEventListener('click', () => acrescentarItem().focus());
document.querySelector('#mais-faixa').addEventListener('click', () => acrescentarFaixa().focus());

function mostrarProdutos() {
  const lista = document.querySelector('#produtos-lista');
  lista.replaceChildren(...produtos.map((produto) => {
    const item = criar('li', 'produtos__item');
    const textos = criar('div', 'produtos__textos');
    textos.append(criar('strong', '', produto.nome));
    textos.append(criar('span', 'produtos__valor', produto.faixas.length === 0
      ? `Valor ${textoDoPreco(produto.valor)}`.replace('Valor R$', 'R$')
      : precosDoProduto(produto).map((preco) => `${preco.nome}: ${textoDoPreco(preco.valor)}`).join(' · ')));
    const pedidos = [...produto.pedir.documentos.map((chave) => DOCUMENTOS[chave]), ...produto.pedir.itens.map((item) => item.nome)];
    if (pedidos.length > 0) textos.append(criar('span', 'produtos__descricao', `Pede: ${pedidos.join(', ')}`));
    if (produto.descricao) textos.append(criar('span', 'produtos__descricao', produto.descricao));
    item.append(
      textos,
      criarBotaoIcone(ICONE_EDITAR, `Editar ${produto.nome}`, '', () => editarProduto(produto)),
      criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${produto.nome}`, 'botao-icone--perigo', () => apagarProduto(produto)),
    );
    return item;
  }));
  if (produtos.length === 0) lista.appendChild(criar('li', 'janela__dica', 'Nenhum produto ainda. Crie o primeiro abaixo.'));
}

function editarProduto(produto) {
  produtoEditando = produto;
  produtoNome.value = produto ? produto.nome : '';
  produtoValor.value = produto ? produto.valor ?? '' : '';
  produtoDescricao.value = produto ? produto.descricao : '';
  areaFaixas.replaceChildren();
  if (produto) produto.faixas.forEach(acrescentarFaixa);
  areaItens.replaceChildren();
  document.querySelector('#dica-itens').hidden = true;
  if (produto) produto.pedir.itens.forEach((item) => acrescentarItem(item));
  areaDocumentos.querySelectorAll('input').forEach((caixa) => {
    caixa.checked = Boolean(produto) && produto.pedir.documentos.includes(caixa.value);
  });
  document.querySelector('#produto-titulo').textContent = produto ? `Editar ${produto.nome}` : 'Novo produto';
  document.querySelector('#salvar-produto').textContent = produto ? 'Salvar produto' : 'Adicionar produto';
  document.querySelector('#cancelar-produto').hidden = !produto;
  erroProduto.textContent = '';
  produtoNome.focus();
}

// Depois de mexer nos produtos: refaz a janela, a tabela e a
// lista de escolha (a janela da pessoa pode estar aberta atrás)
async function atualizarProdutos() {
  produtos = await carregarProdutos(idEvento);
  mostrarProdutos();
  montarOpcoesDeProduto();
  if (LISTA.aoMudarProdutos) LISTA.aoMudarProdutos();
  mostrarTudo();
}

async function apagarProduto(produto) {
  if (!confirm(`Excluir o produto "${produto.nome}"?`)) return;
  erroProduto.textContent = '';
  try {
    avisar('salvando');
    await excluirProduto(produto.id);
    avisar('salvo');
    if (produtoEditando === produto) editarProduto(null);
    await atualizarProdutos();
  } catch (falha) {
    erroProduto.textContent = falha.message;
  }
}

document.querySelector('#form-produto').addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = {
    nome: produtoNome.value.trim().replace(/\s+/g, ' '),
    valor: produtoValor.value === '' ? null : Number(produtoValor.value),
    faixas: lerFaixas(),
    pedir: lerPedido(),
    descricao: produtoDescricao.value.trim(),
  };
  const nomesDosItens = dados.pedir.itens.map((item) => normalizarTexto(item.nome));
  const nomesDasFaixas = [FAIXA_PADRAO, ...dados.faixas.map((faixa) => faixa.nome)].map(normalizarTexto);
  const repetido = produtos.some((outro) => outro !== produtoEditando
    && normalizarTexto(outro.nome) === normalizarTexto(dados.nome));
  if (!dados.nome) erroProduto.textContent = 'Digite o nome do produto.';
  else if (repetido) erroProduto.textContent = `"${dados.nome}" já está na lista.`;
  else if (!e.target.checkValidity()) erroProduto.textContent = 'Confira os valores.';
  else if (nomesDasFaixas.includes('')) erroProduto.textContent = 'Dê um nome a cada preço, como "Criança até 6 anos".';
  else if (new Set(nomesDasFaixas).size < nomesDasFaixas.length) erroProduto.textContent = 'Há dois preços com o mesmo nome.';
  else if (nomesDosItens.includes('')) erroProduto.textContent = 'Dê um nome a cada item, como "Tamanho da camiseta".';
  else if (new Set(nomesDosItens).size < nomesDosItens.length) erroProduto.textContent = 'Há dois itens com o mesmo nome.';
  else erroProduto.textContent = '';
  if (erroProduto.textContent) return;

  const botao = document.querySelector('#salvar-produto');
  botao.disabled = true;
  avisar('salvando');
  try {
    await salvarProduto(idEvento, produtoEditando && produtoEditando.id, dados);
    avisar('salvo');
    editarProduto(null);
    await atualizarProdutos();
  } catch (falha) {
    erroProduto.textContent = falha.message;
  } finally {
    botao.disabled = false;
  }
});

document.querySelector('#cancelar-produto').addEventListener('click', () => editarProduto(null));
document.querySelector('#fechar-produtos').addEventListener('click', () => janelaProdutos.close());
document.querySelectorAll('[data-abrir-produtos]').forEach((botao) => {
  botao.addEventListener('click', () => {
    mostrarProdutos();
    janelaProdutos.showModal();
    editarProduto(null);
  });
});


/* ------------------------------------------------------------
   6. JANELA "TIPOS DE PAX"
   Todo evento nasce com Participante, Acompanhante e CHD
   (supabase/participantes.sql), e cada um acrescenta os seus.
   É a mesma lista da janela "Tipos e grupos" da Malha Aérea.
   ------------------------------------------------------------ */
async function carregarTiposEGrupos() {
  const opcoes = await carregarOpcoesDoEvento(idEvento) || [];
  tiposDoEvento = opcoes.filter((o) => o.campo === 'tipo');
  gruposDoEvento = opcoes.filter((o) => o.campo === 'grupo').map((o) => o.nome);
}

// Um tipo excluído continua na escolha de quem já o tinha
function montarOpcoesDeTipo(campo, escolhido = campo.value) {
  const nomes = tiposDoEvento.map((tipo) => tipo.nome);
  if (escolhido && !nomes.includes(escolhido)) nomes.push(escolhido);
  campo.replaceChildren(new Option('Escolha', ''), ...nomes.map((nome) => new Option(nome, nome)));
  campo.value = escolhido;
}

const janelaTipos = criar('dialog', 'janela');
janelaTipos.setAttribute('aria-labelledby', 'janela-tipos-titulo');
janelaTipos.innerHTML = `
  <h2 class="janela__titulo" id="janela-tipos-titulo">Tipos de pax</h2>
  <p class="janela__dica">
    Valem só para este evento, aqui e na Malha Aérea. Para corrigir um nome, clique nele:
    quem usa o tipo muda junto.
  </p>
  <ul class="opcoes__lista" id="tipos-lista"></ul>
  <form class="opcoes__nova" id="form-tipo">
    <input type="text" id="novo-tipo" class="janela__campo janela__campo--normal"
           maxlength="30" autocomplete="off" aria-label="Novo tipo" placeholder="Ex.: Diretoria">
    <button type="submit" class="botao botao--secundario">Adicionar</button>
  </form>
  <p class="janela__erro" id="erro-tipos" role="alert"></p>
  <div class="janela__acoes">
    <button type="button" class="botao" id="fechar-tipos">Pronto</button>
  </div>`;
document.body.appendChild(janelaTipos);
const erroTipos = document.querySelector('#erro-tipos');

function mostrarTipos() {
  const emUso = LISTA.tiposEmUso();
  document.querySelector('#tipos-lista').replaceChildren(...tiposDoEvento.map((tipo) => {
    const linha = criar('li', 'opcoes__linha');
    const nome = criar('input', 'janela__campo janela__campo--normal');
    nome.value = tipo.nome;
    nome.maxLength = 30;
    nome.autocomplete = 'off';
    nome.setAttribute('aria-label', `Renomear ${tipo.nome}`);
    nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') nome.blur(); });
    // "change" = terminou de editar (Enter ou clicou fora)
    nome.addEventListener('change', async () => {
      const novo = conferirTipo(nome.value, tipo);
      if (!novo || novo === tipo.nome) nome.value = tipo.nome;
      else await gravarTipos(() => renomearTipo(tipo, novo));
    });
    const quantos = emUso.filter((usado) => usado === tipo.nome).length;
    const lixeira = criarBotaoIcone(ICONE_EXCLUIR, `Excluir o tipo ${tipo.nome}`, 'botao-icone--perigo',
      () => gravarTipos(() => excluirOpcaoDoEvento(tipo.id)));
    if (quantos > 0) {
      lixeira.disabled = true;
      lixeira.title = 'Em uso: troque o nome ou mude as pessoas antes de excluir.';
    }
    linha.append(nome, criar('span', 'opcoes__uso', plural(quantos, 'pessoa', 'pessoas')), lixeira);
    return linha;
  }));
}

// Devolve o nome arrumado, ou '' se estiver vazio ou repetido
function conferirTipo(texto, atual = null) {
  const nome = texto.trim().replace(/\s+/g, ' ');
  const repetido = tiposDoEvento.find((tipo) => tipo !== atual && normalizarTexto(tipo.nome) === normalizarTexto(nome));
  erroTipos.textContent = repetido ? `"${repetido.nome}" já está na lista.` : '';
  return repetido ? '' : nome;
}

// O banco muda os contatos e as vendas junto; a malha, nós pedimos
async function renomearTipo(tipo, novo) {
  const malha = servicos.find((s) => s.tipo === 'malha');
  if (malha) await trocarNaMalha(malha.id, 'tipo', tipo.nome, novo);
  await renomearOpcaoDoEvento(tipo.id, novo);
  // A janela da pessoa pode estar aberta atrás, com o nome antigo
  document.querySelectorAll('#form-pessoa select').forEach((campo) => {
    [...campo.options].filter((opcao) => opcao.value === tipo.nome && opcao.text === tipo.nome)
      .forEach((opcao) => { opcao.value = novo; opcao.text = novo; });
  });
}

// Grava, recarrega e refaz tudo o que mostra os tipos
async function gravarTipos(gravacao) {
  erroTipos.textContent = '';
  const abertoAntes = editando;
  try {
    avisar('salvando');
    await gravacao();
    avisar('salvo');
    await carregarTiposEGrupos();
    await recarregar();
    // Renomear mexe nas pessoas: a que está aberta ganha a versão
    // nova, senão salvar diria que "outra pessoa alterou"
    if (abertoAntes) editando = pessoas.find((p) => p.id === abertoAntes.id) || abertoAntes;
    if (janela.open) LISTA.montarTipos();
    return true;
  } catch (falha) {
    erroTipos.textContent = falha.message;
    return false;
  } finally {
    mostrarTipos();
  }
}

document.querySelector('#form-tipo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const campo = document.querySelector('#novo-tipo');
  const nome = conferirTipo(campo.value);
  if (!nome) return;
  e.submitter.disabled = true;
  if (await gravarTipos(() => criarOpcaoDoEvento(idEvento, 'tipo', nome))) campo.value = '';
  e.submitter.disabled = false;
  campo.focus();
});
document.querySelector('#fechar-tipos').addEventListener('click', () => janelaTipos.close());
document.querySelectorAll('[data-abrir-tipos]').forEach((botao) => {
  botao.addEventListener('click', () => {
    erroTipos.textContent = '';
    mostrarTipos();
    janelaTipos.showModal();
  });
});


/* ------------------------------------------------------------
   7. INÍCIO
   Cada página chama iniciarLista() no fim do seu arquivo.
   Devolve true se a lista abriu.
   ------------------------------------------------------------ */
async function iniciarLista() {
  await exigirLogin();

  // Busca o evento e confere se esta lista é mesmo dele
  evento = await carregarEvento(idEvento);
  servicos = evento ? await carregarServicosDoEvento(idEvento) : [];
  servico = servicos.find((s) => s.id === parametros.get(LISTA.tabela) && s.tipo === LISTA.tabela) || null;
  if (!servico) {
    document.querySelector('#lista-nao-encontrada').hidden = false;
    document.querySelector('#lista-topo').hidden = true;
    document.querySelector('#secao-lista').hidden = true;
    return false;
  }

  mostrarCabecalhoDaPagina();
  try {
    [pessoas, produtos] = await Promise.all([
      carregarPessoas(LISTA.tabela, servico.id), campos.produto_id ? carregarProdutos(idEvento) : []]);
    if (LISTA.carregarExtras) await LISTA.carregarExtras();
    if (campos.grupo) await carregarTiposEGrupos();
  } catch (falha) {
    const aviso = document.querySelector('#lista-erro');
    aviso.textContent = falha.message;
    aviso.hidden = false;
    document.querySelector('#secao-lista').hidden = true;
    document.querySelector('.rooming-topo__acoes').hidden = true;
    return false;
  }
  mostrarTudo();
  return true;
}
