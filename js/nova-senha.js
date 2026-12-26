/* ============================================================
   CONSTELA EVENTOS — Criar senha nova (link do e-mail)
   ============================================================ */
document.querySelector('#ano-atual').textContent = new Date().getFullYear();

const formNovaSenha = document.querySelector('#form-nova-senha');
const erroNovaSenha = document.querySelector('#erro-nova-senha');
const mensagemNovaSenha = document.querySelector('#login-mensagem');

formNovaSenha.addEventListener('submit', async (e) => {
  e.preventDefault();
  const senha = document.querySelector('#nova-senha').value;
  const senha2 = document.querySelector('#nova-senha2').value;
  erroNovaSenha.textContent = '';

  if (senha.length < 8) { erroNovaSenha.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
  if (senha !== senha2) { erroNovaSenha.textContent = 'As senhas não são iguais.'; return; }

  // Sem a sessão temporária do link, não dá para trocar
  const { data } = await banco.auth.getSession();
  if (!data.session) {
    erroNovaSenha.textContent = 'Link inválido ou vencido. Peça um novo em "Esqueci minha senha".';
    return;
  }

  const { error } = await banco.auth.updateUser({ password: senha });
  if (error) {
    erroNovaSenha.textContent = 'Não foi possível salvar a senha. Tente um link novo.';
    console.error(error);
    return;
  }

  // Sai da sessão temporária: a pessoa entra de novo com a senha nova
  await banco.auth.signOut();
  formNovaSenha.hidden = true;
  mensagemNovaSenha.textContent = 'Senha alterada! Agora é só entrar com a senha nova.';
  mensagemNovaSenha.className = 'login__mensagem login__mensagem--sucesso';
  mensagemNovaSenha.hidden = false;
  setTimeout(() => { window.location.href = 'login.html'; }, 2500);
});
