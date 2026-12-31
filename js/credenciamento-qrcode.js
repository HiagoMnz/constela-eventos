/* ============================================================
   CONSTELA EVENTOS — QR Code do Credenciamento
   ------------------------------------------------------------
   Quem lê é o PARTICIPANTE, com a câmera do celular dele, sem
   login. Abre a confirmar.html com os dados que já estão na lista
   e o botão OK: "Confirmo que recebi o kit de credenciamento".
   No lugar da assinatura.

   O QR Code não guarda nome nem CPF, só um código sorteado, que
   vale 10 minutos (supabase/confirmacao.sql).

   1. Criar e desenhar o QR Code
   2. A janela que espera o OK
   3. A equipe confirma na mão, com o motivo

   A biblioteca (qrcode.js) só é baixada quando alguém usa.
   ============================================================ */

const bibliotecasDoQr = {};

function carregarBiblioteca(arquivo) {
  if (!bibliotecasDoQr[arquivo]) {
    bibliotecasDoQr[arquivo] = new Promise((pronto, falhou) => {
      const script = criar('script');
      script.src = `js/vendor/${arquivo}`;
      script.onload = pronto;
      script.onerror = () => {
        delete bibliotecasDoQr[arquivo];     // deixa tentar de novo
        script.remove();
        falhou(new Error('Não foi possível carregar o QR Code. Confira a internet e tente de novo.'));
      };
      document.head.appendChild(script);
    });
  }
  return bibliotecasDoQr[arquivo];
}


/* ------------------------------------------------------------
   1. CRIAR E DESENHAR
   Devolve a grade de quadradinhos. 0 = escolhe o tamanho
   sozinho; 'M' = continua legível com 15% da imagem estragada.
   ------------------------------------------------------------ */
function criarQrCode(endereco) {
  const qr = window.qrcode(0, 'M');
  qr.addData(new URL(endereco, window.location.href).href);
  qr.make();
  return qr;
}

function desenharQrCode(tela, qr) {
  const lado = 12;                           // pixels de cada quadradinho
  const borda = 4 * lado;                    // a margem branca é obrigatória
  tela.width = qr.getModuleCount() * lado + 2 * borda;
  tela.height = tela.width;
  const pincel = tela.getContext('2d');
  pincel.fillStyle = '#FFFFFF';
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.fillStyle = '#000000';
  for (let linha = 0; linha < qr.getModuleCount(); linha++) {
    for (let coluna = 0; coluna < qr.getModuleCount(); coluna++) {
      if (qr.isDark(linha, coluna)) pincel.fillRect(borda + coluna * lado, borda + linha * lado, lado, lado);
    }
  }
}


/* ------------------------------------------------------------
   2. ESPERAR O OK DO PARTICIPANTE
   O código vai depois do "#": essa parte do endereço nunca é
   enviada ao servidor das páginas, só é lida no celular.
   Enquanto a janela está aberta, perguntamos ao banco a cada 3
   segundos se a pessoa já deu o OK.
   ------------------------------------------------------------ */
const janelaConfirmar = document.querySelector('#janela-confirmar');
const situacaoConfirmar = document.querySelector('#confirmar-situacao');
const qrConfirmar = document.querySelector('#confirmar-qr');
const dicaConfirmar = document.querySelector('#confirmar-dica');
const manualConfirmar = document.querySelector('#confirmar-manual');
const outroConfirmar = document.querySelector('#confirmar-outro');
const linkSimulacao = document.querySelector('#confirmar-simulacao');
const VALIDADE_DO_CODIGO = 10 * 60 * 1000;     // a mesma do confirmacao.sql
let confirmando = null;       // { id, ate }: a pessoa e quando o código vence

function mostrarSituacaoDaConfirmacao(texto, confirmou = false) {
  situacaoConfirmar.textContent = texto;
  situacaoConfirmar.classList.toggle('confirmar__situacao--ok', confirmou);
}

function mostrarConfirmado(texto) {
  [qrConfirmar, dicaConfirmar, linkSimulacao, outroConfirmar, manualConfirmar,
    document.querySelector('#confirmar-aviso')].forEach((parte) => { parte.hidden = true; });
  mostrarSituacaoDaConfirmacao(texto, true);
}

