/* ============================================================
   CONSTELA EVENTOS — Configurações da agência (só admin)
   ------------------------------------------------------------
   1. Mostrar os dados atuais
   2. Amostra ao vivo (sem salvar)
   3. Logo: diminuir a imagem antes de guardar
   4. Salvar
   O banco também confere: só o admin, e só a agência dele.
   ============================================================ */

const campo = (nome) => document.querySelector(`#config-${nome}`);
const formConfig = document.querySelector('#form-configuracoes');
const erroConfig = document.querySelector('#erro-configuracoes');

const TEXTOS = Object.keys(TEXTOS_PADRAO);     // titulo_inicio, slogan, frase_inicio

// O que ainda não está em um campo de texto
let logoEscolhido = null;
let coresProprias = false;        // false = cores da Constela (guardadas vazias)


/* ------------------------------------------------------------
   1. DADOS ATUAIS
   ------------------------------------------------------------ */
function preencherCampos() {
  campo('nome').value = AGENCIA.nome;
  campo('email').value = AGENCIA.email_contato;
  campo('sufixo').value = AGENCIA.sufixo_evento;
  TEXTOS.forEach((coluna) => {
    campo(coluna).value = textoDaAgencia(coluna);
    campo(`bloco-${coluna}`).hidden = !(coluna in AGENCIA);
  });
  campo('principal').value = AGENCIA.cor_principal || COR_PRINCIPAL_PADRAO;
  campo('destaque').value = AGENCIA.cor_destaque || COR_DESTAQUE_PADRAO;
  logoEscolhido = AGENCIA.logo;
  coresProprias = Boolean(AGENCIA.cor_principal || AGENCIA.cor_destaque);
  atualizarAmostra();
}

// Só os textos que o banco já tem (supabase/textos.sql)
function lerTextos() {
  const textos = {};
  TEXTOS.filter((coluna) => coluna in AGENCIA).forEach((coluna) => { textos[coluna] = campo(coluna).value.trim(); });
  // A página precisa de um título: em branco, volta o padrão
  if (textos.titulo_inicio === '') textos.titulo_inicio = TEXTOS_PADRAO.titulo_inicio;
  return textos;
}

function lerCampos() {
  return {
    nome: campo('nome').value.trim(),
    email_contato: campo('email').value.trim(),
    sufixo_evento: campo('sufixo').value.trim().toUpperCase(),
    logo: logoEscolhido,
    cor_principal: coresProprias ? campo('principal').value : null,
    cor_destaque: coresProprias ? campo('destaque').value : null,
    ...lerTextos(),
  };
}


/* ------------------------------------------------------------
   2. AMOSTRA
   As cores do site são variáveis do CSS. Aqui trocamos as
   variáveis só DENTRO da caixa da amostra.
   ------------------------------------------------------------ */
function atualizarAmostra() {
  const dados = lerCampos();
  aplicarCores(document.querySelector('#config-amostra'), dados);
  preencherMarca(document.querySelector('#config-marca'), { ...dados, nome: dados.nome || 'Nome da agência' });
  TEXTOS.forEach((coluna) => {
    campo(`exemplo-${coluna}`).textContent = textoDaAgencia(coluna, dados);
  });
  campo('tirar-logo').hidden = !logoEscolhido;
  campo('exemplo-numero').textContent = `Exemplo: 0190${dados.sufixo_evento}`;
  erroConfig.textContent = problemaDeLeitura(dados);
}

// O cabeçalho usa texto claro sobre a cor principal: ela precisa ser escura
function problemaDeLeitura({ cor_principal: principal }) {
  return principal && contraste(principal, '#F4F1EA') < 4.5
    ? 'A cor principal está clara demais para o texto do cabeçalho. Escolha um tom mais escuro.'
    : '';
}


/* ------------------------------------------------------------
   3. LOGO
   Fotos de celular têm vários MB. Desenhamos a imagem num
   <canvas> (uma "folha" invisível) no tamanho que o site usa e
   guardamos esse desenho como texto.
   ------------------------------------------------------------ */
async function reduzirLogo(arquivo) {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, 480 / imagem.width, 200 / imagem.height);
  const folha = document.createElement('canvas');
  folha.width = Math.max(1, Math.round(imagem.width * escala));
  folha.height = Math.max(1, Math.round(imagem.height * escala));
  folha.getContext('2d').drawImage(imagem, 0, 0, folha.width, folha.height);
  return folha.toDataURL('image/png');         // PNG mantém o fundo transparente
}

campo('logo').addEventListener('change', async () => {
  const arquivo = campo('logo').files[0];
  if (!arquivo) return;
  if (!['image/png', 'image/jpeg'].includes(arquivo.type)) {
    erroConfig.textContent = 'O logo precisa ser uma imagem PNG ou JPG.';
    return;
  }
  try {
    logoEscolhido = await reduzirLogo(arquivo);
    atualizarAmostra();
  } catch {
    erroConfig.textContent = 'Não foi possível abrir esta imagem. Tente outro arquivo.';
  }
});

campo('tirar-logo').addEventListener('click', () => {
  logoEscolhido = null;
  campo('logo').value = '';
  atualizarAmostra();
});

['principal', 'destaque'].forEach((nome) => campo(nome).addEventListener('input', () => {
  coresProprias = true;
  atualizarAmostra();
}));

campo('cores-padrao').addEventListener('click', () => {
  coresProprias = false;
  campo('principal').value = COR_PRINCIPAL_PADRAO;
  campo('destaque').value = COR_DESTAQUE_PADRAO;
  atualizarAmostra();
});

['nome', 'sufixo', ...TEXTOS].forEach((nome) => campo(nome).addEventListener('input', atualizarAmostra));


/* ------------------------------------------------------------
   4. SALVAR
   ------------------------------------------------------------ */
formConfig.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = lerCampos();
  if (!dados.nome) { erroConfig.textContent = 'Digite o nome da agência.'; return; }
  if (!campo('email').checkValidity()) { erroConfig.textContent = 'Digite um e-mail válido, ou deixe em branco.'; return; }
  if (!/^[A-Z]{0,3}$/.test(dados.sufixo_evento)) { erroConfig.textContent = 'Use só letras sem acento depois do número.'; return; }
  if (problemaDeLeitura(dados)) { erroConfig.textContent = problemaDeLeitura(dados); return; }

  const botao = formConfig.querySelector('[type="submit"]');
  botao.disabled = true;
  avisar('salvando');
  const { data, error } = await banco.from('agencias').update(dados)
    .eq('id', AGENCIA.id).select('*').maybeSingle();
  botao.disabled = false;
  if (error || !data) { tratarErro(error || {}, 'Não foi possível salvar as configurações.'); return; }

  aplicarAgencia(data);
  guardarCopiaDaAgencia(data);
  preencherCampos();
  avisar('salvo');
});

async function iniciar() {
  await exigirLogin({ somenteAdmin: true });
  // Banco ainda sem a separação por agências: nada para configurar
  if (!AGENCIA.id) { window.location.href = 'painel.html'; return; }
  preencherCampos();
}

iniciar();
