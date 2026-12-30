/* ============================================================
   CONSTELA EVENTOS — Dados
   ------------------------------------------------------------
   Este arquivo cuida de CONVERSAR COM O BANCO (Supabase):
     1. Os status possíveis de um evento
     2. (os exemplos agora ficam em supabase/exemplos.sql)
     3. Eventos: carregar, criar, alterar
     4. Funções de apoio usadas em várias páginas
     5. Serviços do evento e Rooming Lists
     6. Malha Aérea: chegadas e saídas dos passageiros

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

const UM_DIA = 1000 * 60 * 60 * 24;   // milissegundos em um dia

// Transforma '2027-02-23' em uma data (meia-noite, horário local)
function paraData(texto) {
  return new Date(texto + 'T00:00:00');
}

// Quantas diárias (noites) entre check-in e check-out
function contarDiarias(checkin, checkout) {
  if (!checkin || !checkout) return 0;
  const dias = Math.round((paraData(checkout) - paraData(checkin)) / UM_DIA);
  return Math.max(0, dias);   // nunca negativo
}

/*
  Cria um id curto e único, ex.: "lq3k9x2f7a".
  Date.now() sozinho pode repetir quando criamos muitos
  quartos no mesmo milissegundo (na importação!), por isso
  juntamos um pedaço aleatório (Math.random).
  toString(36) escreve o número usando 0-9 e a-z (fica curto).
*/
function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Atalho: cria um elemento com classe e texto (texto = seguro!)
function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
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

  // A diferença entre duas datas vem em MILISSEGUNDOS (UM_DIA)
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

// Já existe outro serviço deste tipo com esse nome? (ignora acentos e maiúsculas)
function nomeJaUsado(servicos, tipo, nome, idParaIgnorar) {
  return servicos.some((s) => s.tipo === tipo && s.id !== idParaIgnorar
    && normalizarTexto(s.nome) === normalizarTexto(nome));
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
  ESTRUTURA DO EVENTO: tabela "estruturas" (supabase/estrutura.sql).
  Mesma ideia da rooming: { dados, versao }, e só grava se ninguém
  gravou depois da versão que lemos (devolve null nesse caso).
*/
// Estes códigos significam "essa tabela não existe"
function faltaATabela(error) {
  return error.code === 'PGRST205' || error.code === '42P01';
}

function erroDaEstrutura(error, mensagem) {
  return tratarErro(error, faltaATabela(error)
    ? 'A tabela da estrutura ainda não foi criada no banco. Rode o arquivo supabase/estrutura.sql no Supabase.'
    : mensagem);
}

async function carregarEstrutura(idServico) {
  const { data, error } = await banco.from('estruturas')
    .select('dados, atualizado_em').eq('servico_id', idServico).maybeSingle();
  if (error) throw erroDaEstrutura(error, 'Não foi possível carregar a estrutura do evento.');
  return data ? { dados: data.dados, versao: data.atualizado_em } : null;
}

// Várias de uma vez, para os cartões do evento: { idDoServico: dados }
async function carregarEstruturas(idsServicos) {
  if (idsServicos.length === 0) return {};
  const { data, error } = await banco.from('estruturas').select('servico_id, dados').in('servico_id', idsServicos);
  // Sem a tabela, o cartão só fica sem o resumo: a página continua abrindo
  if (error && faltaATabela(error)) return {};
  if (error) throw erroDaEstrutura(error, 'Não foi possível carregar as estruturas do evento.');
  return Object.fromEntries(data.map((linha) => [linha.servico_id, linha.dados]));
}

async function salvarEstrutura(idServico, dados, versao) {
  const linha = {
    dados,
    atualizado_em: new Date().toISOString(),
    atualizado_por: USUARIO.id,
  };
  const pedido = versao === null
    ? banco.from('estruturas').insert({ servico_id: idServico, ...linha })
    : banco.from('estruturas').update(linha).eq('servico_id', idServico).eq('atualizado_em', versao);

  const { data, error } = await pedido.select('atualizado_em');
  if (error && error.code === '23505') return null;     // outra pessoa criou antes
  if (error) throw erroDaEstrutura(error, 'Não foi possível salvar a estrutura do evento.');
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


/* ------------------------------------------------------------
   6. MALHA AÉREA
   Tabela "malha_passageiros" (supabase/malha.sql): uma linha
   por passageiro em cada sentido ('in' = chegada, 'out' = saída).
   ------------------------------------------------------------ */
const COLUNAS_MALHA = 'id, sentido, nome, grupo, tipo, hotel, companhia, voo, cidade, '
  + 'aeroporto, data, horario, transfer, observacao, atualizado_em';

function erroDaMalha(error, mensagem) {
  // Estes códigos significam "essa tabela não existe"
  const semTabela = error.code === 'PGRST205' || error.code === '42P01';
  return tratarErro(error, semTabela
    ? 'A tabela da malha aérea ainda não foi criada no banco. Rode o arquivo supabase/malha.sql no Supabase.'
    : mensagem);
}

/*
  Todos os passageiros da malha. O Supabase entrega no máximo
  1000 linhas por pedido, e um evento grande passa disso: por
  isso pedimos em partes, até vir uma parte vazia.
  range(1000, 1999) = "da linha 1000 até a 1999".
*/
async function carregarMalha(idServico) {
  const linhas = [];
  for (;;) {
    const { data, error } = await banco.from('malha_passageiros')
      .select(COLUNAS_MALHA).eq('servico_id', idServico).order('id')
      .range(linhas.length, linhas.length + 999);
    if (error) throw erroDaMalha(error, 'Não foi possível carregar a malha aérea.');
    if (data.length === 0) return linhas;
    // O banco devolve '17:15:00'; usamos sempre '17:15'
    linhas.push(...data.map((p) => ({
      ...p,
      horario: p.horario && p.horario.slice(0, 5),
      transfer: p.transfer && p.transfer.slice(0, 5),
    })));
  }
}

// Só as contagens, para o cartão do evento: { in: 490, out: 446 }
async function contarMalha(idServico) {
  const contar = async (sentido) => {
    // head: true = "não mande as linhas, só o total"
    const { count, error } = await banco.from('malha_passageiros')
      .select('id', { count: 'exact', head: true }).eq('servico_id', idServico).eq('sentido', sentido);
    // Sem a tabela, este tipo de pedido volta sem erro e sem total
    if (error || count === null) throw error || new Error('Não foi possível contar a malha.');
    return count;
  };
  const [chegadas, saidas] = await Promise.all([contar('in'), contar('out')]);
  return { in: chegadas, out: saidas };
}

// Grava vários de uma vez, em partes de 500
async function inserirNaMalha(idServico, passageiros) {
  for (let i = 0; i < passageiros.length; i += 500) {
    const parte = passageiros.slice(i, i + 500).map((p) => ({ ...p, servico_id: idServico }));
    const { error } = await banco.from('malha_passageiros').insert(parte);
    if (error) throw erroDaMalha(error, 'Não foi possível salvar os passageiros.');
  }
}

/*
  Altera um passageiro SÓ SE ninguém mexeu nele desde que o
  carregamos: além do id, conferimos o "atualizado_em".
*/
async function atualizarNaMalha(passageiro, dados) {
  const { data, error } = await banco.from('malha_passageiros')
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: USUARIO.id })
    .eq('id', passageiro.id)
    .eq('atualizado_em', passageiro.atualizado_em)
    .select('id');
  if (error) throw erroDaMalha(error, 'Não foi possível salvar o passageiro.');
  if (data.length === 0) {
    throw tratarErro({}, 'Outra pessoa alterou ou excluiu este passageiro. Recarregue a página para ver a versão atual.');
  }
}