async function abrirConfirmacao(id) {
  const p = pessoas.find((outra) => outra.id === id);
  if (!p) return;
  const esta = { id, ate: 0 };
  confirmando = esta;
  document.querySelector('#confirmar-nome').textContent = p.nome;
  [qrConfirmar.hidden, dicaConfirmar.hidden, linkSimulacao.hidden, outroConfirmar.hidden, manualConfirmar.hidden] = [true, false, true, false, false];
  // Marcar um item depois do OK desfaz o OK: melhor avisar antes
  document.querySelector('#confirmar-aviso').hidden = itens.length === 0 || p.pegou.length > 0;
  outroConfirmar.disabled = true;
  mostrarSituacaoDaConfirmacao('Gerando o QR Code...');
  if (!janelaConfirmar.open) janelaConfirmar.showModal();
  try {
    const [codigo] = await Promise.all([gerarCodigoDeConfirmacao(id), carregarBiblioteca('qrcode.js')]);
    if (confirmando !== esta) return;          // fechou ou pediu outro
    const endereco = `confirmar.html#${codigo}`;
    desenharQrCode(qrConfirmar, criarQrCode(endereco));
    qrConfirmar.hidden = false;
    linkSimulacao.href = endereco;
    linkSimulacao.hidden = !SIMULANDO;
    esta.ate = Date.now() + VALIDADE_DO_CODIGO;
    mostrarSituacaoDaConfirmacao('Esperando o OK do participante...');
    esperarConfirmacao(esta);
  } catch (falha) {
    if (confirmando === esta) mostrarSituacaoDaConfirmacao(falha.message);
  } finally {
    if (confirmando === esta) outroConfirmar.disabled = false;
  }
}

async function esperarConfirmacao(esta) {
  await new Promise((pronto) => { setTimeout(pronto, 3000); });
  if (confirmando !== esta) return;
  // Sem internet por um instante? Só tentamos de novo
  const confirmou = await jaConfirmou(esta.id).catch(() => false);
  if (confirmando !== esta) return;
  if (confirmou) {
    mostrarConfirmado('✓ O participante confirmou o recebimento');
    return;
  }
  if (Date.now() > esta.ate) {
    qrConfirmar.hidden = true;
    mostrarSituacaoDaConfirmacao('Este QR Code venceu. Toque em "Gerar outro".');
    return;
  }
  esperarConfirmacao(esta);
}

janelaConfirmar.addEventListener('close', () => {
  confirmando = null;
  buscarNovidades();                           // mostra o OK na lista
});
outroConfirmar.addEventListener('click', () => abrirConfirmacao(confirmando.id));
document.querySelector('#confirmar-fechar').addEventListener('click', () => janelaConfirmar.close());

manualConfirmar.addEventListener('click', () => {
  const esta = confirmando;
  abrirConfirmacaoManual(esta.id, () => {
    if (confirmando !== esta) return;
    confirmando = { id: esta.id, ate: 0 };     // para de perguntar ao banco
    mostrarConfirmado('✓ Recebimento confirmado pela equipe');
  });
});


/* ------------------------------------------------------------
   3. CONFIRMAR NA MÃO
   Para quem está sem celular ou sem internet. O agente escreve
   por que não foi o participante que confirmou.
   ------------------------------------------------------------ */
const janelaManual = document.querySelector('#janela-manual');
const motivoManual = document.querySelector('#manual-motivo');
const erroManual = document.querySelector('#erro-manual');
let manual = null;            // { id, aoConfirmar }

function abrirConfirmacaoManual(id, aoConfirmar) {
  manual = { id, aoConfirmar };
  document.querySelector('#manual-nome').textContent = pessoas.find((p) => p.id === id).nome;
  motivoManual.value = '';
  erroManual.textContent = '';
  janelaManual.showModal();
  motivoManual.focus();
}

document.querySelector('#form-manual').addEventListener('submit', async (e) => {
  e.preventDefault();
  const motivo = motivoManual.value.trim().replace(/\s+/g, ' ');
  if (!motivo) {
    erroManual.textContent = 'Escreva o motivo.';
    motivoManual.focus();
    return;
  }
  const botao = document.querySelector('#salvar-manual');
  botao.disabled = true;
  try {
    avisar('salvando');
    await confirmarNaMao(pessoas.find((p) => p.id === manual.id), motivo);
    avisar('salvo');
    await atualizarTudo();
    janelaManual.close();
    manual.aoConfirmar();
  } catch (falha) {
    erroManual.textContent = falha.message;
  } finally {
    botao.disabled = false;
  }
});
document.querySelector('#cancelar-manual').addEventListener('click', () => janelaManual.close());
