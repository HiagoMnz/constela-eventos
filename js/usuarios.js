/* ============================================================
   CONSTELA EVENTOS — Usuários (página só do administrador)
   ------------------------------------------------------------
   1. Carregar os perfis do banco
   2. Montar a tabela (uma linha por usuário)
   3. Ações: trocar permissão, aprovar, bloquear, excluir
   4. Filtro por situação

   Lembre: o banco também confere tudo (RLS + triggers do
   esquema.sql). Mesmo que alguém mexa no JavaScript pelo
   navegador, um agente não consegue virar admin.
   ============================================================ */

const corpoUsuarios = document.querySelector('#lista-usuarios');
const avisoSemUsuarios = document.querySelector('#sem-usuarios');
const filtroSituacao = document.querySelector('#filtro-situacao');

let PERFIS = [];

const ROTULOS_SITUACAO = { pendente: 'Pendente', ativo: 'Ativo', bloqueado: 'Bloqueado' };

// Célula com o nome da coluna: no celular a tabela vira cartões, e
// o CSS mostra esse nome ao lado do valor (data-rotulo)
function criarCelula(rotulo, texto) {
  const celula = criar('td', '', texto);
  celula.dataset.rotulo = rotulo;
  return celula;
}

// Atalho para criar elementos (texto sempre com textContent)
function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}


/* ------------------------------------------------------------
   1. CARREGAR
   O admin enxerga TODOS os perfis (regra do banco).
   ------------------------------------------------------------ */
async function carregarPerfis() {
  const { data, error } = await banco.from('perfis').select('*').order('criado_em');
  if (error) throw tratarErro(error, 'Não foi possível carregar os usuários.');
  PERFIS = data;
}

/*
  Altera um perfil. O ".select()" no fim pede de volta a linha
  alterada: se o banco recusar em silêncio (regra RLS), vem
  vazio — e aí avisamos em vez de fingir que deu certo.
*/
async function alterarPerfil(perfil, campos) {
  avisar('salvando');
  const { data, error } = await banco.from('perfis').update(campos).eq('id', perfil.id).select().single();
  if (error || !data) throw tratarErro(error || {}, 'Não foi possível alterar o usuário.');
  Object.assign(perfil, data);
  avisar('salvo');
}


/* ------------------------------------------------------------
   2. TABELA
   ------------------------------------------------------------ */
function mostrarPerfis() {
  const situacao = filtroSituacao.querySelector('input:checked').value;
  const lista = situacao ? PERFIS.filter((p) => p.status === situacao) : PERFIS;

  corpoUsuarios.innerHTML = '';
  lista.forEach((perfil) => corpoUsuarios.appendChild(criarLinhaUsuario(perfil)));
  avisoSemUsuarios.hidden = lista.length > 0;

  // Número de pendentes no filtro (chama a atenção do admin)
  const pendentes = PERFIS.filter((p) => p.status === 'pendente').length;
  document.querySelector('#contagem-pendentes').textContent = pendentes ? `(${pendentes})` : '';
}

