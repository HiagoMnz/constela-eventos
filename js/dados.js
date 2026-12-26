/* ============================================================
   CONSTELA EVENTOS — Dados
   ------------------------------------------------------------
   Este arquivo cuida de CONVERSAR COM O BANCO (Supabase):
     1. Os status possíveis de um evento
     2. (os exemplos agora ficam em supabase/exemplos.sql)
     3. Eventos: carregar, criar, alterar
     4. Funções de apoio usadas em várias páginas
     5. Serviços do evento e Rooming Lists

   Antes os dados ficavam no localStorage (só no navegador).
   Agora ficam no banco: toda a equipe vê a mesma coisa.

   Toda função que fala com o banco é "async": a resposta vem
   pela internet e demora um instante. Quem chama usa "await"
   ("espere a resposta"), por exemplo:
       await carregarEventos();
   Usa o "banco" criado no sessao.js (carregado antes).

   Padrão das respostas do Supabase: { data, error }
     data  → o que pedimos (lista, linha...)
     error → preenchido se deu errado
   ============================================================ */


/* ------------------------------------------------------------
   1. STATUS DOS EVENTOS
   A ordem aqui é a ordem em que aparecem na lista de opções
   (segue o "ciclo de vida" de um evento).
   ------------------------------------------------------------ */
const STATUS_EVENTO = [
  'Orçamento',
  'Pré-evento',
  'Evento',
  'Fechamento',
  'Encerrado',
  'Suspenso',
];


/* ------------------------------------------------------------
   3. EVENTOS NO BANCO
   Cada evento (linha da tabela "eventos") tem:
     id      → identificador INTERNO criado pelo banco (uuid).
               Nunca muda, mesmo que o número seja corrigido.
     numero  → número SEM o "E" (ex.: '0190')
     cliente, nome, status
     data    → 'ANO-MÊS-DIA' ou null (sem data)
   ------------------------------------------------------------ */

// A lista de eventos usada pelas páginas (preenchida pelo banco)
let EVENTOS = [];

// As colunas que o site usa (select = "quais colunas trazer")
const COLUNAS_EVENTO = 'id, numero, cliente, nome, status, data';

// Busca TODOS os eventos, em ordem de número
async function carregarEventos() {
  const { data, error } = await banco.from('eventos').select(COLUNAS_EVENTO).order('numero');
  if (error) throw tratarErro(error, 'Não foi possível carregar os eventos.');
  EVENTOS = data;
  return data;
}

// Busca UM evento pelo id (ou null se não existir)
async function carregarEvento(id) {
  if (!id) return null;
  const { data, error } = await banco.from('eventos').select(COLUNAS_EVENTO).eq('id', id).maybeSingle();
  // 22P02 = id em formato inválido: tratamos como "não achou".
  // Outros erros (ex.: sem internet) precisam aparecer como erro.
  if (error && error.code === '22P02') return null;
  if (error) throw tratarErro(error, 'Não foi possível carregar o evento.');
  return data;
}

// Cria um evento e devolve a linha criada (já com o id)
async function inserirEvento(dados) {
  const { data, error } = await banco.from('eventos').insert(dados).select(COLUNAS_EVENTO).single();
  if (error) throw tratarErro(error, 'Não foi possível criar o evento.');
  return data;
}

/*
  Confere se o banco MEXEU mesmo em alguma linha.
  Quando a linha não existe mais, ou a pessoa perdeu o acesso,
  o banco responde "ok, 0 linhas" SEM erro. Por isso pedimos as
  linhas de volta (.select) e avisamos se não veio nenhuma.
*/
function conferirAlteracao({ data, error }, mensagem) {
  if (error) throw tratarErro(error, mensagem);
  if (data.length === 0) {
    throw tratarErro({}, `${mensagem} Ele pode ter sido excluído, ou o seu acesso mudou.`);
  }
}

// Altera campos de um evento: atualizarEvento(id, { status: 'Evento' })
async function atualizarEvento(id, campos) {
  const resposta = await banco.from('eventos').update(campos).eq('id', id).select('id');
  conferirAlteracao(resposta, 'Não foi possível salvar o evento.');
}


