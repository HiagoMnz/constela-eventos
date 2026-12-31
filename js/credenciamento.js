/* ============================================================
   CONSTELA EVENTOS — Credenciamento (credenciamento.html)
   ------------------------------------------------------------
   A lista de quem está para chegar. No dia do evento, a equipe
   busca a pessoa, marca o que ela pegou e gera o QR Code: ela lê
   no próprio celular e confirma que recebeu. Vários balcões podem atender ao mesmo tempo.

   Este arquivo é carregado ANTES do lista-evento.js, que faz a
   tabela, os filtros e a janela de editar a partir do objeto
   LISTA. O resto fica em:
     credenciamento-itens.js    → atender a pessoa, itens e estoque
     credenciamento-qrcode.js   → o QR Code que o participante lê
     credenciamento-importar.js → importar a planilha
     credenciamento-puxar.js    → puxar da hospedagem e da malha
     credenciamento-exportar.js → prévia, PDF e Excel
   ============================================================ */

let itens = [];              // [{ id, nome, opcao, quantidade }]

const SITUACOES_CHEGADA = { chegou: 'Chegou', falta: 'A chegar' };
const SITUACOES_ITENS = { completo: 'Pegou tudo', falta: 'Falta pegar' };

const SITUACOES_CONFIRMACAO = { confirmou: 'Confirmado', falta: 'Falta confirmar' };

// "24/02" do horário gravado
const diaDoHorario = (texto) => new Date(texto).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

const situacaoDaChegada = (p) => (p.chegou_em ? 'chegou' : 'falta');
const situacaoDaConfirmacao = (p) => (p.confirmado_em ? 'confirmou' : 'falta');
// O que a pessoa já pegou, e o tamanho combinado de cada item
const itensDaPessoa = (p) => itens.filter((item) => p.pegou.includes(item.id));
const previstoDaPessoa = (p, nome) => itens.find((item) => item.nome === nome && p.previstos.includes(item.id));

// Os itens sem repetir: "Camiseta" em 4 tamanhos é um item só
const nomesDosItens = () => [...new Set(itens.map((item) => item.nome))];
const opcoesDoItem = (nome) => itens.filter((item) => item.nome === nome);
const nomesComOpcoes = () => nomesDosItens().filter((nome) => opcoesDoItem(nome).some((item) => item.opcao));
const nomeDoItem = (item) => [item.nome, item.opcao].filter(Boolean).join(' ');

function situacaoDosItens(p) {
  if (itens.length === 0) return '';
  const pegou = new Set(itensDaPessoa(p).map((item) => item.nome));
  return nomesDosItens().every((nome) => pegou.has(nome)) ? 'completo' : 'falta';
}

/*
  As opções dos filtros em que a pessoa entra. Quem pegou só a
  camiseta M aparece em "Falta pegar", "Pegou: Camiseta M" e
  "Falta: Crachá".
*/
const opcoesDeChegada = (p) => (p.chegou_em
  ? [SITUACOES_CHEGADA.chegou, `Chegou em ${diaDoHorario(p.chegou_em)}`] : [SITUACOES_CHEGADA.falta]);
const opcoesDeConfirmacao = (p) => (p.confirmado_em
  ? [SITUACOES_CONFIRMACAO.confirmou, `Confirmado ${p.confirmado_manual ? 'pela equipe' : 'pelo participante'}`]
  : [SITUACOES_CONFIRMACAO.falta]);

function opcoesDeItens(p) {
  if (itens.length === 0) return [];
  const pegou = itensDaPessoa(p);
  return [SITUACOES_ITENS[situacaoDosItens(p)],
    ...pegou.map((item) => `Pegou: ${nomeDoItem(item)}`),
    ...nomesDosItens().filter((nome) => !pegou.some((item) => item.nome === nome)).map((nome) => `Falta: ${nome}`)];
}

const previstosDaPessoa = (p) => itens.filter((item) => p.previstos.includes(item.id));

// "14:32" se foi hoje; "24/02 14:32" se foi em outro dia
function textoDoHorario(texto) {
  const quando = new Date(texto);
  const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = quando.toDateString() === new Date().toDateString() ? '' : `${diaDoHorario(texto)} `;
  return `${dia}${hora}`;
}

const textoDaChegada = (p) => (p.chegou_em ? `Chegou ${textoDoHorario(p.chegou_em)}` : SITUACOES_CHEGADA.falta);
const textoDaConfirmacao = (p) => (p.confirmado_em
  ? `Recebimento confirmado ${textoDoHorario(p.confirmado_em)}${p.confirmado_manual ? ' (pela equipe)' : ''}` : '');

