/* ============================================================
   CONSTELA EVENTOS — Registro de contatos (contatos.html)
   ------------------------------------------------------------
   Quem entrou em contato com a equipe sobre o evento. Quando a
   pessoa COMPRA, o botão "Virou venda" abre a Lista de vendas
   com os dados dela preenchidos. O contato continua aqui.

   Este arquivo é carregado ANTES do lista-evento.js, que faz a
   tabela, os filtros e as janelas a partir do objeto LISTA.
   As funções só usam o lista-evento.js quando são chamadas,
   e aí ele já carregou.
   ============================================================ */

const SITUACOES_CONTATO = {
  andamento: 'Em andamento',
  retornar: 'Retornar',
  'sem-retorno': 'Sem retorno',
  'sem-prosseguimento': 'Sem prosseguimento',
  fechado: 'Fechado',
};

// { idDoContato: quantas vendas } (canceladas e reembolsadas não contam)
let vendasPorContato = {};

// "Fechado" não é gravado: vem da Lista de vendas
function situacaoDoContato(p) {
  return vendasPorContato[p.id] ? 'fechado' : p.situacao;
}

const LISTA = {
  tabela: 'contatos',
  titulo: 'Registro de contatos',
  um: 'contato',
  varios: 'contatos',
  tituloNovo: 'Novo contato',
  tituloEditar: 'Editar contato',
  semProduto: 'Ainda não sabe',
  vazio: 'Nenhum contato ainda. Clique em "Adicionar contato" quando alguém procurar a equipe.',
  ordem: { chave: 'data', crescente: false },      // o mais recente primeiro
  colunas: [
    { chave: 'nome', titulo: 'Nome', texto: (p) => p.nome },
    { chave: 'data', titulo: 'Contato em', texto: (p) => formatarData(p.data_contato), ordem: (p) => p.data_contato, classe: 'tabela-malha__fixo' },
    { chave: 'telefone', titulo: 'Telefone', texto: (p) => p.telefone, classe: 'tabela-malha__fixo' },
    { chave: 'grupo', titulo: 'Grupo', texto: (p) => p.grupo, opcional: true },
    { chave: 'tipo', titulo: 'Tipo', texto: (p) => p.tipo, opcional: true },
    { chave: 'produto', titulo: 'Interesse', texto: nomeDoInteresse },
    { chave: 'atendido', titulo: 'Atendido por', texto: (p) => p.atendido_por },
    { chave: 'situacao', titulo: 'Situação', texto: (p) => SITUACOES_CONTATO[situacaoDoContato(p)], etiqueta: situacaoDoContato, classe: 'tabela-malha__fixo' },
    { chave: 'observacao', titulo: 'Observação', texto: (p) => p.observacao },
  ],
  filtros: [
    { seletor: '#filtro-situacao', valor: situacaoDoContato, rotulo: (chave) => SITUACOES_CONTATO[chave] },
    { seletor: '#filtro-produto', valor: nomeDoInteresse },
    { seletor: '#filtro-atendido', valor: (p) => p.atendido_por },
    { seletor: '#filtro-grupo', valor: (p) => p.grupo, opcional: true },
    { seletor: '#filtro-tipo', valor: (p) => p.tipo, opcional: true },
  ],
  busca: (p) => [p.nome, p.telefone, p.email, p.observacao].join(' '),
  novo: () => ({ data_contato: hojeEmTexto(), atendido_por: USUARIO.nome, situacao: 'andamento' }),
  aoAbrir(p) {
    // Com venda, a situação é "Fechado" e não se escolhe à mão
    document.querySelector('#dica-fechado').hidden = !(p && vendasPorContato[p.id]);
    preencherSugestoes('#lista-atendentes', [USUARIO.nome, ...pessoas.map((p) => p.atendido_por)]);
  },
  montarTipos: () => montarOpcoesDeTipo(campos.tipo),
  tiposEmUso: () => pessoas.map((p) => p.tipo),
  avisoAoExcluir: (p) => (vendasPorContato[p.id] ? '\n\nA venda desta pessoa continua na Lista de vendas.' : ''),
  acoes(p) {
    const vendeu = Boolean(vendasPorContato[p.id]);
    const botao = criar('button', `botao botao--pequeno${vendeu ? ' botao--secundario' : ''}`, vendeu ? '+ Outra venda' : 'Virou venda');
    botao.type = 'button';
    botao.setAttribute('aria-label', `${vendeu ? 'Registrar outra venda de' : 'Virou venda:'} ${p.nome}`);
    if (vendeu) botao.title = 'Para outro produto';
    botao.addEventListener('click', () => virarVenda(p, botao));
    return [botao];
  },
  topo() {
    const contar = (situacao) => pessoas.filter((p) => situacaoDoContato(p) === situacao).length;
    document.querySelector('#total-contatos').textContent = pessoas.length;
    document.querySelector('#total-andamento').textContent = contar('andamento');
    document.querySelector('#total-retornar').textContent = contar('retornar');
    document.querySelector('#total-fechados').textContent = contar('fechado');
  },
  async carregarExtras() {
    vendasPorContato = {};
    const lista = servicos.find((s) => s.tipo === 'vendas');
    if (!lista) return;
    (await carregarPessoas('vendas', lista.id))
      .filter((v) => v.contato_id && ['pago', 'a-receber'].includes(v.situacao))
      .forEach((v) => { vendasPorContato[v.contato_id] = (vendasPorContato[v.contato_id] || 0) + 1; });
  },
};

// function (e não const) pode ser usada antes da linha em que está
function nomeDoInteresse(p) {
  return nomeDoProduto(p);
}

/*
  Vai para a Lista de vendas com este contato no endereço: lá, a
  janela da venda abre preenchida. Se o evento ainda não tem a
  Lista de vendas, ela é criada agora.
*/
async function virarVenda(p, botao) {
  botao.disabled = true;
  try {
    const procurar = () => servicos.find((s) => s.tipo === 'vendas');
    servicos = await carregarServicosDoEvento(idEvento);     // outra pessoa pode ter criado
    const lista = procurar() || await inserirServico(idEvento, 'vendas', 'Lista de vendas');
    window.location.href = `vendas.html?evento=${encodeURIComponent(idEvento)}&vendas=${lista.id}&contato=${p.id}`;
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
    botao.disabled = false;
  }
}

/*
  "defer" roda os arquivos em ordem; DOMContentLoaded vem depois
  de todos, quando o lista-evento.js já está pronto.
*/
document.addEventListener('DOMContentLoaded', () => iniciarLista());

// Voltou da Lista de vendas pelo botão "voltar" do navegador: a
// página pode vir guardada, com a situação antiga. Recarrega.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) window.location.reload();
});