/* ------------------------------------------------------------
   SUGESTÕES DE PASTAS
   As pastas mais usadas nos eventos. Aparecem como
   sugestão ao criar uma pasta (mas pode digitar outro nome).
   ------------------------------------------------------------ */
const PASTAS_SUGERIDAS = [
  'AÉREO',
  'COMBO TORCIDA',
  'COMUNICAÇÃO VISUAL',
  'CONTROLE',
  'CREDENCIAMENTO',
  'DOCUMENTOS CLIENTE',
  'FECHAMENTO',
  'FINANCEIRO',
];


/* ------------------------------------------------------------
   4. FUNÇÕES DE APOIO
   ------------------------------------------------------------ */

/*
  Busca um evento pelo id.
  .find() percorre o array e devolve o PRIMEIRO item em que
  a condição for verdadeira (ou undefined se não achar).
*/
function buscarEvento(id) {
  return EVENTOS.find((evento) => evento.id === id);
}

/*
  CÓDIGO PARA EXIBIÇÃO: número + "E" (padrão da empresa).
  '0190' → '0190E'
  Guardamos o número "limpo" e só colocamos o E na hora de
  mostrar. Assim o padrão fica num lugar só: se um dia
  mudar, mudamos só aqui.
*/
function formatarCodigo(evento) {
  return `${evento.numero}E`;
}

/*
  Padroniza o número digitado: tira tudo que não for dígito
  e completa com zeros à esquerda até ter 4 dígitos.
    '190'   → '0190'
    '0190E' → '0190'  (se alguém digitar o E, ele é removido)
  replace(/\D/g, '') = "troque tudo que NÃO é dígito por nada"
  padStart(4, '0')   = "complete com '0' no início até 4 casas"
*/
function padronizarNumero(texto) {
  return texto.replace(/\D/g, '').padStart(4, '0');
}

/*
  Transforma '2027-02-24' em '24/02/2027' (formato brasileiro).
  Se não tiver data, devolve um traço.
*/
function formatarData(dataTexto) {
  if (!dataTexto) return '—';
  // split('-') quebra o texto nos traços: ['2027', '02', '24']
  const [ano, mes, dia] = dataTexto.split('-');
  return `${dia}/${mes}/${ano}`;
}

/*
  PROXIMIDADE (a bolinha colorida do SharePoint)
  O sistema calcula sozinho quantos dias faltam:
    - já passou      → cinza
    - até 30 dias    → laranja (urgente)
    - até 60 dias    → amarelo (atenção)
    - mais de 60     → verde   (tranquilo)
    - sem data       → nenhuma bolinha
  Devolve a classe CSS e um texto (o texto é para
  acessibilidade: cor sozinha não informa nada para quem
  não enxerga ou é daltônico).
*/
function calcularProximidade(dataTexto) {
  if (!dataTexto) return null;

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);                    // zera as horas: comparamos só os dias
  const dataEvento = new Date(dataTexto + 'T00:00:00');

  // A diferença entre duas datas vem em MILISSEGUNDOS.
  // 1 dia = 1000 ms × 60 s × 60 min × 24 h
  const UM_DIA = 1000 * 60 * 60 * 24;
  const diasFaltando = Math.round((dataEvento - hoje) / UM_DIA);

  if (diasFaltando < 0)   return { classe: 'proximidade--passou',  texto: 'Evento já realizado' };
  if (diasFaltando === 0) return { classe: 'proximidade--urgente', texto: 'É hoje!' };
  if (diasFaltando <= 30) return { classe: 'proximidade--urgente', texto: `Faltam ${diasFaltando} dias` };
  if (diasFaltando <= 60) return { classe: 'proximidade--atencao', texto: `Faltam ${diasFaltando} dias` };
  return { classe: 'proximidade--tranquilo', texto: `Faltam ${diasFaltando} dias` };
}

/*
  Converte o status em um nome de classe CSS.
  'Pré-evento' → 'status--pre-evento'
  normalize('NFD') + replace tiram os acentos;
  toLowerCase deixa tudo minúsculo.
*/
function classeDoStatus(status) {
  const semAcento = status.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return 'status--' + semAcento.toLowerCase().replace(/\s+/g, '-');
}


