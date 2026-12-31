/* ============================================================
   CONSTELA EVENTOS — Peças comuns da Malha Aérea e do transfer
   ------------------------------------------------------------
   A Malha Aérea (malha.js) e a Lista de transfer (transfer.js)
   leem as mesmas pessoas. O que as duas usam fica AQUI:
     1. Funções de apoio
     2. Hotel de cada passageiro (vem das Rooming Lists)
   ============================================================ */


/* ------------------------------------------------------------
   1. FUNÇÕES DE APOIO
   ------------------------------------------------------------ */
const ICONE_EDITAR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const ICONE_EXCLUIR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';

// Para comparar nomes: sem acento, minúsculo e sem espaço sobrando
function chaveDoNome(nome) {
  return normalizarTexto(nome).replace(/\s+/g, ' ');
}

// Vazio ou escrito "a confirmar" na planilha: ainda não sabemos
function aConfirmar(texto) {
  return !texto || normalizarTexto(texto).includes('a confirmar');
}

function plural(total, um, varios) {
  return `${total} ${total === 1 ? um : varios}`;
}

// Data e horário juntos, para ordenar: '2027-02-24 10:30'
const quando = (p) => (p.data ? `${p.data} ${p.horario || '99'}` : '');

// Compara textos, com os vazios sempre no fim
function comparar(a, b, crescente = true) {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return crescente ? a.localeCompare(b, 'pt-BR') : b.localeCompare(a, 'pt-BR');
}

function criarBotaoIcone(icone, descricao, classe, aoClicar) {
  const botao = criar('button', `botao-icone ${classe}`.trim());
  botao.type = 'button';
  botao.innerHTML = icone;            // SVG do nosso código: seguro
  botao.setAttribute('aria-label', descricao);
  botao.title = descricao;
  botao.addEventListener('click', aoClicar);
  return botao;
}


/* ------------------------------------------------------------
   2. HOTEL DE CADA PASSAGEIRO
   Procuramos o nome em todas as Rooming Lists do evento. Se
   ele está em UMA, vale o hotel dela, sempre atualizado. Se não
   está em nenhuma (ou está em hotéis diferentes), vale o hotel
   digitado na malha.
   Map = lista de pares chave → valor; Set = lista sem repetição.
   ------------------------------------------------------------ */
let hoteisDaRooming = new Map();     // chave do nome → Set de hotéis
let nomesDaRooming = new Map();      // chave do nome → nome para mostrar

function lerHoteisDasRoomings(roomings) {
  hoteisDaRooming = new Map();
  nomesDaRooming = new Map();
  Object.values(roomings).filter((r) => r.hotel).forEach((rooming) => {
    rooming.quartos.flatMap((q) => q.hospedes).forEach((hospede) => {
      const chave = chaveDoNome(hospede.nome);
      if (!chave) return;
      if (!hoteisDaRooming.has(chave)) hoteisDaRooming.set(chave, new Set());
      hoteisDaRooming.get(chave).add(rooming.hotel);
      nomesDaRooming.set(chave, hospede.nome.trim().toUpperCase());
    });
  });
}

// Devolve { nome, explicacao }. nome '' = a confirmar
function hotelDoPassageiro(p) {
  const hoteis = [...(hoteisDaRooming.get(chaveDoNome(p.nome)) || [])];
  if (hoteis.length === 1) return { nome: hoteis[0], explicacao: 'Hotel da Rooming List' };
  return {
    nome: aConfirmar(p.hotel) ? '' : p.hotel,
    explicacao: hoteis.length > 1
      ? `Este nome está em mais de uma Rooming List: ${hoteis.join(', ')}`
      : 'Hotel digitado na malha (o nome não está nas Rooming Lists)',
  };
}
