/* ============================================================
   CONSTELA EVENTOS — Confirmação do credenciamento (confirmar.html)
   ------------------------------------------------------------
   A tela que abre no celular da pessoa: ela confere os dados e
   dá o OK, no lugar de assinar a lista. Quem protege é o banco
   (supabase/confirmacao.sql): o código vale 10 minutos, só para
   esta pessoa, e depois do OK não mostra mais os dados.
   ============================================================ */

const codigoLido = window.location.hash.slice(1);
const mensagemConfirmacao = document.querySelector('#confirmacao-mensagem');
const areaConfirmacao = document.querySelector('#confirmacao-area');
const botaoOk = document.querySelector('#confirmacao-ok');

const VENCIDO = 'Este QR Code não vale mais. Peça outro para a equipe.';
const SEM_INTERNET = 'Não foi possível conectar. Confira a internet e tente de novo.';
const CONFIRMADO = '✓ Recebimento confirmado. Obrigado! Você já pode fechar esta página.';

function mostrarMensagem(texto, tipo) {
  mensagemConfirmacao.textContent = texto;
  mensagemConfirmacao.className = `login__mensagem login__mensagem--${tipo}`;
  mensagemConfirmacao.hidden = !texto;
}

// Terminou (deu certo ou não vale mais): tira os dados da tela
function terminar(texto, tipo) {
  areaConfirmacao.hidden = true;
  document.querySelector('#confirmacao-dados').replaceChildren();
  mostrarMensagem(texto, tipo);
}

async function mostrarConfirmacao() {
  if (!codigoLido) {
    terminar(VENCIDO, 'aviso');
    return;
  }
  let lido;
  try {
    lido = await lerCodigoDeConfirmacao(codigoLido);
  } catch (falha) {
    console.error(falha);
    terminar(`${SEM_INTERNET} Para tentar, recarregue a página.`, 'erro');
    return;
  }
  if (!lido) {
    terminar(VENCIDO, 'aviso');
    return;
  }
  aplicarAgencia({ ...AGENCIA_PADRAO, ...lido.agencia });
  document.querySelector('#confirmacao-marca').hidden = false;
  document.querySelector('#confirmacao-titulo').textContent = lido.evento;
  if (lido.confirmado) {
    terminar(CONFIRMADO, 'sucesso');
    return;
  }
  const dados = [
    ['Nome', lido.nome],
    ['CPF', lido.cpf || 'Não informado'],
    ['Data de nascimento', lido.nascimento ? formatarData(lido.nascimento) : 'Não informada'],
  ];
  if (lido.itens.length > 0) dados.push(['Itens recebidos', lido.itens.join(', ')]);
  document.querySelector('#confirmacao-dados').replaceChildren(...dados.map(([titulo, texto]) => {
    const linha = criar('div');
    linha.append(criar('dt', '', titulo), criar('dd', '', texto));
    return linha;
  }));
  mostrarMensagem('', 'info');
  areaConfirmacao.hidden = false;
}

botaoOk.addEventListener('click', async () => {
  botaoOk.disabled = true;
  try {
    if (await confirmarCredenciamento(codigoLido)) terminar(CONFIRMADO, 'sucesso');
    else terminar(VENCIDO, 'aviso');
  } catch (falha) {
    console.error(falha);
    mostrarMensagem(SEM_INTERNET, 'erro');
  } finally {
    botaoOk.disabled = false;
  }
});

// Leu outro QR Code com a página já aberta: só o "#" muda
window.addEventListener('hashchange', () => window.location.reload());
mostrarConfirmacao();
