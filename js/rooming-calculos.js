/* ============================================================
   CONSTELA EVENTOS — Contas da Rooming List
   ------------------------------------------------------------
   Só contas: não mexe na tela nem no banco. Três páginas usam:
     rooming.html   → tela, prévia, PDF e Excel do hotel
     estrutura.html → puxa os quartos para o bloco Hospedagem
     evento.html    → resumo financeiro
   Como a conta é uma só, os valores batem em todas.

   As contas leem a variável "rooming". Fora da rooming.html,
   use comRooming(dados, conta) para escolher qual rooming vale.

   1. Tipos de quarto
   2. Diárias, CHD, taxas e totais
   3. Pagamentos de terceiros (formato no rooming-terceiros.js)
   ============================================================ */

let rooming = null;    // formato explicado no topo do rooming.js

// Faz uma conta com OUTRA rooming e devolve tudo como estava
function comRooming(dados, conta) {
  const anterior = rooming;
  rooming = dados;
  try {
    return conta();
  } finally {
    rooming = anterior;
  }
}


/* ------------------------------------------------------------
   1. TIPOS DE QUARTO (OCUPAÇÃO)
   "vagas" = quantas pessoas cabem. A posição na lista
   também importa: OCUPACOES[0] tem 1 vaga, [1] tem 2...
   ------------------------------------------------------------ */
const OCUPACOES = [
  { chave: 'single',    rotulo: 'Single',    sigla: 'SGL', vagas: 1 },
  { chave: 'duplo',     rotulo: 'Duplo',     sigla: 'DBL', vagas: 2 },
  { chave: 'triplo',    rotulo: 'Triplo',    sigla: 'TPL', vagas: 3 },
  { chave: 'quadruplo', rotulo: 'Quádruplo', sigla: 'QPL', vagas: 4 },
];

function buscarOcupacao(chave) {
  return OCUPACOES.find((o) => o.chave === chave);
}


/* ------------------------------------------------------------
   2. DIÁRIAS, CHD, TAXAS E TOTAIS
   (contarDiarias e paraData ficam no dados.js.)
   ------------------------------------------------------------ */
/*
  Idade de alguém NUMA data (a do check-in).
  Conta os anos e tira 1 se o aniversário daquele ano
  ainda não chegou.
*/
function calcularIdade(nascimento, naData) {
  const nasc = paraData(nascimento);
  const ref = naData ? paraData(naData) : new Date();
  let idade = ref.getFullYear() - nasc.getFullYear();
  const aindaNaoFezAniversario =
    ref.getMonth() < nasc.getMonth() ||
    (ref.getMonth() === nasc.getMonth() && ref.getDate() < nasc.getDate());
  if (aindaNaoFezAniversario) idade--;
  return idade;
}

/*
  O hóspede é CHD isento? Só se:
    - a rooming tem "idade CHD" definida
    - o hóspede tem data de nascimento
    - ele é MAIS NOVO que essa idade no check-in
*/
function ehChdIsento(hospede, checkin) {
  if (rooming.idadeChd === null || rooming.idadeChd === undefined) return false;
  if (!hospede.nascimento) return false;
  return calcularIdade(hospede.nascimento, checkin) < rooming.idadeChd;
}

/*
  Datas que VALEM para o quarto: as dele, ou as padrão.
  O operador || significa "se o da esquerda estiver vazio,
  use o da direita".
*/
function datasDoQuarto(quarto) {
  return {
    checkin: quarto.checkin || rooming.checkin,
    checkout: quarto.checkout || rooming.checkout,
  };
}

/*
  Aplica as taxas sobre um valor sem taxas.
  Taxa em %      → valor × porcentagem ÷ 100
  Taxa em R$     → valor fixo × número de diárias
*/
function calcularTaxas(semTaxas, diarias) {
  return rooming.taxas.map((taxa) => ({
    nome: taxa.nome,
    valor: taxa.tipo === '%' ? semTaxas * taxa.valor / 100 : taxa.valor * diarias,
  }));
}