async function excluirDaMalha(id) {
  const { error } = await banco.from('malha_passageiros').delete().eq('id', id);
  if (error) throw erroDaMalha(error, 'Não foi possível excluir o passageiro.');
}


/* ------------------------------------------------------------
   7. TIPOS E GRUPOS DE PARTICIPANTES
   Tabela "evento_opcoes" (supabase/tipos-e-grupos.sql): cada
   evento cria as próprias opções.
     campo = 'tipo' ou 'grupo'; nome = 'Palestrante'
   No passageiro fica gravado o TEXTO, e não o id da opção: assim
   a planilha e os passageiros antigos funcionam sem cadastro.
   ------------------------------------------------------------ */
function erroDasOpcoes(error, mensagem) {
  return tratarErro(error, faltaATabela(error)
    ? 'Os tipos e grupos ainda não foram criados no banco. Rode o arquivo supabase/tipos-e-grupos.sql no Supabase.'
    : mensagem);
}

// null = a tabela ainda não existe (a malha funciona sem ela)
async function carregarOpcoesDoEvento(idEvento) {
  const { data, error } = await banco.from('evento_opcoes')
    .select('id, campo, nome').eq('evento_id', idEvento).order('nome');
  if (error && faltaATabela(error)) return null;
  if (error) throw erroDasOpcoes(error, 'Não foi possível carregar os tipos e grupos.');
  return data;
}

async function criarOpcaoDoEvento(idEvento, campo, nome) {
  const { error } = await banco.from('evento_opcoes').insert({ evento_id: idEvento, campo, nome });
  // 23505 = já existe: outra pessoa criou a mesma opção agora há pouco
  if (error && error.code !== '23505') throw erroDasOpcoes(error, 'Não foi possível criar a opção.');
}

async function renomearOpcaoDoEvento(id, nome) {
  const { error } = await banco.from('evento_opcoes').update({ nome }).eq('id', id);
  if (error) throw erroDasOpcoes(error, 'Não foi possível renomear a opção.');
}

async function excluirOpcaoDoEvento(id) {
  const { error } = await banco.from('evento_opcoes').delete().eq('id', id);
  if (error) throw erroDasOpcoes(error, 'Não foi possível excluir a opção.');
}

// Troca o texto em todos os passageiros da malha que o usam
async function trocarNaMalha(idServico, campo, antigo, novo) {
  const { error } = await banco.from('malha_passageiros')
    .update({ [campo]: novo, atualizado_em: new Date().toISOString(), atualizado_por: USUARIO.id })
    .eq('servico_id', idServico).eq(campo, antigo);
  if (error) throw erroDaMalha(error, 'Não foi possível atualizar os passageiros.');
}