function criarLinhaUsuario(perfil) {
  const linha = criar('tr');
  const souEu = perfil.id === USUARIO.id;

  // Nome (+ etiqueta "você")
  const celulaNome = criar('td', 'tabela-usuarios__nome', perfil.nome || '—');
  if (souEu) celulaNome.appendChild(criar('span', 'etiqueta etiqueta--suave', 'você'));
  linha.appendChild(celulaNome);

  linha.appendChild(criar('td', 'tabela-usuarios__email', perfil.email));

  // Permissão: <select> (desligado na própria linha: o banco
  // também não deixa o admin mudar o próprio papel)
  const celulaPapel = criarCelula('Permissão');
  const seletor = criar('select', 'filtros__campo tabela-usuarios__papel');
  seletor.setAttribute('aria-label', `Permissão de ${perfil.nome || perfil.email}`);
  [['agente', 'Agente'], ['admin', 'Administrador']].forEach(([valor, rotulo]) => {
    const opcao = criar('option', '', rotulo);
    opcao.value = valor;
    seletor.appendChild(opcao);
  });
  seletor.value = perfil.papel;
  seletor.disabled = souEu;
  seletor.addEventListener('change', async () => {
    const anterior = perfil.papel;
    try {
      await alterarPerfil(perfil, { papel: seletor.value });
    } catch {
      seletor.value = anterior;      // volta como estava
    }
  });
  celulaPapel.appendChild(seletor);
  linha.appendChild(celulaPapel);

  // Situação: etiqueta colorida
  const celulaSituacao = criarCelula('Situação');
  celulaSituacao.appendChild(criar('span', `situacao situacao--${perfil.status}`, ROTULOS_SITUACAO[perfil.status]));
  linha.appendChild(celulaSituacao);

  // Data do cadastro (dd/mm/aaaa)
  linha.appendChild(criarCelula('Cadastro', new Date(perfil.criado_em).toLocaleDateString('pt-BR')));

  // Ações
  const celulaAcoes = criar('td', 'tabela-usuarios__acoes');
  if (!souEu) {
    if (perfil.status === 'pendente') {
      celulaAcoes.appendChild(criarBotaoAcao('Aprovar', 'botao', () => mudarSituacao(perfil, 'ativo')));
    }
    if (perfil.status === 'ativo') {
      celulaAcoes.appendChild(criarBotaoAcao('Bloquear', 'botao botao--secundario', () => mudarSituacao(perfil, 'bloqueado')));
    }
    if (perfil.status === 'bloqueado') {
      celulaAcoes.appendChild(criarBotaoAcao('Reativar', 'botao botao--secundario', () => mudarSituacao(perfil, 'ativo')));
    }
    const excluir = criarBotaoAcao('Excluir', 'botao-texto tabela-usuarios__excluir', () => excluirUsuario(perfil));
    celulaAcoes.appendChild(excluir);
  }
  linha.appendChild(celulaAcoes);

  return linha;
}

function criarBotaoAcao(texto, classe, aoClicar) {
  const botao = criar('button', `${classe} botao--pequeno`, texto);
  botao.type = 'button';
  botao.addEventListener('click', aoClicar);
  return botao;
}


/* ------------------------------------------------------------
   3. AÇÕES
   ------------------------------------------------------------ */
async function mudarSituacao(perfil, status) {
  if (status === 'bloqueado' && !confirm(`Bloquear o acesso de ${perfil.nome || perfil.email}?`)) return;
  try {
    await alterarPerfil(perfil, { status });
    mostrarPerfis();
  } catch {
    // aviso de erro já na tela
  }
}

/*
  Excluir apaga a CONTA (e-mail e senha) e o perfil. Os
  eventos que a pessoa criou continuam no sistema.
  banco.rpc(...) chama a função "excluir_usuario" que criamos
  no banco (esquema.sql, parte 6) — só ela pode apagar contas.
*/
async function excluirUsuario(perfil) {
  const nome = perfil.nome || perfil.email;
  if (!confirm(`Excluir a conta de ${nome}?\n\nA pessoa perde o acesso e precisará se cadastrar de novo. Os eventos e rooming lists continuam no sistema.`)) return;

  avisar('salvando');
  const { error } = await banco.rpc('excluir_usuario', { alvo: perfil.id });
  if (error) {
    tratarErro(error, 'Não foi possível excluir o usuário.');
    return;
  }
  PERFIS = PERFIS.filter((p) => p.id !== perfil.id);
  mostrarPerfis();
  avisar('salvo', 'Usuário excluído ✓');
}


/* ------------------------------------------------------------
   4. FILTRO + INÍCIO
   ------------------------------------------------------------ */
filtroSituacao.addEventListener('change', mostrarPerfis);

async function iniciar() {
  await exigirLogin({ somenteAdmin: true });
  await carregarPerfis();

  // Se há pendentes, já abre mostrando eles
  if (PERFIS.some((p) => p.status === 'pendente')) {
    filtroSituacao.querySelector('input[value="pendente"]').checked = true;
  }
  mostrarPerfis();
}

iniciar();
