/* ============================================================
   CONSTELA EVENTOS — Sessão (login) e avisos
   ------------------------------------------------------------
   Carregado em TODAS as páginas, logo depois da biblioteca do
   Supabase e do config.js. Cuida de:
     1. Conectar no banco (cria o "banco")
     2. Proteger as páginas: sem login → vai para o login
     3. Mostrar o usuário no cabeçalho + botão Sair
     4. Avisos de "Salvando..." / "Salvo" / erro

   SESSÃO = o "crachá" de quem fez login. O Supabase guarda
   esse crachá no navegador; ao abrir uma página, perguntamos
   "tem crachá válido?" (getSession).
   ============================================================ */


/* ------------------------------------------------------------
   1. CONEXÃO COM O BANCO
   window.supabase vem da biblioteca (js/vendor/supabase.js).
   createClient cria o objeto que conversa com o SEU projeto.
   Em todo o site, usamos "banco.from('eventos')..." etc.
   ------------------------------------------------------------ */
// Na simulação (js/simulacao.js), a conexão de verdade nem é criada
const CONFIGURADO = SIMULANDO || !SUPABASE_URL.includes('SEU-PROJETO') && !SUPABASE_CHAVE_PUBLICA.includes('COLE-AQUI');
const banco = SIMULANDO ? criarBancoSimulado()
  : CONFIGURADO ? supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA) : null;

// O perfil de quem está logado: { id, nome, email, papel, status }
let USUARIO = null;


/* ------------------------------------------------------------
   2. PROTEGER A PÁGINA
   Toda página (menos o login) chama, antes de tudo:
       await exigirLogin();
   "await" = espera a resposta do banco antes de seguir.
   Só por isso a função é "async" (assíncrona).

   O conteúdo da página fica ESCONDIDO (classe no <body>) até
   a verificação terminar, para não "piscar" dados na tela de
   quem não tem acesso. Lembrete: a proteção DE VERDADE está
   no banco (RLS); esconder aqui é só para a tela ficar certa.
   ------------------------------------------------------------ */
async function exigirLogin({ somenteAdmin = false, somenteDono = false } = {}) {
  if (!CONFIGURADO) {
    window.location.href = 'login.html';
    return new Promise(() => {});        // "trava" aqui: a página vai mudar
  }

  // Tem sessão (crachá)?
  const { data } = await banco.auth.getSession();
  if (!data.session) {
    // Guarda a página atual para voltar a ela depois do login
    const voltar = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
    window.location.href = `login.html?voltar=${voltar}`;
    return new Promise(() => {});
  }

  // Busca o perfil (papel e situação)
  const resposta = await banco.from('perfis').select('*').eq('id', data.session.user.id).maybeSingle();
  const perfil = resposta.data;

  // Falha de internet NÃO é "sem perfil": avisa, sem desconectar
  if (resposta.error) {
    tratarErro(resposta.error, 'Não foi possível conferir o seu acesso. Recarregue a página.');
    return new Promise(() => {});
  }

  // Perfil pendente/bloqueado (ou sumiu): sai e explica no login
  if (!perfil || perfil.status !== 'ativo') {
    await banco.auth.signOut();
    const semAgencia = perfil && 'agencia_id' in perfil && !perfil.agencia_id;
    const situacao = semAgencia ? 'sem-agencia' : (perfil ? perfil.status : 'sem-perfil');
    window.location.href = `login.html?situacao=${situacao}`;
    return new Promise(() => {});
  }

  // Carrega a marca da agência (js/agencia.js). Suspensa → sai
  let agenciaAtiva;
  try {
    agenciaAtiva = await carregarAgencia(perfil);
  } catch {
    return new Promise(() => {});        // o aviso de erro já está na tela
  }
  if (!agenciaAtiva) {
    guardarCopiaDaAgencia(null);
    await banco.auth.signOut();
    window.location.href = 'login.html?situacao=suspensa';
    return new Promise(() => {});
  }

  // Página só de admin (ex.: Usuários) ou só do dono (Agências)
  if ((somenteAdmin && perfil.papel !== 'admin') || (somenteDono && !perfil.dono)) {
    window.location.href = 'painel.html';
    return new Promise(() => {});
  }

  USUARIO = perfil;
  mostrarUsuarioNoCabecalho();
  document.body.classList.add('liberada');   // mostra o conteúdo
  document.dispatchEvent(new Event('sessao-pronta'));   // avisa quem espera (migracao.js)
  return perfil;
}