const LISTA = {
  tabela: 'credenciamento',
  titulo: 'Credenciamento',
  um: 'pessoa',
  varios: 'pessoas',
  tituloNovo: 'Nova pessoa',
  tituloEditar: 'Editar pessoa',
  vazio: 'Ninguém na lista ainda. Use "Puxar do evento", "Importar planilha" ou "Adicionar pessoa".',
  ordem: { chave: 'nome', crescente: true },
  limite: 200,
  colunas: [
    { chave: 'nome', titulo: 'Nome', texto: (p) => p.nome },
    { chave: 'cpf', titulo: 'CPF', texto: (p) => p.cpf, classe: 'tabela-malha__fixo' },
    { chave: 'nascimento', titulo: 'Nascimento', texto: (p) => (p.nascimento ? formatarData(p.nascimento) : ''), ordem: (p) => p.nascimento, opcional: true, classe: 'tabela-malha__fixo tabela-credenciamento__nascimento' },
    { chave: 'grupo', titulo: 'Grupo', texto: (p) => p.grupo, opcional: true },
    { chave: 'tipo', titulo: 'Tipo', texto: (p) => p.tipo, opcional: true },
    { chave: 'chegada', titulo: 'Chegada', texto: textoDaChegada, ordem: (p) => p.chegou_em, etiqueta: situacaoDaChegada, classe: 'tabela-malha__fixo' },
    { chave: 'itens', titulo: 'Pegou', texto: (p) => itensDaPessoa(p).map(nomeDoItem).join(', '), opcional: true },
    { chave: 'confirmacao', titulo: 'Recebimento', texto: textoDaConfirmacao, ordem: (p) => p.confirmado_em, etiqueta: situacaoDaConfirmacao, opcional: true },
    { chave: 'motivo', titulo: 'Motivo', texto: (p) => p.confirmado_motivo, opcional: true },
    { chave: 'observacao', titulo: 'Observação', texto: (p) => p.observacao, opcional: true },
  ],
  filtros: [
    { seletor: '#filtro-chegada', valor: opcoesDeChegada },
    { seletor: '#filtro-itens', valor: opcoesDeItens, opcional: true },
    { seletor: '#filtro-confirmacao', valor: opcoesDeConfirmacao },
    { seletor: '#filtro-grupo', valor: (p) => p.grupo, opcional: true },
    { seletor: '#filtro-tipo', valor: (p) => p.tipo, opcional: true },
    { seletor: '#filtro-previsto', valor: (p) => previstosDaPessoa(p).map(nomeDoItem), opcional: true },
  ],
  // O CPF entra com e sem pontos: a busca acha dos dois jeitos
  busca: (p) => [p.nome, p.cpf, p.cpf.replace(/\D/g, '')].join(' '),
  novo: () => ({}),
  montarTipos: () => montarOpcoesDeTipo(campos.tipo),
  tiposEmUso: () => pessoas.map((p) => p.tipo),
  // Um campo de tamanho para cada item que tem tamanhos
  aoAbrir(p) {
    document.querySelector('#p-previstos').replaceChildren(...nomesComOpcoes().map((nome, i) => {
      const caixa = criar('div');
      const rotulo = criar('label', 'janela__rotulo', nome);
      rotulo.htmlFor = `p-previsto-${i}`;
      rotulo.appendChild(criar('span', 'janela__opcional', ' (tamanho previsto, opcional)'));
      const campo = criar('select', 'janela__campo janela__campo--normal');
      campo.id = rotulo.htmlFor;
      campo.append(new Option('Não informado', ''), ...opcoesDoItem(nome).map((item) => new Option(item.opcao, item.id)));
      const previsto = p && previstoDaPessoa(p, nome);
      campo.value = previsto ? previsto.id : '';
      caixa.append(rotulo, campo);
      return caixa;
    }));
  },
  aoSalvar: (dados) => ({
    ...dados,
    cpf: converterCpf(dados.cpf) ?? 'invalido',
    previstos: [...document.querySelectorAll('#p-previstos select')].map((campo) => campo.value).filter(Boolean),
  }),
  conferir(dados, original) {
    if (dados.cpf === 'invalido') return 'Confira o CPF: ele tem 11 números.';
    if (dados.nascimento && dados.nascimento > hojeEmTexto()) return 'A data de nascimento está no futuro.';
    const outra = dados.cpf && pessoas.find((p) => p.cpf === dados.cpf && (!original || p.id !== original.id));
    return outra ? `Este CPF já está na lista: ${outra.nome}.` : '';
  },
  avisoAoExcluir: (p) => (itensDaPessoa(p).length > 0 ? '\n\nO que ela pegou volta para o estoque.' : ''),
  acoes(p) {
    const botao = criar('button', 'botao botao--pequeno botao--secundario botao-chegada',
      p.chegou_em ? 'Abrir' : 'Marcar chegada');
    botao.type = 'button';
    botao.setAttribute('aria-label', `${p.chegou_em ? 'Abrir' : 'Marcar a chegada de'} ${p.nome}`);
    botao.addEventListener('click', () => (p.chegou_em ? abrirAtendimento(p.id) : chegarPelaLista(p, botao)));
    if (p.confirmado_em) return [botao];
    const gerar = criar('button', 'botao botao--pequeno botao-chegada', 'Gerar QR Code');
    gerar.type = 'button';
    gerar.setAttribute('aria-label', `Gerar o QR Code para ${p.nome} confirmar o recebimento`);
    gerar.addEventListener('click', () => abrirConfirmacao(p.id));
    return [botao, gerar];
  },
  topo() {
    const chegaram = pessoas.filter((p) => p.chegou_em).length;
    document.querySelector('#total-lista').textContent = pessoas.length;
    document.querySelector('#total-chegaram').textContent = chegaram;
    document.querySelector('#total-faltam').textContent = pessoas.length - chegaram;
    document.querySelector('#total-confirmaram').textContent = pessoas.filter((p) => p.confirmado_em).length;
  },
  async carregarExtras() {
    itens = await carregarItens(servico.id);
  },
};