/* ------------------------------------------------------------
   5. SERVIÇOS DO EVENTO E ROOMING LISTS
   Tabela "servicos": os cartões do evento (pastas, roomings).
   Tabela "roomings": os dados de cada rooming list, guardados
   inteiros numa coluna JSON ("dados"), um por serviço.
   ------------------------------------------------------------ */
async function carregarServicosDoEvento(idEvento) {
  const { data, error } = await banco.from('servicos')
    .select('id, tipo, nome').eq('evento_id', idEvento).order('criado_em');
  if (error) throw tratarErro(error, 'Não foi possível carregar os serviços.');
  return data;
}

async function inserirServico(idEvento, tipo, nome) {
  const { data, error } = await banco.from('servicos')
    .insert({ evento_id: idEvento, tipo, nome }).select('id, tipo, nome').single();
  if (error) throw tratarErro(error, 'Não foi possível criar o serviço.');
  return data;
}

async function renomearServico(idServico, nome) {
  const resposta = await banco.from('servicos').update({ nome }).eq('id', idServico).select('id');
  conferirAlteracao(resposta, 'Não foi possível renomear o serviço.');
}

// Apagar o serviço apaga junto a rooming dele (o banco faz isso: "cascade")
async function excluirServicoDoBanco(idServico) {
  const { error } = await banco.from('servicos').delete().eq('id', idServico);
  if (error) throw tratarErro(error, 'Não foi possível excluir.');
}

/*
  UMA rooming: { dados, versao } (ou null se ainda não foi salva).
  "versao" é o horário da última gravação. Ela serve para saber,
  na hora de salvar, se outra pessoa gravou depois que lemos.
*/
async function carregarRooming(idServico) {
  const { data, error } = await banco.from('roomings')
    .select('dados, atualizado_em').eq('servico_id', idServico).maybeSingle();
  if (error) throw tratarErro(error, 'Não foi possível carregar a rooming list.');
  return data ? { dados: data.dados, versao: data.atualizado_em } : null;
}

/*
  Várias roomings de uma vez (para os cartões da página do
  evento). Devolve um objeto: { idDoServico: dados, ... }
  .in('coluna', lista) = "onde a coluna é um destes valores"
*/
async function carregarRoomings(idsServicos) {
  if (idsServicos.length === 0) return {};
  const { data, error } = await banco.from('roomings').select('servico_id, dados').in('servico_id', idsServicos);
  if (error) throw tratarErro(error, 'Não foi possível carregar as rooming lists.');
  const resultado = {};
  data.forEach((linha) => { resultado[linha.servico_id] = linha.dados; });
  return resultado;
}

/*
  Salva a rooming SÓ SE ninguém gravou depois da "versao" que
  lemos. Devolve a versão nova, ou null se outra pessoa gravou
  antes (quem chamou decide o que fazer: veja salvar(), no
  rooming.js).
    - versao null → ainda não existia: insert (cria)
    - com versao  → update com duas condições: o serviço E a versão
*/
async function salvarRooming(idServico, dados, versao) {
  const linha = {
    dados,
    atualizado_em: new Date().toISOString(),
    atualizado_por: USUARIO.id,
  };
  const pedido = versao === null
    ? banco.from('roomings').insert({ servico_id: idServico, ...linha })
    : banco.from('roomings').update(linha).eq('servico_id', idServico).eq('atualizado_em', versao);

  const { data, error } = await pedido.select('atualizado_em');
  if (error && error.code === '23505') return null;     // outra pessoa criou antes
  if (error) throw tratarErro(error, 'Não foi possível salvar a rooming list.');
  return data.length > 0 ? data[0].atualizado_em : null;
}

/*
  Formata um número como dinheiro brasileiro: 1234.5 → "R$ 1.234,50".
  Intl.NumberFormat é uma ferramenta do próprio navegador que
  conhece o formato de cada país (vírgula, ponto, símbolo...).
*/
const FORMATO_MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function formatarMoeda(valor) {
  return FORMATO_MOEDA.format(valor || 0);
}

/*
  Tira acentos, espaços extras e deixa minúsculo.
  Serve para COMPARAR textos digitados de jeitos diferentes:
  "Quádruplo", "QUADRUPLO" e " quadruplo " viram "quadruplo".
*/
function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