async function sair() {
  guardarCopiaDaAgencia(null);
  await banco.auth.signOut();
  window.location.href = 'login.html';
}


/* ------------------------------------------------------------
   3. USUÁRIO NO CABEÇALHO
   Troca o nome fixo pelo nome de quem entrou, cria o botão
   "Sair" e os itens do menu que dependem da permissão.
   ------------------------------------------------------------ */
function mostrarUsuarioNoCabecalho() {
  const nome = document.querySelector('.cabecalho__usuario');
  if (nome) {
    nome.textContent = USUARIO.nome || USUARIO.email;
    nome.title = `${USUARIO.email} · ${USUARIO.papel === 'admin' ? 'Administrador' : 'Agente'}`;
  }

  const direita = document.querySelector('.cabecalho__direita');
  if (direita && !document.querySelector('#botao-sair')) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.id = 'botao-sair';
    botao.className = 'cabecalho__sair';
    botao.textContent = 'Sair';
    botao.addEventListener('click', sair);
    direita.appendChild(botao);
  }

  // Itens do menu que dependem da permissão
  if (USUARIO.papel === 'admin') adicionarAoMenu('usuarios', 'Usuários');
  if (USUARIO.papel === 'admin' && USUARIO.agencia_id) adicionarAoMenu('configuracoes', 'Configurações');
  if (USUARIO.dono) adicionarAoMenu('agencias', 'Agências');
}

function adicionarAoMenu(pagina, rotulo) {
  const menu = document.querySelector('.menu__lista');
  if (!menu || menu.querySelector(`[href="${pagina}.html"]`)) return;
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = `${pagina}.html`;
  link.className = 'menu__link';
  link.textContent = rotulo;
  // Com ou sem ".html" (a Cloudflare esconde o final do endereço)
  if (new RegExp(`/${pagina}(\\.html)?$`).test(window.location.pathname)) link.setAttribute('aria-current', 'page');
  item.appendChild(link);
  menu.appendChild(item);
}


/* ------------------------------------------------------------
   4. AVISOS (canto da tela)
   Salvar no banco leva um instante (vai pela internet). Para
   o agente saber o que está acontecendo:
     avisar('salvando')                → "Salvando..."
     avisar('salvo')                   → "Salvo ✓" (some sozinho)
     avisar('erro', 'Mensagem...')     → fica até fechar
   ------------------------------------------------------------ */
let temporizadorAviso = null;

function avisar(tipo, mensagem) {
  let aviso = document.querySelector('#aviso-sistema');
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = 'aviso-sistema';
    aviso.className = 'aviso-sistema';
    // role="status": o leitor de tela anuncia a mensagem
    aviso.setAttribute('role', 'status');
    aviso.addEventListener('click', () => { aviso.hidden = true; });
    document.body.appendChild(aviso);
  }

  const textos = { salvando: 'Salvando...', salvo: 'Salvo ✓', erro: 'Algo deu errado.' };
  aviso.textContent = mensagem || textos[tipo];
  aviso.className = `aviso-sistema aviso-sistema--${tipo}`;
  aviso.hidden = false;

  clearTimeout(temporizadorAviso);           // cancela o "sumir" anterior
  if (tipo === 'salvo') {
    temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, 1800);
  }
}

/*
  Traduz os erros do banco para mensagens que o agente
  entende, mostra o aviso e devolve um Error (para quem
  chamou poder parar o que estava fazendo).
*/
function tratarErro(erro, mensagemPadrao) {
  console.error(erro);                        // detalhes técnicos no Console (F12)
  let mensagem = mensagemPadrao;
  if (erro && erro.code === '23505') mensagem = 'Já existe um registro com esse número.';
  if (erro && (erro.code === '42501' || /row-level security/i.test(erro.message || ''))) {
    mensagem = 'Você não tem permissão para fazer isso.';
  }
  if (erro && /Failed to fetch|NetworkError/i.test(erro.message || '')) {
    mensagem = 'Sem conexão com o banco. Verifique a internet e tente de novo.';
  }
  avisar('erro', `${mensagem} (clique para fechar)`);
  return new Error(mensagem);
}