/*
  Um toque marca a chegada. Se o evento entrega itens, a janela
  da pessoa abre em seguida, para marcar o que ela pegou.
*/
async function chegarPelaLista(p, botao) {
  botao.disabled = true;
  try {
    avisar('salvando');
    await marcarChegada(p.id);
    await atualizarTudo();
    avisar('salvo');
    if (itens.length > 0) abrirAtendimento(p.id);
    else campoBusca.select();            // pronto para digitar o próximo nome
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
    botao.disabled = false;
  }
}


/* ------------------------------------------------------------
   VÁRIOS BALCÕES AO MESMO TEMPO
   A cada 20 segundos, e ao voltar para esta aba, buscamos o que
   os outros marcaram. A tela só é refeita se algo mudou.
   ------------------------------------------------------------ */
let buscas = 0;              // número da última busca feita

/*
  Busca só quem mudou desde a última vez. A folga de 30 segundos
  cobre uma gravação que ainda estava terminando; quem vem repetido
  não atrapalha. Se o total não bater, alguém foi excluído (ou
  entraram muitos): aí buscamos a lista inteira.
*/
async function buscarPessoas() {
  const ultima = Math.max(0, ...pessoas.map((p) => new Date(p.atualizado_em).getTime()));
  const [mudancas, total] = await Promise.all([
    carregarMudancas(servico.id, new Date(Math.max(0, ultima - 30000)).toISOString()),
    contarPessoas('credenciamento', servico.id)]);
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  mudancas.forEach((p) => porId.set(p.id, p));
  return porId.size === total ? [...porId.values()] : carregarPessoas('credenciamento', servico.id);
}

async function atualizarTudo() {
  buscas += 1;
  const esta = buscas;
  const novos = await Promise.all([buscarPessoas(), carregarItens(servico.id)]);
  // Outra busca começou depois desta: a dela é mais nova
  if (esta !== buscas) return;
  if (JSON.stringify(novos) === JSON.stringify([pessoas, itens])) return;
  [pessoas, itens] = novos;
  mostrarTudo();
}

let atualizando = false;
async function buscarNovidades() {
  // Com uma janela aberta, esperamos: nada muda no meio do atendimento
  if (atualizando || !servico || document.hidden || document.querySelector('dialog[open]')) return;
  atualizando = true;
  try {
    await atualizarTudo();
  } catch {
    // sem internet: o aviso já apareceu, e tentamos de novo depois
  } finally {
    atualizando = false;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  campos.cpf.addEventListener('input', () => { campos.cpf.value = formatarCpf(campos.cpf.value); });
  if (!await iniciarLista()) return;
  setInterval(buscarNovidades, 20000);
  document.addEventListener('visibilitychange', buscarNovidades);
});
