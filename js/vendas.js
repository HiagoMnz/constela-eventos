/* ============================================================
   CONSTELA EVENTOS — Lista de vendas (vendas.html)
   ------------------------------------------------------------
   Cada linha é uma VENDA: quem comprou, o produto, os
   participantes, o valor e os pagamentos. Ela pode ser criada
   aqui ou pelo botão "Virou venda" do Registro de contatos, que
   abre esta página com ?contato=<id> no endereço.

   1. Textos e contas de uma venda
   2. O objeto LISTA (colunas, filtros...)
   3. Resumo do topo: por produto e por grupo
   4. Janela: participantes
   5. Janela: valor e pagamentos
   6. Início

   Este arquivo é carregado ANTES do lista-evento.js, que faz a
   tabela, os filtros e as janelas a partir do objeto LISTA.
   ============================================================ */


/* ------------------------------------------------------------
   1. TEXTOS E CONTAS DE UMA VENDA
   ------------------------------------------------------------ */
const FORMAS = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão de crédito', faturado: 'Faturado' };
const FORMAS_PARCELADAS = ['cartao', 'boleto'];
const MAXIMO_DE_PARCELAS = 10;
const SITUACOES_VENDA = {
  pago: 'Pago', 'a-receber': 'A receber', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
};

// "Pix + Cartão de crédito 10x"
function textoDosPagamentos(p) {
  return p.pagamentos.filter((pagamento) => pagamento.forma).map(({ forma, parcelas }) => (
    FORMAS[forma] + (parcelas > 1 ? ` ${parcelas}x` : ''))).join(' + ');
}

// Venda dividida (Pix e cartão) tem uma opção própria no filtro
function filtroDaForma(p) {
  const formas = [...new Set(p.pagamentos.map((pagamento) => pagamento.forma).filter(Boolean))];
  return formas.length > 1 ? 'dividido' : formas[0] || '';
}

function textoDoValor(p) {
  if (p.valor === null) return 'A definir';
  return p.valor === 0 ? 'Isento' : formatarMoeda(p.valor);
}

// Cancelada ou reembolsada não conta como venda
function vendaValida(p) {
  return p.situacao === 'pago' || p.situacao === 'a-receber';
}

// "ANA e mais 2"
function textoDosParticipantes(p) {
  const total = p.participantes.length;
  if (total === 0) return '—';
  const primeiro = p.participantes[0].nome || 'Nome a definir';
  return total === 1 ? primeiro : `${primeiro} e mais ${total - 1}`;
}


/* ------------------------------------------------------------
   2. A LISTA
   ------------------------------------------------------------ */
const LISTA = {
  tabela: 'vendas',
  titulo: 'Lista de vendas',
  um: 'venda',
  varios: 'vendas',
  tituloNovo: 'Nova venda',
  tituloEditar: 'Editar venda',
  semProduto: 'Escolha o produto',
  vazio: 'Nenhuma venda ainda. Adicione aqui ou use o botão "Virou venda" no Registro de contatos.',
  ordem: { chave: 'data', crescente: false },      // a mais recente primeiro
  colunas: [
    { chave: 'nome', titulo: 'Comprador', texto: (p) => p.nome },
    { chave: 'data', titulo: 'Venda em', texto: (p) => formatarData(p.data_venda), ordem: (p) => p.data_venda, classe: 'tabela-malha__fixo' },
    { chave: 'produto', titulo: 'Produto', texto: (p) => nomeDoProduto(p) || 'A definir', classe: (p) => (p.produto_id ? '' : 'texto-alerta') },
    { chave: 'participantes', titulo: 'Pax', texto: textoDosParticipantes },
    { chave: 'valor', titulo: 'Valor', texto: textoDoValor, ordem: (p) => p.valor, classe: (p) => `tabela-malha__fixo${p.valor === null ? ' texto-alerta' : ''}` },
    { chave: 'forma', titulo: 'Pagamento', texto: (p) => textoDosPagamentos(p) || '—', ordem: textoDosPagamentos },
    { chave: 'situacao', titulo: 'Situação', texto: (p) => SITUACOES_VENDA[p.situacao], etiqueta: (p) => p.situacao, classe: 'tabela-malha__fixo' },
    { chave: 'grupo', titulo: 'Grupo', texto: (p) => p.grupo, opcional: true },
    { chave: 'observacao', titulo: 'Observação', texto: (p) => p.observacao },
  ],
  filtros: [
    { seletor: '#filtro-situacao', valor: (p) => p.situacao, rotulo: (chave) => SITUACOES_VENDA[chave] },
    { seletor: '#filtro-produto', valor: (p) => nomeDoProduto(p) },
    { seletor: '#filtro-forma', valor: filtroDaForma, rotulo: (chave) => FORMAS[chave] || 'Dividido' },
    { seletor: '#filtro-grupo', valor: (p) => p.grupo, opcional: true },
  ],
  busca: (p) => [p.nome, p.telefone, p.email, p.observacao,
    ...p.participantes.flatMap((pessoa) => [pessoa.nome, pessoa.cpf])].join(' '),
  novo: () => ({ data_venda: hojeEmTexto(), situacao: 'pago' }),
  aoAbrir: preencherVenda,
  aoSalvar: montarVenda,
  aoMudarProdutos: () => { if (janela.open) mudouOProduto(); },
  montarTipos: () => [...areaParticipantes.children].forEach((bloco) => montarOpcoesDeTipo(campoDo(bloco, 'tipo'))),
  tiposEmUso: () => pessoas.flatMap((p) => p.participantes.map((pessoa) => pessoa.tipo)),
  topo: mostrarResumo,
  // Sem nenhuma venda na tela, não há o que exportar
  aoMostrar: (lista) => ['#botao-previa', '#botao-exportar', '#botao-excel'].forEach((seletor) => {
    document.querySelector(seletor).disabled = lista.length === 0;
  }),
};