/*
  O CÁLCULO DE UM QUARTO. Devolve tudo o que a tela precisa.

  Regra do CHD: o hóspede isento NÃO conta na ocupação
  cobrada. Ex.: Triplo com 2 adultos + 1 criança isenta é
  cobrado com a tarifa de Duplo. (Nunca menos que Single.)

  "cliente" já vem SEM o que os terceiros pagam. Assim, a tela,
  os totais, a prévia e o PDF nunca cobram isso do cliente final.
  "fornecedor" continua com o valor cheio do quarto.
*/
function calcularQuarto(quarto) {
  const categoria = rooming.categorias.find((c) => c.id === quarto.categoriaId);
  const ocupacao = buscarOcupacao(quarto.tipo);
  const { checkin, checkout } = datasDoQuarto(quarto);
  const diarias = contarDiarias(checkin, checkout);

  const preenchidos = quarto.hospedes.filter((h) => h.nome.trim() !== '');
  const isentos = preenchidos.filter((h) => ehChdIsento(h, checkin)).length;

  const vagasCobradas = Math.max(1, ocupacao.vagas - isentos);
  const ocupacaoCobrada = OCUPACOES[vagasCobradas - 1];
  const precos = categoria ? categoria.precos[ocupacaoCobrada.chave] : null;

  // Monta os valores de UM lado (cliente ou fornecedor)
  function valores(tarifa) {
    if (tarifa === null || tarifa === undefined) return null;   // sem tarifa cadastrada
    const semTaxas = tarifa * diarias;
    const taxas = calcularTaxas(semTaxas, diarias);
    // reduce soma todos os itens: começa em 0 e vai acumulando
    const comTaxas = semTaxas + taxas.reduce((soma, t) => soma + t.valor, 0);
    return { tarifa, semTaxas, taxas, comTaxas };
  }

  const terceiros = calcularTerceiros(quarto, { categoria, ocupacaoCobrada, diarias, checkin });

  return {
    categoria,
    ocupacao,
    ocupacaoCobrada,
    isentos,
    hospedes: preenchidos.length,
    checkin,
    checkout,
    diarias,
    terceiros,
    cliente: descontarTerceiros(valores(precos ? precos.cliente : null), terceiros),
    fornecedor: valores(precos ? precos.fornecedor : null),
  };
}

/*
  Totais da rooming inteira para um lado ('cliente' ou
  'fornecedor'). As taxas são somadas uma a uma (pela
  posição), para o rodapé mostrar "ISS: R$ X".
*/
function calcularTotais(lado) {
  const totais = {
    semTaxas: 0,
    comTaxas: 0,
    taxas: rooming.taxas.map((t) => ({ nome: t.nome, rotulo: rotuloDaTaxa(t), valor: 0 })),
    semTarifa: 0,    // quantos quartos estão sem tarifa
  };

  rooming.quartos.forEach((quarto) => {
    const valores = calcularQuarto(quarto)[lado];
    if (!valores) {
      totais.semTarifa++;
      return;      // "return" dentro do forEach = pula para o próximo
    }
    totais.semTaxas += valores.semTaxas;
    totais.comTaxas += valores.comTaxas;
    valores.taxas.forEach((t, i) => { totais.taxas[i].valor += t.valor; });
  });

  return totais;
}

/*
  COMISSÃO: a parte da diária que o hotel devolve à agência. A
  conta é a mesma da Estrutura: % sobre o total do fornecedor SEM
  taxas. É informativa: não entra em nenhum total.
  Devolve null quando a tarifa é net ou ainda não foi definida.
*/
function calcularComissao() {
  if (!rooming.comissao) return null;
  return {
    rotulo: `Comissão (${textoPorcentagem(rooming.comissao)}), não somada ao total`,
    valor: calcularTotais('fornecedor').semTaxas * rooming.comissao / 100,
  };
}

// Para o topo da página: "10% · R$ 1.200,00", "Net" ou "Não definida"
function textoDaComissao() {
  if (rooming.comissao === 0) return 'Net (sem comissão)';
  const comissao = calcularComissao();
  return comissao
    ? `${textoPorcentagem(rooming.comissao)} · ${formatarMoeda(comissao.valor)}`
    : 'Não definida';
}

function textoPorcentagem(numero) {
  return `${String(numero).replace('.', ',')}%`;
}

