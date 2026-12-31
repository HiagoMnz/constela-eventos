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
     7. Tipos e grupos de participantes
     8. Registro de contatos, Lista de vendas e produtos
     9. Credenciamento: chegadas, itens e entregas
    10. Lista de transfer: tipos de veículo e veículos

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
  CÓDIGO PARA EXIBIÇÃO: número + as letras da agência.
  Na Constela é o "E": '0190' → '0190E'. Cada agência escolhe
  as suas (ou nenhuma) na página Configurações.
  Guardamos o número "limpo" e só colocamos as letras na hora de
  mostrar. Assim o padrão fica num lugar só: se um dia
  mudar, mudamos só aqui.
*/
function formatarCodigo(evento) {
  return `${evento.numero}${AGENCIA.sufixo_evento}`;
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

/*
  LINKS DAS PASTAS (coluna "link", do links-das-pastas.sql).
  Lidos à parte, e só na página do evento: enquanto o SQL não for
  rodado, as pastas aparecem sem link e o resto funciona igual.
*/
// 42703 e PGRST204 = falta uma coluna
const faltaColunaLink = (error) => error.code === '42703' || error.code === 'PGRST204';

function erroDoLink(error, mensagem) {
  return tratarErro(error, faltaColunaLink(error)
    ? 'Falta um passo no Supabase para guardar os links: rode o arquivo links-das-pastas.sql.'
    : mensagem);
}

// Devolve { idDaPasta: 'https://...' }
async function carregarLinksDasPastas(idEvento) {
  const { data, error } = await banco.from('servicos')
    .select('id, link').eq('evento_id', idEvento).eq('tipo', 'pasta');
  if (error && faltaColunaLink(error)) return {};
  if (error) throw tratarErro(error, 'Não foi possível carregar os links das pastas.');
  return Object.fromEntries(data.map((pasta) => [pasta.id, pasta.link]));
}

async function inserirPasta(idEvento, nome, link) {
  const { data, error } = await banco.from('servicos')
    .insert({ evento_id: idEvento, tipo: 'pasta', nome, link }).select('id, tipo, nome, link').single();
  if (error) throw erroDoLink(error, 'Não foi possível criar a pasta.');
  return data;
}

async function salvarPasta(idPasta, nome, link) {
  const resposta = await banco.from('servicos').update({ nome, link }).eq('id', idPasta).select('id');
  if (resposta.error) throw erroDoLink(resposta.error, 'Não foi possível salvar a pasta.');
  conferirAlteracao(resposta, 'Não foi possível salvar a pasta.');
}

async function renomearServico(idServico, nome) {
  const resposta = await banco.from('servicos').update({ nome }).eq('id', idServico).select('id');
  conferirAlteracao(resposta, 'Não foi possível renomear o serviço.');
}

// Apagar o serviço apaga junto a rooming dele (o banco faz isso: "cascade")
async function excluirServicoDoBanco(idServico) {
  const { error } = await banco.from('servicos').delete().eq('id', idServico);
  if (error) throw tratarErro(error, 'Não foi possível excluir.');
  // As fotos estão fora do banco: o "cascade" não chega nelas
  try {
    const fotos = await listarFotos(idServico);
    if (fotos.length > 0) await apagarFotos(idServico, fotos.map((f) => f.id));
  } catch (falha) {
    console.error(falha);                    // o serviço já foi excluído
  }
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
  FOTOS DA ESTRUTURA: ficam no Storage, a área de arquivos do
  Supabase (supabase/fotos.sql), e não no banco. O caminho é
      agência / serviço / id da foto.jpg
  e só a própria agência abre a pasta dela.

  As primeiras fotos foram para a tabela "estrutura_imagens". Elas
  continuam lá; o site copia para o Storage e, enquanto a cópia não
  existe, lê da tabela.
*/
const CAIXA_DE_FOTOS = 'estrutura-imagens';
const pastaDasFotos = (idServico) => `${USUARIO.agencia_id}/${idServico}`;
const caminhoDaFoto = (idServico, id) => `${pastaDasFotos(idServico)}/${id}.jpg`;

function erroDaFoto(error, mensagem) {
  return tratarErro(error, /bucket not found/i.test(error.message || '')
    ? 'A área de fotos ainda não foi criada. Rode o arquivo supabase/fotos.sql no Supabase.'
    : mensagem);
}

// "arquivo" é a foto em texto (data:image/jpeg;base64,...)
async function enviarFoto(idServico, id, arquivo) {
  const conteudo = await (await fetch(arquivo)).blob();      // texto → arquivo de verdade
  const { error } = await banco.storage.from(CAIXA_DE_FOTOS)
    .upload(caminhoDaFoto(idServico, id), conteudo, { contentType: 'image/jpeg' });
  if (error) throw erroDaFoto(error, 'Não foi possível enviar a imagem.');
}

function arquivoEmTexto(arquivo) {
  return new Promise((pronto, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => pronto(leitor.result);
    leitor.onerror = () => falhou(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

// Os arquivos de um serviço no Storage: [{ id, criado_em }]
async function listarFotos(idServico) {
  const { data, error } = await banco.storage.from(CAIXA_DE_FOTOS).list(pastaDasFotos(idServico), { limit: 1000 });
  if (error) throw erroDaFoto(error, 'Não foi possível carregar as imagens.');
  return data.map((arquivo) => ({ id: arquivo.name.replace(/\.jpg$/, ''), criado_em: arquivo.created_at }));
}

// Devolve { idDaFoto: arquivo em texto }; as que não existem ficam de fora
async function buscarFotos(idServico, ids) {
  const fotos = {};
  let falha = null;
  await Promise.all(ids.map(async (id) => {
    const { data, error } = await banco.storage.from(CAIXA_DE_FOTOS).download(caminhoDaFoto(idServico, id));
    if (data) fotos[id] = await arquivoEmTexto(data);
    else falha = error;
  }));
  const faltam = ids.filter((id) => !fotos[id]);
  if (faltam.length === 0) return fotos;

  const { data, error } = await banco.from('estrutura_imagens').select('id, arquivo').in('id', faltam);
  if (error && !faltaATabela(error)) throw tratarErro(error, 'Não foi possível carregar as imagens.');
  (data || []).forEach((linha) => { fotos[linha.id] = linha.arquivo; });
  if (faltam.every((id) => fotos[id])) return fotos;

  // Sumiu mesmo, ou foi a internet? Se a pasta abre e a foto está nela, foi falha
  const existentes = new Set((await listarFotos(idServico)).map((f) => f.id));
  if (faltam.some((id) => !fotos[id] && existentes.has(id))) {
    throw erroDaFoto(falha, 'Não foi possível carregar as imagens.');
  }
  return fotos;
}

// Apaga as que não estão em "emUso" (um Set de ids) e têm mais de um dia
async function apagarFotosSemUso(idServico, emUso) {
  const ontem = Date.now() - 24 * 60 * 60 * 1000;
  const semUso = (lista) => lista
    .filter((f) => !emUso.has(f.id) && new Date(f.criado_em).getTime() < ontem).map((f) => f.id);

  // Primeiro a tabela antiga, para a foto não ser copiada de novo
  const { data, error } = await banco.from('estrutura_imagens').select('id, criado_em').eq('servico_id', idServico);
  if (error && !faltaATabela(error)) throw error;
  const antigas = semUso(data || []);
  if (antigas.length > 0) {
    const { error: falha } = await banco.from('estrutura_imagens').delete().in('id', antigas);
    if (falha) throw falha;
  }
  const sobras = semUso(await listarFotos(idServico));
  if (sobras.length > 0) await apagarFotos(idServico, sobras);
}

async function apagarFotos(idServico, ids) {
  const { error } = await banco.storage.from(CAIXA_DE_FOTOS).remove(ids.map((id) => caminhoDaFoto(idServico, id)));
  if (error) throw error;
}

/*
  Copia para o Storage as fotos da agência que só existem na tabela
  antiga. Nada é apagado da tabela. Uma de cada vez, sem pressa: a
  página já está funcionando enquanto isso.
*/
async function copiarFotosAntigas() {
  const { data, error } = await banco.from('estrutura_imagens').select('id, servico_id');
  if (error || data.length === 0) return;
  for (const idServico of new Set(data.map((linha) => linha.servico_id))) {
    const copiadas = new Set((await listarFotos(idServico)).map((f) => f.id));
    for (const { id } of data.filter((linha) => linha.servico_id === idServico && !copiadas.has(linha.id))) {
      const resposta = await banco.from('estrutura_imagens').select('arquivo').eq('id', id).maybeSingle();
      if (resposta.data) await enviarFoto(idServico, id, resposta.data.arquivo);
    }
  }
}

/*
  Formata um número como dinheiro brasileiro: 1234.5 → "R$ 1.234,50".
  Intl.NumberFormat é uma ferramenta do próprio navegador que
  conhece o formato de cada país (vírgula, ponto, símbolo...).
*/
const FORMATO_MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/*
  O computador guarda alguns decimais com uma sobra minúscula: a
  mesma soma, feita em outra ordem, pode dar 10,655 ou 10,6549999.
  Tiramos a sobra antes de arredondar, senão duas telas mostrariam
  1 centavo de diferença para o mesmo total.
*/
function formatarMoeda(valor) {
  return FORMATO_MOEDA.format(Number((valor || 0).toFixed(6)));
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
async function carregarMalha(idServico, colunas = COLUNAS_MALHA) {
  const linhas = [];
  for (;;) {
    const { data, error } = await banco.from('malha_passageiros')
      .select(colunas).eq('servico_id', idServico).order('id')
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


/* ------------------------------------------------------------
   8. REGISTRO DE CONTATOS, LISTA DE VENDAS E PRODUTOS
   Tabelas "contatos", "vendas" e "produtos"
   (supabase/contatos-vendas.sql). Uma linha por contato e uma
   por venda, com os participantes e pagamentos dentro dela; os produtos são de cada evento.
   Como as duas listas funcionam igual, as funções recebem o
   nome da tabela: carregarPessoas('vendas', idDoServico).
   ------------------------------------------------------------ */
const COLUNAS_PESSOAS = {
  contatos: 'id, nome, data_contato, telefone, email, grupo, tipo, produto_id, '
    + 'atendido_por, situacao, observacao, atualizado_em',
  vendas: 'id, contato_id, nome, grupo, telefone, email, data_venda, produto_id, participantes, '
    + 'valor, pagamentos, situacao, observacao, atualizado_em',
  credenciamento: 'id, nome, cpf, nascimento, grupo, tipo, observacao, previstos, pegou, '
    + 'chegou_em, confirmado_em, confirmado_manual, confirmado_motivo, atualizado_em',
};

function erroDaLista(tabela, error, mensagem) {
  return tabela === 'credenciamento' ? erroDoCredenciamento(error, mensagem) : erroDasVendas(error, mensagem);
}

function erroDasVendas(error, mensagem) {
  // 42703 = falta uma coluna
  if (error.code === '42703') {
    return tratarErro(error, 'O banco precisa de uma atualização. Rode o arquivo supabase/participantes.sql no Supabase.');
  }
  return tratarErro(error, faltaATabela(error)
    ? 'As tabelas de contatos e vendas ainda não foram criadas no banco. Rode o arquivo supabase/contatos-vendas.sql no Supabase.'
    : mensagem);
}

// Em partes de 1000, como na malha
async function carregarPessoas(tabela, idServico) {
  const linhas = [];
  for (;;) {
    const { data, error } = await banco.from(tabela)
      .select(COLUNAS_PESSOAS[tabela]).eq('servico_id', idServico).order('id')
      .range(linhas.length, linhas.length + 999);
    if (error) throw erroDaLista(tabela, error, 'Não foi possível carregar a lista.');
    if (data.length === 0) return linhas;
    linhas.push(...data);
  }
}

// Só o total, para o cartão do evento
async function contarPessoas(tabela, idServico) {
  const { count, error } = await banco.from(tabela)
    .select('id', { count: 'exact', head: true }).eq('servico_id', idServico);
  if (error || count === null) throw error || new Error('Não foi possível contar a lista.');
  return count;
}

/*
  Cria (original = null) ou altera uma pessoa. Só altera SE
  ninguém mexeu nela desde que a carregamos ("atualizado_em").
*/
async function salvarPessoa(tabela, idServico, original, dados) {
  if (!original) {
    const { error } = await banco.from(tabela).insert({ ...dados, servico_id: idServico });
    if (error) throw erroDaLista(tabela, error, 'Não foi possível salvar.');
    return;
  }
  const { data, error } = await banco.from(tabela)
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: USUARIO.id })
    .eq('id', original.id).eq('atualizado_em', original.atualizado_em)
    .select('id');
  if (error) throw erroDaLista(tabela, error, 'Não foi possível salvar.');
  if (data.length === 0) {
    throw tratarErro({}, 'Outra pessoa alterou ou excluiu este registro. Recarregue a página para ver a versão atual.');
  }
}

async function excluirPessoa(tabela, id) {
  const { error } = await banco.from(tabela).delete().eq('id', id);
  if (error) throw erroDaLista(tabela, error, 'Não foi possível excluir.');
}

async function carregarProdutos(idEvento) {
  const { data, error } = await banco.from('produtos')
    .select('id, nome, valor, faixas, descricao, pedir').eq('evento_id', idEvento).order('nome');
  if (error) throw erroDasVendas(error, 'Não foi possível carregar os produtos.');
  return data;
}

// Cria (id = null) ou altera um produto
async function salvarProduto(idEvento, id, dados) {
  const pedido = id
    ? banco.from('produtos').update(dados).eq('id', id)
    : banco.from('produtos').insert({ ...dados, evento_id: idEvento });
  const { data, error } = await pedido.select('id');
  if (error) throw erroDasVendas(error, 'Não foi possível salvar o produto.');
  if (data.length === 0) throw tratarErro({}, 'Este produto não existe mais. Recarregue a página.');
}

async function excluirProduto(id) {
  const { error } = await banco.from('produtos').delete().eq('id', id);
  // 23503 = ainda há contato ou venda ligado a ele
  if (error) {
    throw erroDasVendas(error, error.code === '23503'
      ? 'Este produto está em uso em um contato ou em uma venda, por isso não pode ser excluído.'
      : 'Não foi possível excluir o produto.');
  }
}


/* ------------------------------------------------------------
   9. CREDENCIAMENTO
   Tabelas do supabase/credenciamento.sql:
     credenciamento          → as pessoas (usa também as funções
                               da parte 8: carregarPessoas...)
     credenciamento_itens    → o que o evento entrega
     credenciamento_entregas → quem pegou o quê
   E o OK da pessoa: confirmacao.sql e recebimento.sql.
   ------------------------------------------------------------ */
function erroDoCredenciamento(error, mensagem) {
  if (faltaATabela(error)) {
    return tratarErro(error, 'As tabelas do credenciamento ainda não foram criadas no banco. Rode o arquivo supabase/credenciamento.sql no Supabase.');
  }
  // 42703 = falta uma coluna; PGRST202 = falta uma função
  if (error.code === '42703' || error.code === 'PGRST202') {
    return tratarErro(error, 'O banco precisa de uma atualização. Rode os arquivos confirmacao.sql e recebimento.sql no Supabase.');
  }
  // P0001 = um aviso escrito por nós dentro do banco
  if (error.code === 'P0001') return tratarErro({}, error.message);
  // 23505 = repetido: a lista não aceita o mesmo CPF duas vezes
  if (error.code === '23505') return tratarErro({}, 'Este CPF já está na lista.');
  return tratarErro(error, mensagem);
}

// Grava vários de uma vez, em partes de 500
async function inserirCredenciados(idServico, lista) {
  for (let i = 0; i < lista.length; i += 500) {
    const parte = lista.slice(i, i + 500).map((p) => ({ ...p, servico_id: idServico }));
    const { error } = await banco.from('credenciamento').insert(parte);
    if (error) throw erroDoCredenciamento(error, 'Não foi possível salvar as pessoas.');
  }
}

/*
  Marca a chegada SÓ SE ela ainda não foi marcada: com dois
  balcões atendendo, vale o horário do primeiro.
  .is('coluna', null) = "onde a coluna está vazia"
*/
async function marcarChegada(id) {
  const agora = new Date().toISOString();
  const { error } = await banco.from('credenciamento')
    .update({ chegou_em: agora, atualizado_em: agora, atualizado_por: USUARIO.id })
    .eq('id', id).is('chegou_em', null);
  if (error) throw erroDoCredenciamento(error, 'Não foi possível marcar a chegada.');
}

async function desfazerChegada(id) {
  const { error } = await banco.from('credenciamento')
    .update({ chegou_em: null, atualizado_em: new Date().toISOString(), atualizado_por: USUARIO.id }).eq('id', id);
  if (error) throw erroDoCredenciamento(error, 'Não foi possível desfazer a chegada.');
}

async function carregarItens(idServico) {
  const { data, error } = await banco.from('credenciamento_itens')
    .select('id, nome, opcao, quantidade').eq('servico_id', idServico).order('criado_em');
  if (error) throw erroDoCredenciamento(error, 'Não foi possível carregar os itens.');
  return data;
}

// Cria (id = null) ou altera um item
async function salvarItem(idServico, id, dados) {
  const pedido = id
    ? banco.from('credenciamento_itens').update(dados).eq('id', id)
    : banco.from('credenciamento_itens').insert({ ...dados, servico_id: idServico });
  const { data, error } = await pedido.select('id');
  if (error && error.code === '23505') throw tratarErro({}, 'Este item já está na lista.');
  if (error) throw erroDoCredenciamento(error, 'Não foi possível salvar o item.');
  if (data.length === 0) throw tratarErro({}, 'Este item não existe mais. Recarregue a página.');
}

async function excluirItem(id) {
  const { error } = await banco.from('credenciamento_itens').delete().eq('id', id);
  if (error) {
    throw erroDoCredenciamento(error, error.code === '23503'
      ? 'Alguém já pegou este item, por isso ele não pode ser excluído.'
      : 'Não foi possível excluir o item.');
  }
}

/*
  Só quem mudou de "desde" para cá: com milhares de pessoas, buscar
  a lista inteira a cada toque seria lento.
  .gte = "maior ou igual" (greater than or equal)
*/
async function carregarMudancas(idServico, desde) {
  const { data, error } = await banco.from('credenciamento')
    .select(COLUNAS_PESSOAS.credenciamento).eq('servico_id', idServico).gte('atualizado_em', desde)
    .order('id').range(0, 999);
  if (error) throw erroDoCredenciamento(error, 'Não foi possível atualizar a lista.');
  return data;
}

/*
  Entrega um ou mais itens. upsert com ignoreDuplicates = "se já
  existe, deixa como está": outro balcão pode ter marcado antes.
  O banco anota sozinho o item na coluna "pegou" da pessoa.
*/
async function entregarItens(idServico, idPessoa, idsItens) {
  const { error } = await banco.from('credenciamento_entregas').upsert(
    idsItens.map((id) => ({ servico_id: idServico, pessoa_id: idPessoa, item_id: id })),
    { onConflict: 'pessoa_id,item_id', ignoreDuplicates: true });
  if (error) throw erroDoCredenciamento(error, 'Não foi possível marcar a entrega.');
}

async function desfazerEntrega(idPessoa, idItem) {
  const { error } = await banco.from('credenciamento_entregas').delete()
    .eq('pessoa_id', idPessoa).eq('item_id', idItem);
  if (error) throw erroDoCredenciamento(error, 'Não foi possível desfazer a entrega.');
}

/*
  A CONFIRMAÇÃO DA PESSOA (no lugar da assinatura)
  A equipe pede um código, que vai no QR Code e vale 10 minutos.
  O celular da pessoa, sem login, usa o código para ver os dados
  dela e dar o OK. banco.rpc = "chame esta função do banco".
*/
async function gerarCodigoDeConfirmacao(idPessoa) {
  const { data, error } = await banco.rpc('gerar_codigo_credenciamento', { pessoa: idPessoa });
  if (error) throw erroDoCredenciamento(error, 'Não foi possível gerar o QR Code.');
  return data;
}

// A equipe confirma no lugar dela, com o motivo. O banco anota quem foi
async function confirmarNaMao(p, motivo) {
  const agora = new Date().toISOString();
  const { data, error } = await banco.from('credenciamento')
    .update({ confirmado_em: agora, confirmado_motivo: motivo, chegou_em: p.chegou_em || agora, atualizado_por: USUARIO.id })
    .eq('id', p.id).select('id');
  if (error) throw erroDoCredenciamento(error, 'Não foi possível confirmar o recebimento.');
  if (data.length === 0) throw tratarErro({}, 'Esta pessoa não está mais na lista.');
}

async function desfazerConfirmacao(id) {
  const { error } = await banco.from('credenciamento')
    .update({ confirmado_em: null, atualizado_por: USUARIO.id }).eq('id', id);
  if (error) throw erroDoCredenciamento(error, 'Não foi possível desfazer a confirmação.');
}

async function jaConfirmou(idPessoa) {
  const { data, error } = await banco.from('credenciamento').select('confirmado_em').eq('id', idPessoa).maybeSingle();
  if (error) throw error;               // quem chamou tenta de novo em seguida
  return Boolean(data && data.confirmado_em);
}

// { nome, cpf, nascimento, itens, evento, agencia, confirmado }, ou null
async function lerCodigoDeConfirmacao(codigo) {
  const { data, error } = await banco.rpc('ver_codigo_credenciamento', { codigo_lido: codigo });
  if (error && error.code === '22P02') return null;      // não é um código
  if (error) throw error;
  return data;
}

async function confirmarCredenciamento(codigo) {
  const { data, error } = await banco.rpc('confirmar_credenciamento', { codigo_lido: codigo });
  if (error) throw error;
  return data;
}


/* ------------------------------------------------------------
   10. LISTA DE TRANSFER
   Tabelas do supabase/transfer.sql:
     transfer_tipos    → os tipos de veículo do evento, com os lugares
     transfer_veiculos → cada veículo (uma viagem, num sentido)
   Quem vai em cada um fica na coluna transfer_id da própria malha.
   ------------------------------------------------------------ */
const COLUNAS_VEICULO = 'id, sentido, tipo_id, nome, data, horario, ponto_encontro, '
  + 'motorista, telefone, placa, observacao, atualizado_em';

function erroDoTransfer(error, mensagem) {
  // 42703 = falta uma coluna
  if (faltaATabela(error) || error.code === '42703') {
    return tratarErro(error, 'A lista de transfer ainda não foi criada no banco. Rode o arquivo supabase/transfer.sql no Supabase.');
  }
  return tratarErro(error, mensagem);
}

// Tudo de uma vez: { tipos, veiculos, passageiros }
async function carregarTransfer(idServico) {
  const [tipos, veiculos] = await Promise.all([
    banco.from('transfer_tipos').select('id, nome, lugares').eq('servico_id', idServico).order('nome'),
    banco.from('transfer_veiculos').select(COLUNAS_VEICULO).eq('servico_id', idServico).order('nome'),
  ]);
  const error = tipos.error || veiculos.error;
  if (error) throw erroDoTransfer(error, 'Não foi possível carregar a lista de transfer.');
  return {
    tipos: tipos.data,
    veiculos: veiculos.data.map((v) => ({ ...v, horario: v.horario && v.horario.slice(0, 5) })),
    passageiros: await carregarMalha(idServico, `${COLUNAS_MALHA}, transfer_id`),
  };
}

// Cria (id = null) ou altera um tipo de veículo
async function salvarTipoDeVeiculo(idServico, id, dados) {
  const pedido = id
    ? banco.from('transfer_tipos').update(dados).eq('id', id)
    : banco.from('transfer_tipos').insert({ ...dados, servico_id: idServico });
  const { data, error } = await pedido.select('id');
  if (error && error.code === '23505') throw tratarErro({}, 'Este tipo de veículo já está na lista.');
  if (error) throw erroDoTransfer(error, 'Não foi possível salvar o tipo de veículo.');
  if (data.length === 0) throw tratarErro({}, 'Este tipo não existe mais. Recarregue a página.');
}

async function excluirTipoDeVeiculo(id) {
  const { error } = await banco.from('transfer_tipos').delete().eq('id', id);
  if (error) {
    throw erroDoTransfer(error, error.code === '23503'
      ? 'Há veículos deste tipo, por isso ele não pode ser excluído.'
      : 'Não foi possível excluir o tipo de veículo.');
  }
}

/*
  Cria (veiculo = null) ou altera um veículo, e devolve o id dele.
  Como na malha, só altera se ninguém mexeu desde que o carregamos.
*/
async function salvarVeiculo(idServico, veiculo, dados) {
  const pedido = veiculo
    ? banco.from('transfer_veiculos')
      .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: USUARIO.id })
      .eq('id', veiculo.id).eq('atualizado_em', veiculo.atualizado_em)
    : banco.from('transfer_veiculos').insert({ ...dados, servico_id: idServico });
  const { data, error } = await pedido.select('id');
  if (error) {
    throw erroDoTransfer(error, error.code === '23503'
      ? 'Este tipo de veículo não existe mais. Recarregue a página.'
      : 'Não foi possível salvar o veículo.');
  }
  if (data.length === 0) {
    throw tratarErro({}, 'Outra pessoa alterou ou excluiu este veículo. Recarregue a página para ver a versão atual.');
  }
  return data[0].id;
}

async function excluirVeiculo(id) {
  const { error } = await banco.from('transfer_veiculos').delete().eq('id', id);
  if (error) throw erroDoTransfer(error, 'Não foi possível excluir o veículo.');
}

/*
  Coloca as pessoas num veículo (idVeiculo = null tira do atual).
  Em partes de 100: os ids vão no endereço do pedido, que tem
  tamanho máximo. Não mexe no "atualizado_em" da pessoa: quem está
  com ela aberta na malha não perde o que digitou.
*/
async function colocarNoVeiculo(idsPassageiros, idVeiculo) {
  for (let i = 0; i < idsPassageiros.length; i += 100) {
    const { error } = await banco.from('malha_passageiros')
      .update({ transfer_id: idVeiculo }).in('id', idsPassageiros.slice(i, i + 100));
    if (error) {
      throw erroDoTransfer(error, error.code === '23503'
        ? 'Este veículo não existe mais. Recarregue a página.'
        : 'Não foi possível colocar as pessoas no veículo.');
    }
  }
}