/* ------------------------------------------------------------
   3. RESUMO DO TOPO
   Só entram as vendas pagas e a receber. "Quantidade" conta os
   participantes: uma venda para 3 pessoas são 3 combos.
   ------------------------------------------------------------ */
function mostrarResumo() {
  const validas = pessoas.filter(vendaValida);
  const total = contarVendas(validas);
  document.querySelector('#total-vendas').textContent = total.vendas;
  document.querySelector('#total-participantes').textContent = total.quantidade;
  document.querySelector('#total-pago').textContent = formatarMoeda(total.pago);
  document.querySelector('#total-receber').textContent = formatarMoeda(total.receber);

  document.querySelector('#resumo').hidden = validas.length === 0;
  mostrarTabelaDoResumo('#resumo-produto', validas, (p) => nomeDoProduto(p), 'Produto a definir');
  // Evento em que ninguém tem grupo não mostra este resumo
  const temGrupo = validas.some((p) => p.grupo);
  document.querySelector('#bloco-resumo-grupo').hidden = !temGrupo;
  if (temGrupo) mostrarTabelaDoResumo('#resumo-grupo', validas, (p) => p.grupo, 'Sem grupo');
}

function quantidadeDaVenda(p) {
  return Math.max(1, p.participantes.length);
}

function contarVendas(lista) {
  const somar = (situacao) => lista.filter((p) => p.situacao === situacao)
    .reduce((soma, p) => soma + (p.valor || 0), 0);
  return {
    vendas: lista.length,
    quantidade: lista.reduce((soma, p) => soma + quantidadeDaVenda(p), 0),
    pago: somar('pago'),
    receber: somar('a-receber'),
  };
}

// Junta as vendas por produto, grupo... e soma cada conjunto
function resumirPor(lista, agruparPor, semNome) {
  const grupos = new Map();
  lista.forEach((p) => {
    const chave = normalizarTexto(agruparPor(p));
    if (!grupos.has(chave)) grupos.set(chave, { nome: agruparPor(p) || semNome, lista: [] });
    grupos.get(chave).lista.push(p);
  });
  return [...grupos].sort((a, b) => comparar(a[0], b[0]))
    .map(([, grupo]) => ({ nome: grupo.nome, ...contarVendas(grupo.lista) }));
}

function mostrarTabelaDoResumo(seletor, lista, agruparPor, semNome) {
  document.querySelector(seletor).replaceChildren(...resumirPor(lista, agruparPor, semNome)
    .map(({ nome, quantidade, pago, receber }) => {
      const linha = criar('tr');
      const titulo = criar('th', '', nome);
      titulo.scope = 'row';
      linha.append(titulo, criar('td', '', quantidade), criar('td', '', formatarMoeda(pago)), criar('td', '', formatarMoeda(receber)));
      return linha;
    }));
}


/* ------------------------------------------------------------
   4. JANELA: PARTICIPANTES
   Cada participante é um bloco com os próprios campos. Eles não
   têm "name", para não se misturarem com os campos da venda:
   usamos data-campo="cpf" para achar cada um.
   ------------------------------------------------------------ */
const areaParticipantes = document.querySelector('#participantes');
const areaPagamentos = document.querySelector('#pagamentos');
let contatoDaVenda = null;     // id do contato que está virando venda
let tipoDoContato = '';         // o tipo dele vai para o 1º participante
let compradorAnterior = '';    // para copiar o nome no 1º participante
let somaAnterior = null;       // a última soma sugerida para o valor

