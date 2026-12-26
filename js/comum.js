/* ============================================================
   CONSTELA EVENTOS — JavaScript comum a TODAS as páginas
   ------------------------------------------------------------
   HTML = estrutura | CSS = aparência | JS = comportamento.
   Este arquivo é carregado em todas as páginas e cuida de:
     1. Abrir/fechar o menu hambúrguer
     2. Colocar o ano atual no rodapé

   Por que separar? Se o código do menu ficasse repetido em
   cada página, uma correção teria que ser feita em vários
   lugares. Num arquivo só, corrigimos uma vez e vale pra todas.
   ============================================================ */


/* ------------------------------------------------------------
   1. MENU HAMBÚRGUER
   ------------------------------------------------------------ */

// querySelector busca no HTML o 1º elemento com aquele seletor CSS
const botaoMenu = document.querySelector('.menu-botao');
const menu = document.querySelector('#menu-navegacao');

// "addEventListener" = "fique escutando". Quando houver um
// clique no botão, a função entre { } é executada.
botaoMenu.addEventListener('click', () => {
  // toggle: se a classe existe, remove; se não existe, adiciona.
  // Retorna true se ficou aberto.
  const estaAberto = menu.classList.toggle('menu--aberto');

  // Atualiza a acessibilidade (e o CSS que transforma em "X")
  botaoMenu.setAttribute('aria-expanded', estaAberto);
  botaoMenu.setAttribute('aria-label', estaAberto ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
});

// Fecha o menu ao clicar fora dele
document.addEventListener('click', (evento) => {
  const clicouDentro = menu.contains(evento.target) || botaoMenu.contains(evento.target);
  if (!clicouDentro) {
    menu.classList.remove('menu--aberto');
    botaoMenu.setAttribute('aria-expanded', 'false');
  }
});

// Fecha o menu ao apertar a tecla Esc
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') {
    menu.classList.remove('menu--aberto');
    botaoMenu.setAttribute('aria-expanded', 'false');
  }
});


/* ------------------------------------------------------------
   2. ANO NO RODAPÉ
   new Date().getFullYear() devolve o ano atual (ex.: 2026),
   então o rodapé nunca fica desatualizado.
   ------------------------------------------------------------ */
document.querySelector('#ano-atual').textContent = new Date().getFullYear();
