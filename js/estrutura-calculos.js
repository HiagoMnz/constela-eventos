/* ============================================================
   CONSTELA EVENTOS — Contas da Estrutura do evento
   ------------------------------------------------------------
   Só contas: não mexe na tela nem no banco. A tela e o PDF usam
   ESTAS funções, então os valores nunca ficam diferentes.

   As regras vieram das planilhas da equipe:
     total da linha   = quantidade × diárias × valor
     total parcial    = soma das linhas do bloco
     taxa de serviço  = % sobre o total parcial
     ISS              = % sobre o total parcial (e, se o hotel
                        pedir, sobre uma parte da taxa de serviço)
     total do bloco   = parcial + taxa de serviço + ISS
     comissão         = % do parcial que o fornecedor paga à
                        agência. É informativa: NÃO entra no total.

   "lado" é sempre 'cliente' ou 'fornecedor'.
   ============================================================ */

// O ciclo de vida, na ordem. "avancar" = texto do botão que leva à próxima
const FASES = [
  { chave: 'proposta',   rotulo: 'Proposta',   titulo: 'PROPOSTA LOGÍSTICA', avancar: 'Contrato assinado: virar Estrutura' },
  { chave: 'estrutura',  rotulo: 'Estrutura',  titulo: 'ESTRUTURA DO EVENTO', avancar: 'Evento realizado: iniciar Fechamento' },
  { chave: 'fechamento', rotulo: 'Fechamento', titulo: 'FECHAMENTO', avancar: null },
];

function buscarFase(chave) {
  return FASES.find((f) => f.chave === chave) || FASES[0];
}

// Na hospedagem as diárias vêm das datas; nos outros, são digitadas
function diariasDoItem(bloco, item) {
  return bloco.tipo === 'hospedagem'
    ? contarDiarias(item.checkin, item.checkout)
    : item.diarias;
}

/*
  A&B, Equipamentos e Outros não têm a coluna Diárias (a data já
  diz o dia), e toda linha nova vale 1. Mas uma linha ANTIGA pode ter outro
  número, que entra na conta: aí a coluna continua aparecendo,
  para o total nunca mudar escondido.
*/
const TIPOS_POR_SALA = ['equipamentos', 'outros'];     // tabela com data e sala
const TIPOS_SEM_DIARIAS = ['ab', ...TIPOS_POR_SALA];

function usaDiarias(itens) {
  return itens.some((item) => item.diarias !== 1);
}

/*
  Total de uma linha, ou null se ainda falta alguma informação.
  Valor 0 é aceito (cortesia); valor VAZIO é "ainda não sei".
*/
function totalDoItem(bloco, item, lado) {
  const valor = item.valor[lado];
  const diarias = diariasDoItem(bloco, item);
  if (valor === null || item.qtde === null || !diarias) return null;
  return item.qtde * diarias * valor;
}

function calcularBloco(bloco, lado) {
  let parcial = 0;
  let incompletas = 0;
  bloco.itens.forEach((item) => {
    const total = totalDoItem(bloco, item, lado);
    if (total === null) incompletas++;
    else parcial += total;
  });

  const taxas = bloco.taxas[lado];
  const servico = parcial * taxas.servico / 100;
  const baseDoIss = parcial + servico * bloco.issSobreServico / 100;
  const iss = baseDoIss * taxas.iss / 100;
  return {
    parcial,
    servico,
    iss,
    total: parcial + servico + iss,
    comissao: lado === 'fornecedor' ? parcial * taxas.comissao / 100 : 0,
    incompletas,
  };
}

// Bloco sem fornecedor escrito = é do hotel do evento
function fornecedorDoBloco(dados, bloco) {
  return bloco.fornecedor.trim() || dados.hotel.trim() || 'Sem fornecedor';
}

/*
  ORDEM DOS BLOCOS: Salas vem antes de A&B. Nas estruturas salvas
  antes era o contrário, então trocamos os dois de lugar sempre
  que um A&B estiver logo antes de Salas. Com vários blocos de
  Salas (um por hotel), só troca os do mesmo fornecedor, para não
  misturar os hotéis.
*/
function salasAntesDeAB(dados, blocos) {
  const umaSoSala = blocos.filter((b) => b.tipo === 'salas').length === 1;
  const ordenados = [];
  blocos.forEach((bloco) => {
    let posicao = ordenados.length;
    // Sobe o bloco Salas enquanto o de cima for um A&B
    while (bloco.tipo === 'salas' && posicao > 0 && ordenados[posicao - 1].tipo === 'ab'
      && (umaSoSala || fornecedorDoBloco(dados, ordenados[posicao - 1]) === fornecedorDoBloco(dados, bloco))) {
      posicao -= 1;
    }
    ordenados.splice(posicao, 0, bloco);
  });
  return ordenados;
}

// Os fornecedores da estrutura, sem repetir (Set = conjunto sem repetidos)
function listarFornecedores(dados) {
  const comItens = dados.blocos.filter((b) => b.itens.length > 0);
  return [...new Set(comItens.map((b) => fornecedorDoBloco(dados, b)))];
}

/*
  Soma os blocos. "fornecedor" é opcional: com ele, soma só os
  blocos daquele fornecedor. A comissão da agência é a % que
  aparece no fim da planilha do cliente, sobre os totais parciais.
*/
function calcularGeral(dados, lado, fornecedor = null) {
  const geral = { parcial: 0, blocos: 0, comissoes: 0, incompletas: 0 };
  dados.blocos.forEach((bloco) => {
    if (fornecedor && fornecedorDoBloco(dados, bloco) !== fornecedor) return;
    const conta = calcularBloco(bloco, lado);
    geral.parcial += conta.parcial;
    geral.blocos += conta.total;
    geral.comissoes += conta.comissao;
    geral.incompletas += conta.incompletas;
  });
  geral.comissaoAgencia = lado === 'cliente' ? geral.parcial * dados.comissaoAgencia / 100 : 0;
  geral.total = geral.blocos + geral.comissaoAgencia;
  return geral;
}

// 5.17 → "5,17%"
function formatarPorcentagem(numero) {
  return `${String(numero).replace('.', ',')}%`;
}

// '19:00' → '19h00' (jeito que a equipe escreve)
function formatarHorario(horario) {
  return horario ? horario.replace(':', 'h') : '';
}