// Copia um <template> do HTML e liga cada rótulo ao seu campo
let contadorDeIds = 0;
function copiarModelo(seletor) {
  const bloco = document.querySelector(seletor).content.firstElementChild.cloneNode(true);
  bloco.querySelectorAll('[data-campo]').forEach((campo) => {
    contadorDeIds++;
    campo.id = `campo-${contadorDeIds}`;
    campo.closest('div').querySelector('label').htmlFor = campo.id;
  });
  return bloco;
}

function campoDo(bloco, nome) {
  return bloco.querySelector(`[data-campo="${nome}"]`);
}

function lerBloco(bloco) {
  return Object.fromEntries([...bloco.querySelectorAll('[data-campo]')]
    .map((campo) => [campo.dataset.campo, campo.value.trim().replace(/\s+/g, ' ')]));
}

function acrescentarParticipante(dados = {}) {
  const bloco = copiarModelo('#modelo-participante');
  montarFaixas(bloco, dados.faixa || FAIXA_PADRAO);
  montarOpcoesDeTipo(campoDo(bloco, 'tipo'), dados.tipo || '');
  ['nome', 'cpf', 'rg', 'nascimento'].forEach((nome) => {
    campoDo(bloco, nome).value = dados[nome] || '';
  });
  montarPedidos(bloco, itensGuardados(dados));
  campoDo(bloco, 'faixa').addEventListener('change', sugerirValor);
  bloco.querySelector('[data-tirar]').addEventListener('click', () => {
    bloco.remove();
    numerarParticipantes();
    sugerirValor();
  });
  areaParticipantes.appendChild(bloco);
  numerarParticipantes();
  return bloco;
}

function numerarParticipantes() {
  const blocos = [...areaParticipantes.children];
  blocos.forEach((bloco, indice) => {
    bloco.querySelector('[data-numero]').textContent = `Pax ${indice + 1}`;
    bloco.querySelector('[data-tirar]').setAttribute('aria-label', `Tirar o pax ${indice + 1}`);
    bloco.querySelector('[data-tirar]').hidden = blocos.length === 1;   // sempre fica um
  });
}

/*
  Os preços do produto escolhido. Se a venda tem um preço que o
  produto não tem mais, ele continua na lista, para não sumir.
*/
function montarFaixas(bloco, escolhida) {
  const produto = buscarProduto(campos.produto_id.value);
  const precos = produto ? precosDoProduto(produto) : [{ nome: FAIXA_PADRAO, valor: null }];
  const campo = campoDo(bloco, 'faixa');
  const opcoes = precos.map(({ nome, valor }) => new Option(
    produto ? `${nome} (${textoDoPreco(valor)})` : nome, nome));
  if (!precos.some(({ nome }) => nome === escolhida)) opcoes.push(new Option(escolhida, escolhida));
  campo.replaceChildren(...opcoes);
  campo.value = escolhida;
}

// As respostas já salvas. As primeiras vendas tinham um campo
// fixo de camiseta: ele vira um item, para nada se perder
function itensGuardados(dados) {
  return [...(dados.itens || []), ...(dados.camiseta ? [{ id: 'camiseta', nome: 'Camiseta', valor: dados.camiseta }] : [])];
}

/*
  Mostra só o que o produto pede. O que já foi respondido continua
  à vista mesmo se o produto deixar de pedir ou for trocado.
*/
function montarPedidos(bloco, respostas) {
  const produto = buscarProduto(campos.produto_id.value);
  const pedir = produto ? produto.pedir : { documentos: [], itens: [] };
  bloco.querySelectorAll('[data-documento]').forEach((area) => {
    const chave = area.dataset.documento;
    area.hidden = !pedir.documentos.includes(chave) && !campoDo(bloco, chave).value;
  });

  bloco.querySelectorAll('[data-item]').forEach((area) => area.remove());
  const semPedido = respostas.filter((r) => r.valor && !pedir.itens.some((item) => item.id === r.id))
    .map(({ id, nome }) => ({ id, nome, opcoes: [] }));
  const grade = bloco.querySelector('.janela__grade');
  [...pedir.itens, ...semPedido].forEach((item) => {
    const resposta = respostas.find((r) => r.id === item.id);
    grade.appendChild(criarCampoDoItem(item, resposta ? resposta.valor : ''));
  });
}

