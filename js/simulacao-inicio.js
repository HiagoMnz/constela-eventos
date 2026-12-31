/* ============================================================
   CONSTELA EVENTOS — Botões da página simulacao.html
   ============================================================ */
const botaoComecar = document.querySelector('#simulacao-comecar');
const botaoContinuar = document.querySelector('#simulacao-continuar');

if (SIMULANDO) {
  botaoComecar.textContent = 'Recomeçar do zero';
  botaoContinuar.hidden = false;
}
botaoComecar.addEventListener('click', comecarSimulacao);
botaoContinuar.addEventListener('click', () => { window.location.href = 'painel.html'; });
