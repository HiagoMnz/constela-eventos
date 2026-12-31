/* ============================================================
   CONSTELA EVENTOS — Aba "Geral" da Malha Aérea
   ------------------------------------------------------------
   Nas abas Chegadas e Saídas, cada linha é UM voo. Na Geral, cada
   linha é UMA PESSOA, com a chegada e a saída lado a lado:

     Nome | Hotel | trecho, voo e horário da chegada
                  | trecho, voo e horário da saída | Transfer

   Nada novo é gravado: juntamos na tela o que já está nas outras
   duas abas. Quem só tem chegada (ou só saída) também aparece,
   com "—" no lado que falta.

   Este arquivo só tem funções e listas, usadas pelo malha.js
   (carregado logo depois), pela prévia, pelo PDF e pelo Excel.
   ============================================================ */

// Uma pessoa da aba Geral guarda os dois voos em "in" e "out"
function voosDe(p) {
  return p.geral ? [p.in, p.out].filter(Boolean) : [p];
}

/*
  Junta chegada e saída pelo nome. Dois passageiros com o mesmo
  nome continuam sendo duas pessoas: a 1ª chegada fica com a 1ª
  saída, a 2ª com a 2ª, por ordem de data.
*/
function juntarChegadaESaida(lista) {
  const nomes = new Map();             // nome → { in: [...], out: [...] }
  [...lista].sort((a, b) => comparar(quando(a), quando(b))).forEach((p) => {
    const chave = chaveDoNome(p.nome);
    if (!nomes.has(chave)) nomes.set(chave, { in: [], out: [] });
    nomes.get(chave)[p.sentido].push(p);
  });

  return [...nomes.values()].flatMap((voos) => {
    const pessoas = Math.max(voos.in.length, voos.out.length);
    return Array.from({ length: pessoas }, (_, i) => criarPessoa(voos.in[i], voos.out[i]));
  });
}

function criarPessoa(chegada, saida) {
  // Igual nos dois voos: mostra uma vez. Diferente: mostra os dois
  const unir = (campo) => {
    const textos = new Map();
    [chegada, saida].forEach((p) => {
      const texto = p ? p[campo] : '';
      if (texto && !textos.has(normalizarTexto(texto))) textos.set(normalizarTexto(texto), texto);
    });
    return [...textos.values()];
  };
  const primeiro = chegada || saida;
  return {
    geral: true,
    in: chegada || null,
    out: saida || null,
    nome: primeiro.nome,
    grupo: unir('grupo').join(' / '),
    tipo: unir('tipo').join(' / '),
    // "A confirmar" num voo não atrapalha o hotel escrito no outro
    hotel: unir('hotel').filter((hotel) => !aConfirmar(hotel)).join(' / '),
    observacao: unir('observacao').join(' / '),
    data: primeiro.data,
    horario: primeiro.horario,
  };
}


/* ------------------------------------------------------------
   AS COLUNAS
   voo = de qual voo a coluna fala ('in' ou 'out')
   ------------------------------------------------------------ */

// 'BSB - GIG' na chegada, 'GIG - BSB' na saída
function trechoDe(voo) {
  const pontas = [voo.cidade, voo.aeroporto];
  if (voo.sentido === 'out') pontas.reverse();
  return pontas.filter(Boolean).join(' - ');
}

const nomeDoVoo = (voo) => (aConfirmar(voo.voo) ? '' : `${voo.companhia} ${voo.voo}`.trim());
const colunaDoVoo = (voo, chave, titulo, valor) => ({
  voo, chave, titulo: () => titulo, valor: (p) => (p[voo] ? valor(p[voo]) : ''),
});

const COLUNAS_GERAL = [
  { chave: 'nome',  titulo: () => 'Nome',  valor: (p) => p.nome },
  { chave: 'grupo', titulo: () => 'Grupo', valor: (p) => p.grupo },
  { chave: 'tipo',  titulo: () => 'Tipo',  valor: (p) => p.tipo },
  { chave: 'hotel', titulo: () => 'Hotel', valor: (p) => hotelDoPassageiro(p).nome },
  colunaDoVoo('in',  'trechoIn',  'Trecho de chegada', trechoDe),
  colunaDoVoo('in',  'vooIn',     'Voo de chegada',    nomeDoVoo),
  colunaDoVoo('in',  'quandoIn',  'Chegada',           (voo) => quando(voo)),
  colunaDoVoo('out', 'trechoOut', 'Trecho de saída',   trechoDe),
  colunaDoVoo('out', 'vooOut',    'Voo de saída',      nomeDoVoo),
  colunaDoVoo('out', 'quandoOut', 'Saída',             (voo) => quando(voo)),
  colunaDoVoo('out', 'transfer',  'Transfer',          (voo) => voo.transfer || ''),
  { chave: 'observacao', titulo: () => 'Observação', valor: (p) => p.observacao },
];

// O texto de uma coluna de voo. alerta = informação que ainda falta
function textoDoVooGeral(p, chave) {
  const coluna = COLUNAS_GERAL.find((c) => c.chave === chave);
  const voo = p[coluna.voo];
  if (!voo) return { texto: '—', alerta: false };      // não tem este voo na malha
  if (chave.startsWith('voo')) {
    const nome = nomeDoVoo(voo);
    return { texto: nome || `${voo.companhia} a confirmar`.trim(), alerta: !nome };
  }
  if (chave.startsWith('quando')) return textoDaCelula(voo, 'quando');
  return { texto: coluna.valor(p) || '—', alerta: false };
}