// Com opções é uma lista de escolha; sem opções, um texto
function criarCampoDoItem(item, valor) {
  const area = criar('div');
  area.dataset.item = item.id;
  area.dataset.nome = item.nome;
  const rotulo = criar('label', 'janela__rotulo janela__rotulo--pequeno', item.nome);
  const campo = criar(item.opcoes.length > 0 ? 'select' : 'input', 'janela__campo janela__campo--normal');
  if (item.opcoes.length > 0) {
    // Uma resposta que saiu das opções continua na lista
    const opcoes = !valor || item.opcoes.includes(valor) ? item.opcoes : [...item.opcoes, valor];
    campo.append(new Option('Escolha', ''), ...opcoes.map((opcao) => new Option(opcao, opcao)));
  } else {
    campo.maxLength = 120;
    campo.autocomplete = 'off';
  }
  campo.value = valor;
  contadorDeIds++;
  campo.id = `campo-${contadorDeIds}`;
  rotulo.htmlFor = campo.id;
  area.append(rotulo, campo);
  return area;
}

function lerItens(bloco) {
  return [...bloco.querySelectorAll('[data-item]')].map((area) => ({
    id: area.dataset.item, nome: area.dataset.nome, valor: area.querySelector('input, select').value.trim(),
  }));
}

function mudouOProduto() {
  [...areaParticipantes.children].forEach((bloco) => {
    montarFaixas(bloco, campoDo(bloco, 'faixa').value);
    montarPedidos(bloco, lerItens(bloco));
  });
  sugerirValor();
}


/* ------------------------------------------------------------
   5. JANELA: VALOR E PAGAMENTOS
   ------------------------------------------------------------ */

// Soma dos preços dos participantes (null = falta algum preço)
function somarPrecos() {
  const produto = buscarProduto(campos.produto_id.value);
  if (!produto) return null;
  const precos = precosDoProduto(produto);
  return [...areaParticipantes.children].reduce((soma, bloco) => {
    const preco = precos.find(({ nome }) => nome === campoDo(bloco, 'faixa').value);
    return soma === null || !preco || preco.valor === null ? null : soma + preco.valor;
  }, 0);
}

function lerNumero(campo) {
  return campo.value === '' ? null : Number(campo.value);
}

// Muda o valor junto com os participantes, MENOS se a pessoa já
// digitou outro (um desconto, por exemplo)
function sugerirValor() {
  const soma = somarPrecos();
  const atual = lerNumero(campos.valor);
  if (atual === null || atual === somaAnterior) campos.valor.value = soma ?? '';
  somaAnterior = soma;
  conferirPagamentos();
}

function acrescentarPagamento(dados = {}) {
  const bloco = copiarModelo('#modelo-pagamento');
  campoDo(bloco, 'forma').append(new Option('Escolha', ''),
    ...Object.entries(FORMAS).map(([chave, nome]) => new Option(nome, chave)));
  campoDo(bloco, 'parcelas').append(...Array.from({ length: MAXIMO_DE_PARCELAS },
    (_, indice) => new Option(indice === 0 ? 'À vista' : `${indice + 1}x`, indice + 1)));
  campoDo(bloco, 'forma').value = dados.forma || '';
  campoDo(bloco, 'parcelas').value = dados.parcelas || 1;
  campoDo(bloco, 'valor').value = dados.valor ?? '';
  campoDo(bloco, 'comprovante').value = dados.comprovante || '';
  bloco.addEventListener('input', conferirPagamentos);
  bloco.querySelector('[data-tirar]').addEventListener('click', () => {
    bloco.remove();
    conferirPagamentos();
  });
  areaPagamentos.appendChild(bloco);
  conferirPagamentos();
  return bloco;
}

/*
  Mostra só o que faz sentido em cada pagamento e avisa quando a
  soma das partes não bate com o valor da venda.
*/
function conferirPagamentos() {
  const blocos = [...areaPagamentos.children];
  const dividido = blocos.length > 1;
  blocos.forEach((bloco, indice) => {
    campoDo(bloco, 'parcelas').closest('div').hidden = !FORMAS_PARCELADAS.includes(campoDo(bloco, 'forma').value);
    campoDo(bloco, 'valor').closest('div').hidden = !dividido;    // um só = o valor da venda
    bloco.querySelector('[data-tirar]').hidden = !dividido;
    bloco.querySelector('[data-tirar]').setAttribute('aria-label', `Tirar o pagamento ${indice + 1}`);

    // Só vira link se for um endereço da internet de verdade
    const comprovante = campoDo(bloco, 'comprovante').value.trim();
    const abrir = bloco.querySelector('[data-abrir]');
    abrir.hidden = !/^https?:\/\/\S+$/i.test(comprovante);
    if (abrir.hidden) abrir.removeAttribute('href');
    else abrir.href = comprovante;
  });

  const aviso = document.querySelector('#aviso-pagamentos');
  const total = lerNumero(campos.valor);
  const partes = blocos.reduce((soma, bloco) => soma + (lerNumero(campoDo(bloco, 'valor')) || 0), 0);
  // Em centavos, para não sobrar 0,0000001 na conta
  aviso.textContent = dividido && total !== null && Math.round(partes * 100) !== Math.round(total * 100)
    ? `Os pagamentos somam ${formatarMoeda(partes)}, e a venda é de ${formatarMoeda(total)}.` : '';
}