// "ISS (5%)" ou "Taxa turismo (R$ 8,00/diária)"
function rotuloDaTaxa(taxa) {
  const valor = taxa.tipo === '%'
    ? textoPorcentagem(taxa.valor)
    : `${formatarMoeda(taxa.valor)}/diária`;
  return `${taxa.nome} (${valor})`;
}

// Contagens para os resumos: quartos por tipo, hóspedes, CHD
function contarResumo() {
  const porTipo = {};
  OCUPACOES.forEach((o) => { porTipo[o.chave] = 0; });

  let hospedes = 0;
  let isentos = 0;
  rooming.quartos.forEach((quarto) => {
    porTipo[quarto.tipo]++;
    const calculo = calcularQuarto(quarto);
    hospedes += calculo.hospedes;
    isentos += calculo.isentos;
  });

  return { quartos: rooming.quartos.length, porTipo, hospedes, isentos };
}

// "3 Single · 5 Duplo" (só os tipos que existem)
function textoPorTipo(porTipo) {
  return OCUPACOES
    .filter((o) => porTipo[o.chave] > 0)
    .map((o) => `${porTipo[o.chave]} ${o.rotulo}`)
    .join(' · ');
}

// Número do quarto com 2 dígitos: 1 → "01"
function numeroDoQuarto(indice) {
  return String(indice + 1).padStart(2, '0');
}


/* ------------------------------------------------------------
   3. PAGAMENTOS DE TERCEIROS
   ------------------------------------------------------------ */
function pluralDiarias(numero) {
  return `${numero} ${numero === 1 ? 'diária' : 'diárias'}`;
}

/*
  Quem é o pagador? Devolve o nome e os dados para o financeiro.
  O hóspede é achado pela POSIÇÃO no quarto: se o nome dele for
  corrigido, aqui também muda.
*/
function buscarPagador(quarto, terceiro) {
  if (terceiro.pagador === 'outro') {
    return { nome: terceiro.nome || 'Outro cliente (sem nome)', quem: 'Outro cliente', documento: '', contato: '' };
  }
  const posicao = Number(String(terceiro.pagador).replace('hospede-', ''));
  const hospede = quarto.hospedes[posicao] || {};
  return {
    nome: hospede.nome || `Hóspede ${posicao + 1} (a definir)`,
    quem: 'Hóspede',
    documento: hospede.cpf || '',
    contato: [hospede.telefone, hospede.email].filter(Boolean).join(' · '),
  };
}

