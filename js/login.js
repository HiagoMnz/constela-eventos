/* ============================================================
   CONSTELA EVENTOS — Página de login
   ------------------------------------------------------------
   1. Abas (Entrar / Criar conta / Esqueci a senha)
   2. Mensagens vindas de outras páginas (?situacao=...)
   3. Entrar
   4. Criar conta
   5. Esqueci a senha

   Quem faz o trabalho pesado é o Supabase Auth (banco.auth):
     signInWithPassword → confere e-mail e senha
     signUp             → cria a conta
     resetPasswordForEmail → manda o e-mail de nova senha
   ============================================================ */

document.querySelector('#ano-atual').textContent = new Date().getFullYear();

const parametrosLogin = new URLSearchParams(window.location.search);
const mensagem = document.querySelector('#login-mensagem');

function mostrarMensagem(texto, tipo = 'info') {
  mensagem.textContent = texto;
  mensagem.className = `login__mensagem login__mensagem--${tipo}`;
  mensagem.hidden = !texto;
}

// Sem config.js preenchido, nada funciona: avisamos
if (!CONFIGURADO) {
  mostrarMensagem('O banco ainda não foi configurado: preencha o arquivo js/config.js.', 'erro');
}


/* ------------------------------------------------------------
   1. ABAS
   ------------------------------------------------------------ */
const formularios = {
  entrar: document.querySelector('#form-entrar'),
  cadastro: document.querySelector('#form-cadastro'),
  esqueci: document.querySelector('#form-esqueci'),
};
const abas = {
  entrar: document.querySelector('#aba-entrar'),
  cadastro: document.querySelector('#aba-cadastro'),
};

function mostrarFormulario(qual) {
  // Object.entries → pares [nome, formulário]: esconde todos menos "qual"
  Object.entries(formularios).forEach(([nome, form]) => { form.hidden = nome !== qual; });
  Object.entries(abas).forEach(([nome, aba]) => aba.setAttribute('aria-selected', nome === qual));
  const primeiroCampo = formularios[qual].querySelector('input');
  if (primeiroCampo) primeiroCampo.focus();
}

abas.entrar.addEventListener('click', () => mostrarFormulario('entrar'));
abas.cadastro.addEventListener('click', () => mostrarFormulario('cadastro'));
document.querySelector('#link-esqueci').addEventListener('click', () => {
  document.querySelector('#esqueci-email').value = document.querySelector('#entrar-email').value;
  mostrarFormulario('esqueci');
});
document.querySelector('#link-voltar-entrar').addEventListener('click', () => mostrarFormulario('entrar'));


/* ------------------------------------------------------------
   2. MENSAGENS DE OUTRAS PÁGINAS
   O sessao.js manda para cá com ?situacao=pendente (etc.)
   ------------------------------------------------------------ */
const MENSAGENS_SITUACAO = {
  pendente: 'Seu cadastro está aguardando a aprovação de um administrador.',
  bloqueado: 'Seu acesso está bloqueado. Fale com um administrador.',
  erro: 'Não foi possível conferir o seu acesso. Verifique a internet e tente de novo.',
  'sem-agencia': 'Sua conta ainda não está ligada a uma agência. Peça ao administrador para cadastrar o seu e-mail na página Usuários.',
  suspensa: 'O acesso da sua agência está suspenso. Fale com o responsável por ela.',
  'sem-perfil': 'Não encontramos o seu perfil. Fale com um administrador.',
};
if (MENSAGENS_SITUACAO[parametrosLogin.get('situacao')]) {
  mostrarMensagem(MENSAGENS_SITUACAO[parametrosLogin.get('situacao')], 'aviso');
}

/*
  Depois do login, volta para a página que a pessoa queria
  abrir (?voltar=pastas.html). Só aceitamos páginas DESTE
  site (sem "//" nem ":"), para ninguém usar o link para
  mandar a pessoa a um site falso.
  O ".html" é opcional porque a Cloudflare o esconde do
  endereço: pastas.html aparece como /pastas.
*/
function paginaDeDestino() {
  const voltar = parametrosLogin.get('voltar') || '';
  const seguro = /^[a-z-]+(\.html)?(\?[^:/]*)?$/i.test(voltar);
  // "index" era o endereço antigo do painel: links salvos ainda funcionam
  const antigo = /^index(\.html)?(\?|$)/i.test(voltar);
  return seguro && !antigo ? voltar : 'painel.html';
}

// Já está logado e ativo? Vai direto para o sistema
async function conferirSessaoAberta() {
  if (!CONFIGURADO) return;
  const { data } = await banco.auth.getSession();
  if (!data.session) return;
  const situacao = await situacaoDoPerfil(data.session.user.id);
  if (situacao === 'ativo') window.location.href = paginaDeDestino();
}

async function situacaoDoPerfil(idUsuario) {
  const { data, error } = await banco.from('perfis').select('*').eq('id', idUsuario).maybeSingle();
  if (error) return 'erro';          // ex.: a internet caiu
  if (!data) return 'sem-perfil';
  if ('agencia_id' in data && !data.agencia_id) return 'sem-agencia';
  return data.status;
}