// Chamado pelo lista-evento.js ao abrir a janela (p = null: venda nova)
function preencherVenda(p) {
  contatoDaVenda = null;
  areaParticipantes.replaceChildren();
  areaPagamentos.replaceChildren();
  const participantes = p ? p.participantes : [{ nome: campos.nome.value, tipo: tipoDoContato }];
  (participantes.length > 0 ? participantes : [{}]).forEach(acrescentarParticipante);
  const pagamentos = p ? p.pagamentos : [];
  (pagamentos.length > 0 ? pagamentos : [{}]).forEach(acrescentarPagamento);
  tipoDoContato = '';
  compradorAnterior = campos.nome.value;
  somaAnterior = somarPrecos();
  if (!p) sugerirValor();
  conferirPagamentos();
}

// Junta os participantes e pagamentos ao que o formulário já leu
function montarVenda(dados, original) {
  const pagamentos = [...areaPagamentos.children].map(lerBloco);
  return {
    ...dados,
    participantes: [...areaParticipantes.children].map((bloco) => {
      const pessoa = lerBloco(bloco);
      return { ...pessoa, nome: pessoa.nome.toUpperCase(), itens: lerItens(bloco).filter((item) => item.valor) };
    }),
    pagamentos: pagamentos.map((pagamento) => ({
      forma: pagamento.forma,
      parcelas: FORMAS_PARCELADAS.includes(pagamento.forma) ? Number(pagamento.parcelas) : 1,
      valor: pagamentos.length === 1 ? dados.valor : (pagamento.valor === '' ? null : Number(pagamento.valor)),
      comprovante: pagamento.comprovante,
    })).filter((pagamento) => pagamentos.length > 1 || pagamento.forma || pagamento.comprovante),
    contato_id: original ? original.contato_id : contatoDaVenda,
  };
}


/* ------------------------------------------------------------
   6. INÍCIO
   DOMContentLoaded vem depois de todos os arquivos "defer": o
   lista-evento.js já está pronto.
   ------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', async () => {
  campos.produto_id.addEventListener('change', mudouOProduto);
  campos.valor.addEventListener('input', conferirPagamentos);
  // Quem compra costuma ser o 1º participante: o nome vai junto
  campos.nome.addEventListener('input', () => {
    const primeiro = areaParticipantes.firstElementChild && campoDo(areaParticipantes.firstElementChild, 'nome');
    if (!editando && primeiro && primeiro.value === compradorAnterior) primeiro.value = campos.nome.value;
    compradorAnterior = campos.nome.value;
  });
  document.querySelector('#mais-participante').addEventListener('click', () => {
    // Do segundo em diante, o mais comum é ser acompanhante
    const acompanhante = tiposDoEvento.find((tipo) => normalizarTexto(tipo.nome) === 'acompanhante');
    const bloco = acrescentarParticipante({ tipo: acompanhante && acompanhante.nome });
    sugerirValor();
    campoDo(bloco, 'nome').focus();
  });
  document.querySelector('#mais-pagamento').addEventListener('click', () => {
    campoDo(acrescentarPagamento(), 'forma').focus();
  });

  if (await iniciarLista()) await abrirVendaDoContato();
});

// Veio do botão "Virou venda"? Abre a janela com os dados do contato
async function abrirVendaDoContato() {
  const idContato = parametros.get('contato');
  if (!idContato) return;
  // Tira o contato do endereço: recarregar a página não abre de novo
  parametros.delete('contato');
  window.history.replaceState(null, '', `${window.location.pathname}?${parametros}`);

  const registro = servicos.find((s) => s.tipo === 'contatos');
  let contato = null;
  try {
    contato = registro && (await carregarPessoas('contatos', registro.id)).find((c) => c.id === idContato);
  } catch {
    return;      // o aviso de erro já apareceu
  }
  if (!contato) return;

  const { nome, grupo, telefone, email, produto_id } = contato;
  tipoDoContato = contato.tipo;
  abrirJanela(null, { nome, grupo, telefone, email, produto_id });
  contatoDaVenda = idContato;
}