function somarDias(data, dias) {
  const dia = new Date(`${data}T00:00:00Z`);       // Z = horário universal: não pula dia
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

/*
  QUAIS NOITES cada terceiro paga? Devolve um Map: terceiro → lista
  de posições (0 = primeira noite). Quem cadastra escolhe em "quando":
    'primeiras', 'ultimas' ou uma data ('2027-01-31' = daquela
    noite em diante). Quartos antigos não têm: valem as últimas.
  Cada noite só pode ser de um terceiro. Por isso a ordem: primeiro
  as datas exatas, depois primeiras e últimas, e quem deixou a
  quantidade em branco ("todas") fica com o que sobrar.
*/
function noitesDosTerceiros(terceiros, checkin, diarias) {
  let livres = Array.from({ length: diarias }, (_, i) => i);
  const noites = new Map();
  const ordem = (t) => (t.diarias === null ? 2 : Number(!ehDataDeNoite(t.quando)));

  [...terceiros].sort((a, b) => ordem(a) - ordem(b)).forEach((t) => {
    let minhas;
    if (t.diarias === null) {
      minhas = livres;
    } else if (ehDataDeNoite(t.quando) && t.diarias < diarias) {
      const primeira = contarNoites(checkin, t.quando);
      minhas = livres.filter((n) => n >= primeira && n < primeira + t.diarias);
      if (primeira < 0) minhas = [];           // a data ficou antes do check-in
    } else if (t.quando === 'primeiras') {
      minhas = livres.slice(0, t.diarias);
    } else {
      minhas = livres.slice(Math.max(0, livres.length - t.diarias));
    }
    noites.set(t, minhas);
    livres = livres.filter((n) => !minhas.includes(n));
  });
  return noites;
}

const ehDataDeNoite = (quando) => /^\d{4}-/.test(quando || '');

// Quantas noites depois do check-in (negativo = antes dele)
function contarNoites(checkin, data) {
  return Math.round((new Date(`${data}T00:00:00Z`) - new Date(`${checkin}T00:00:00Z`)) / 86400000);
}

// [0, 1, 3] → "noites de 30/01 a 31/01 e 02/02"
function textoDasNoites(noites, checkin) {
  const dia = (n) => somarDias(checkin, n).split('-').reverse().slice(0, 2).join('/');
  const trechos = [];
  noites.forEach((n) => {
    const ultimo = trechos.at(-1);
    if (ultimo && ultimo[1] === n - 1) ultimo[1] = n;
    else trechos.push([n, n]);
  });
  const partes = trechos.map(([a, b]) => (a === b ? dia(a) : `${dia(a)} a ${dia(b)}`));
  return `${noites.length === 1 ? 'noite' : 'noites'} de ${partes.join(' e ')}`;
}

/*
  Calcula cada pagamento de terceiro de UM quarto, sempre com a
  tarifa do CLIENTE. "calculo" traz o que calcularQuarto() já
  descobriu (diárias, ocupação cobrada, tarifas).

  TAXAS:
    - em %     → acompanham o valor que o terceiro paga
    - em R$    → são por diária do quarto: vão com quem paga a
                 diária inteira, e não entram na diferença

  "problema" explica o que está errado. "impede" = não deixa
  salvar o quarto (o que falta é da própria janela; tarifa não
  cadastrada só gera um alerta).
*/
function calcularTerceiros(quarto, { categoria, ocupacaoCobrada, diarias, checkin }) {
  const terceiros = quarto.terceiros || [];
  const tarifaDe = (ocupacao) => (categoria ? categoria.precos[ocupacao.chave].cliente : null);
  const noitesDe = noitesDosTerceiros(terceiros, checkin, diarias);
  // Só escrevemos as datas quando alguém escolheu (quartos antigos não têm)
  const datasEscolhidas = terceiros.every((t) => t.quando || t.diarias === null || t.diarias >= diarias);

  return terceiros.map((terceiro) => {
    const noites = noitesDe.get(terceiro);
    const quantidade = noites.length;
    const quais = datasEscolhidas && quantidade > 0 && quantidade < diarias
      ? ` (${textoDasNoites(noites, checkin)})` : '';
    const referencia = buscarOcupacao(terceiro.referencia);
    const ehDiferenca = terceiro.tipo === 'diferenca';
    const item = {
      terceiro,
      pagador: buscarPagador(quarto, terceiro),
      diarias: quantidade,
      noites,
      descricao: (ehDiferenca
        ? `Diferença de ${referencia.rotulo} para ${ocupacaoCobrada.rotulo} em ${pluralDiarias(quantidade)}`
        : pluralDiarias(quantidade)) + quais,
      valores: null,
      problema: '',
      impede: false,
    };

    // Erros da própria combinação: sem eles resolvidos não há valor
    if (ehDiferenca && referencia.vagas >= ocupacaoCobrada.vagas) {
      item.descricao = `Diferença a partir de ${referencia.rotulo}`;
      item.problema = `Não há diferença a pagar: o quarto é cobrado como ${ocupacaoCobrada.rotulo}.`;
      item.impede = true;
      return item;
    }
    const parcial = terceiro.diarias !== null && terceiro.diarias < diarias;
    if (parcial && terceiro.quando === '') {
      item.problema = 'Escolha quais diárias o terceiro paga.';
      item.impede = true;
      return item;
    }
    if (parcial && ehDataDeNoite(terceiro.quando) && terceiro.diarias > quantidade) {
      item.problema = 'As noites escolhidas estão fora da estadia ou já são de outro terceiro.';
      item.impede = true;
      return item;
    }
    if (quantidade === 0 || (terceiro.diarias !== null && terceiro.diarias > quantidade)) {
      item.problema = `As diárias de terceiros passam do total do quarto (${pluralDiarias(diarias)}).`;
      item.impede = true;
      if (quantidade === 0) return item;
    }

    // Valor de UMA diária para o terceiro
    const tarifaCheia = tarifaDe(ocupacaoCobrada);
    const tarifaReferencia = ehDiferenca ? tarifaDe(referencia) : 0;
    const falta = [
      [tarifaCheia, ocupacaoCobrada],
      [tarifaReferencia, referencia],
    ].find(([tarifa]) => tarifa === null || tarifa === undefined);
    if (falta) {
      item.problema = `Falta a diária de ${falta[1].rotulo} (cliente) nos dados do hotel.`;
      return item;
    }
    const tarifa = tarifaCheia - tarifaReferencia;
    if (tarifa <= 0) {
      item.problema = `A diária de ${ocupacaoCobrada.rotulo} não é maior que a de ${referencia.rotulo}.`;
      return item;
    }

    const semTaxas = tarifa * quantidade;
    const taxas = calcularTaxas(semTaxas, ehDiferenca ? 0 : quantidade);
    const comTaxas = semTaxas + taxas.reduce((soma, t) => soma + t.valor, 0);
    item.valores = { tarifa, semTaxas, taxas, comTaxas };
    return item;
  });
}

// Tira do valor do quarto o que os terceiros pagam: sobra o do cliente final
function descontarTerceiros(cheio, itens) {
  if (!cheio) return null;
  const cobrado = { ...cheio, taxas: cheio.taxas.map((t) => ({ ...t })) };
  itens.forEach(({ valores }) => {
    if (!valores) return;
    cobrado.semTaxas -= valores.semTaxas;
    cobrado.comTaxas -= valores.comTaxas;
    valores.taxas.forEach((t, i) => { cobrado.taxas[i].valor -= t.valor; });
  });
  return cobrado;
}

// Todos os pagamentos de terceiros da rooming, um por linha
function listarTerceiros() {
  return rooming.quartos.flatMap((quarto, indice) =>
    calcularQuarto(quarto).terceiros.map((item) => ({ ...item, quarto, numero: numeroDoQuarto(indice) })));
}

/*
  Totais para o financeiro. "porPagador" soma os quartos do
  mesmo cliente numa cobrança só. Hóspedes ficam separados por
  quarto, porque duas pessoas podem ter o mesmo nome.
*/
function totaisDeTerceiros(linhas) {
  const totais = { semTaxas: 0, comTaxas: 0, pendentes: 0, porPagador: [] };
  const grupos = new Map();
  linhas.forEach((linha) => {
    if (linha.problema) totais.pendentes++;
    if (!linha.valores) return;
    totais.semTaxas += linha.valores.semTaxas;
    totais.comTaxas += linha.valores.comTaxas;

    const chave = linha.terceiro.pagador === 'outro'
      ? `outro ${normalizarTexto(linha.terceiro.nome)}`
      : `${linha.quarto.id} ${linha.terceiro.pagador}`;
    if (!grupos.has(chave)) grupos.set(chave, { nome: linha.pagador.nome, total: 0 });
    grupos.get(chave).total += linha.valores.comTaxas;
  });
  totais.porPagador = [...grupos.values()];
  return totais;
}

// "1 diária, por conta de MARIA SILVA (hóspede)"
function textoDoTerceiro(item) {
  const hospede = item.terceiro.pagador === 'outro' ? '' : ' (hóspede)';
  return `${item.descricao}, por conta de ${item.pagador.nome}${hospede}`;
}

// Aviso para o cliente final entender por que o total é menor
function notaParaCliente(calculo) {
  const fora = calculo.terceiros.filter((item) => item.valores);
  return fora.length ? `Não cobrado aqui: ${fora.map(textoDoTerceiro).join('; ')}.` : '';
}

// Quanto os terceiros pagam no total, com taxas
function valorDosTerceiros(dados) {
  return comRooming(dados, () => totaisDeTerceiros(listarTerceiros()).comTaxas);
}

/*
  Num bloco Hospedagem ligado a uma rooming (estrutura-rooming.js),
  quanto os terceiros pagam. Fica fora do total do cliente, mas
  entra no lucro, porque eles pagam para a agência.
*/
function terceirosDoBloco(bloco, roomings) {
  const dados = roomings && roomings[bloco.roomingId];
  return dados ? valorDosTerceiros(dados) : 0;
}