// Mensagens do Supabase (em inglês) → português
function traduzirErroLogin(erro) {
  const texto = (erro && erro.message) || '';
  if (/invalid login credentials/i.test(texto)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(texto)) return 'Confirme seu e-mail (veja a caixa de entrada) antes de entrar.';
  if (/already registered|already been registered/i.test(texto)) return 'Este e-mail já tem uma conta. Use a aba Entrar.';
  if (/password should be|weak password/i.test(texto)) return 'Senha fraca: use pelo menos 8 caracteres, misturando letras e números.';
  if (/rate limit|too many/i.test(texto)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/invalid email|unable to validate email/i.test(texto)) return 'E-mail inválido.';
  if (/failed to fetch|network/i.test(texto)) return 'Sem conexão com o servidor. Verifique a internet.';
  console.error(erro);
  return 'Não foi possível concluir. Tente de novo.';
}

// Trava/destrava o botão enquanto espera o servidor
function ocupado(form, sim, texto) {
  const botao = form.querySelector('button[type="submit"]');
  if (!botao.dataset.texto) botao.dataset.texto = botao.textContent;
  botao.disabled = sim;
  botao.textContent = sim ? texto : botao.dataset.texto;
}


/* ------------------------------------------------------------
   3. ENTRAR
   ------------------------------------------------------------ */
formularios.entrar.addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = document.querySelector('#erro-entrar');
  const email = document.querySelector('#entrar-email').value.trim();
  const senha = document.querySelector('#entrar-senha').value;
  erro.textContent = '';

  if (!CONFIGURADO) return;
  if (!email || !senha) { erro.textContent = 'Preencha e-mail e senha.'; return; }

  ocupado(formularios.entrar, true, 'Entrando...');
  const { data, error } = await banco.auth.signInWithPassword({ email, password: senha });
  if (error) {
    ocupado(formularios.entrar, false);
    erro.textContent = traduzirErroLogin(error);
    return;
  }

  // Senha certa. Mas o perfil está aprovado?
  const situacao = await situacaoDoPerfil(data.user.id);
  if (situacao !== 'ativo') {
    await banco.auth.signOut();
    ocupado(formularios.entrar, false);
    mostrarMensagem(MENSAGENS_SITUACAO[situacao] || MENSAGENS_SITUACAO['sem-perfil'], 'aviso');
    return;
  }
  window.location.href = paginaDeDestino();
});


/* ------------------------------------------------------------
   4. CRIAR CONTA
   O nome vai em "options.data": o Supabase guarda junto da
   conta, e a TRIGGER do banco (esquema.sql) copia para a
   tabela de perfis, com situação "pendente".
   ------------------------------------------------------------ */
formularios.cadastro.addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = document.querySelector('#erro-cadastro');
  const nome = document.querySelector('#cadastro-nome').value.trim();
  const email = document.querySelector('#cadastro-email').value.trim();
  const senha = document.querySelector('#cadastro-senha').value;
  const senha2 = document.querySelector('#cadastro-senha2').value;
  erro.textContent = '';

  if (!CONFIGURADO) return;
  if (!nome || !email || !senha) { erro.textContent = 'Preencha todos os campos.'; return; }
  if (senha.length < 8) { erro.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
  if (senha !== senha2) { erro.textContent = 'As senhas não são iguais.'; return; }

  ocupado(formularios.cadastro, true, 'Criando...');
  const { data, error } = await banco.auth.signUp({
    email,
    password: senha,
    options: { data: { nome } },
  });
  ocupado(formularios.cadastro, false);
  if (error) { erro.textContent = traduzirErroLogin(error); return; }

  formularios.cadastro.reset();

  /*
    Se o projeto pede confirmação de e-mail, o Supabase NÃO
    abre sessão agora (data.session vem vazio).
  */
  if (!data.session) {
    mostrarFormulario('entrar');
    mostrarMensagem('Conta criada! Confirme o seu e-mail pelo link que enviamos. Se o seu e-mail já foi cadastrado pela agência, é só entrar.', 'sucesso');
    return;
  }

  // Sessão aberta: o 1º usuário do sistema já nasce admin ativo
  const situacao = await situacaoDoPerfil(data.user.id);
  if (situacao === 'ativo') {
    window.location.href = 'painel.html';
    return;
  }
  await banco.auth.signOut();
  mostrarFormulario('entrar');
  mostrarMensagem(situacao === 'sem-agencia'
    ? `Conta criada! ${MENSAGENS_SITUACAO['sem-agencia']}`
    : 'Conta criada! Agora é só aguardar a aprovação de um administrador.', 'sucesso');
});


/* ------------------------------------------------------------
   5. ESQUECI A SENHA
   O link do e-mail abre a página nova-senha.html, onde a
   pessoa digita a senha nova.
   ------------------------------------------------------------ */
formularios.esqueci.addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = document.querySelector('#erro-esqueci');
  const email = document.querySelector('#esqueci-email').value.trim();
  erro.textContent = '';
  if (!CONFIGURADO) return;
  if (!email) { erro.textContent = 'Digite seu e-mail.'; return; }

  // Endereço da página nova-senha.html, no mesmo site
  const destino = new URL('nova-senha.html', window.location.href).href;

  ocupado(formularios.esqueci, true, 'Enviando...');
  const { error } = await banco.auth.resetPasswordForEmail(email, { redirectTo: destino });
  ocupado(formularios.esqueci, false);
  if (error) { erro.textContent = traduzirErroLogin(error); return; }

  // Por segurança, a mensagem é a mesma exista ou não a conta
  mostrarFormulario('entrar');
  mostrarMensagem('Se este e-mail tiver conta, você vai receber um link para criar uma senha nova.', 'sucesso');
});

conferirSessaoAberta();
