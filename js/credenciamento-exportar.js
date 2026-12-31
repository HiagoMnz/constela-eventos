/* ============================================================
   CONSTELA EVENTOS — O que sai na prévia, no PDF e no Excel do
   Credenciamento
   ------------------------------------------------------------
   São até três blocos: Pessoas, Itens e Por grupo. Quem desenha
   a prévia e os arquivos é o lista-exportar.js.
   ============================================================ */

// "24/02 14:32" na tela e no PDF; data e hora de verdade no Excel
function celulaHorario(texto, vazio) {
  if (!texto) return celulaTexto(vazio);
  const quando = new Date(texto);
  const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dois = (numero) => String(numero).padStart(2, '0');
  const dia = `${quando.getFullYear()}-${dois(quando.getMonth() + 1)}-${dois(quando.getDate())}`;
  return { texto: `${diaDoHorario(texto)} ${hora}`, valor: dataExcel(dia, hora), formato: FORMATO_EXCEL.dataHora, alinhar: 'center' };
}

function quemConfirmou(p) {
  if (!p.confirmado_em) return '';
  return p.confirmado_manual ? 'Equipe' : 'Participante';
}

const COLUNAS_CREDENCIAMENTO = [
  { titulo: 'Nome', largura: 30, celula: (p) => celulaTexto(p.nome) },
  { titulo: 'CPF', largura: 19, opcional: true, celula: (p) => celulaTexto(p.cpf) },
  { titulo: 'Nascimento', largura: 16, opcional: true, celula: (p) => celulaData(p.nascimento) },
  { titulo: 'Grupo', largura: 18, opcional: true, celula: (p) => celulaTexto(p.grupo) },
  { titulo: 'Tipo', largura: 19, opcional: true, celula: (p) => celulaTexto(p.tipo) },
  { titulo: 'Previsto', largura: 18, opcional: true, celula: (p) => celulaTexto(previstosDaPessoa(p).map(nomeDoItem).join(', ')) },
  { titulo: 'Chegada', largura: 14, celula: (p) => celulaHorario(p.chegou_em, SITUACOES_CHEGADA.falta) },
  { titulo: 'Pegou', largura: 26, opcional: true, celula: (p) => celulaTexto(itensDaPessoa(p).map(nomeDoItem).join(', ')) },
  { titulo: 'Recebimento confirmado', largura: 20, celula: (p) => celulaHorario(p.confirmado_em, SITUACOES_CONFIRMACAO.falta) },
  { titulo: 'Confirmado por', largura: 15, opcional: true, celula: (p) => celulaTexto(quemConfirmou(p)) },
  { titulo: 'Motivo', largura: 24, opcional: true, celula: (p) => celulaTexto(p.confirmado_motivo) },
  { titulo: 'Observação', largura: 23, opcional: true, celula: (p) => celulaTexto(p.observacao) },
];

// Conta só as pessoas que estão na tela
const contarNaLista = (lista, campo, item) => lista.filter((p) => p[campo].includes(item.id)).length;

const colunasDosItensEntregues = (lista) => [
  { titulo: 'Item', largura: 40, celula: (item) => celulaTexto(nomeDoItem(item)) },
  { titulo: 'Previstos', largura: 13, celula: (item) => celulaNumero(contarNaLista(lista, 'previstos', item)) },
  { titulo: 'Entregues', largura: 13, celula: (item) => celulaNumero(contarNaLista(lista, 'pegou', item)) },
];

// O estoque é do evento inteiro: com filtro, confundiria
const COLUNAS_ESTOQUE = [
  { titulo: 'Estoque', largura: 13, celula: (item) => (item.quantidade === null ? celulaTexto('—') : celulaNumero(item.quantidade)) },
  { titulo: 'Restam', largura: 13, celula: (item) => (item.quantidade === null ? celulaTexto('—')
    : { ...celulaNumero(restamDoItem(item)), alerta: restamDoItem(item) <= 0 }) },
];

const COLUNAS_POR_GRUPO = [
  { titulo: 'Grupo', largura: 40, celula: (grupo) => celulaTexto(grupo.nome) },
  { titulo: 'Na lista', largura: 13, celula: (grupo) => celulaNumero(grupo.pessoas.length) },
  { titulo: 'Chegaram', largura: 13, celula: (grupo) => celulaNumero(grupo.pessoas.filter((p) => p.chegou_em).length) },
  { titulo: 'Confirmaram', largura: 13, celula: (grupo) => celulaNumero(grupo.pessoas.filter((p) => p.confirmado_em).length) },
];

function separarPorGrupo(lista) {
  const grupos = new Map();
  lista.forEach((p) => {
    const chave = normalizarTexto(p.grupo);
    if (!grupos.has(chave)) grupos.set(chave, { nome: p.grupo || 'Sem grupo', pessoas: [] });
    grupos.get(chave).pessoas.push(p);
  });
  // "Sem grupo" fica por último
  return [...grupos].sort(([a], [b]) => comparar(a, b)).map(([, grupo]) => grupo);
}

function montarConteudo() {
  const lista = classificar(filtrar());
  const filtros = filtrosLigados();
  const chegaram = lista.filter((p) => p.chegou_em).length;

  const blocos = [montarBloco('Pessoas', COLUNAS_CREDENCIAMENTO, lista)];
  if (itens.length > 0) {
    blocos.push(montarBloco('Itens',
      [...colunasDosItensEntregues(lista), ...(filtros.length === 0 ? COLUNAS_ESTOQUE : [])], itens));
  }
  if (lista.some((p) => p.grupo)) blocos.push(montarBloco('Por grupo', COLUNAS_POR_GRUPO, separarPorGrupo(lista)));
  return {
    titulo: 'Credenciamento',
    tituloCurto: 'Credenciamento',
    vazio: lista.length === 0,
    filtros,
    blocos,
    totais: [
      ['Pessoas', lista.length],
      ['Chegaram', chegaram],
      ['A chegar', lista.length - chegaram],
      ['Confirmaram', lista.filter((p) => p.confirmado_em).length],
    ],
    aviso: '',
  };
}
