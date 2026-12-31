/* ============================================================
   CONSTELA EVENTOS — Movimento da página de apresentação
   ------------------------------------------------------------
   1. Fazer cada parte surgir quando aparece na tela
   2. Contar o valor da diferença
   3. Trocar a lista de voos (Chegadas | Saídas)
   As animações em si estão no css/apresentacao.css.
   ============================================================ */

// A pessoa pediu menos movimento nas configurações do aparelho?
const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;


/* ------------------------------------------------------------
   1. SURGIR
   IntersectionObserver = um "vigia" que avisa quando um
   elemento entra na tela. É mais leve do que ficar conferindo
   a posição a cada rolagem.
   ------------------------------------------------------------ */
const partes = document.querySelectorAll('.tela, .quartos, .voos, .contas, .planilha ol, .equipe, .caminho__cena, .bloco__texto');

if (!menosMovimento && 'IntersectionObserver' in window) {
  const vigia = new IntersectionObserver((avisos) => {
    avisos.forEach((aviso) => {
      if (!aviso.isIntersecting) return;
      const parte = aviso.target;
      vigia.unobserve(parte);              // anima uma vez só
      parte.classList.remove('espera');
      if (parte.matches('.contas')) contarDiferenca();
    });
  }, { threshold: 0.15 });

  partes.forEach((parte) => {
    // O que já está na tela fica como está; só o resto espera
    if (parte.getBoundingClientRect().top < window.innerHeight) return;
    parte.classList.add('espera');
    if (!parte.matches('.caminho__cena')) parte.classList.add('surge');
    vigia.observe(parte);
  });
}


/* ------------------------------------------------------------
   2. CONTAR A DIFERENÇA
   Vai de 0 até o valor em 1 segundo.
   requestAnimationFrame chama a função a cada quadro da tela.
   ------------------------------------------------------------ */
function contarDiferenca() {
  const alvo = document.querySelector('[data-conta]');
  const total = Number(alvo.dataset.conta);
  const inicio = performance.now();

  function quadro(agora) {
    const parte = Math.min((agora - inicio) / 1000, 1);
    const suave = 1 - (1 - parte) ** 3;    // rápido no começo, devagar no fim
    alvo.textContent = `+ R$ ${Math.round(total * suave).toLocaleString('pt-BR')}`;
    if (parte < 1) requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
}


/* ------------------------------------------------------------
   3. CHEGADAS | SAÍDAS
   ------------------------------------------------------------ */
const troca = document.querySelector('.malha__troca');
troca.hidden = false;

troca.addEventListener('click', (e) => {
  const escolhido = e.target.closest('button');
  if (!escolhido) return;
  troca.querySelectorAll('button').forEach((botao) => {
    const ativo = botao === escolhido;
    const lista = document.getElementById(botao.dataset.lista);
    botao.setAttribute('aria-pressed', ativo);
    lista.hidden = !ativo;
    if (ativo) document.querySelector('.voos caption').textContent = lista.dataset.titulo;
  });
});
