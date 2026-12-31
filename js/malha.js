/* ============================================================
   CONSTELA EVENTOS — Malha Aérea (página malha.html)
   ------------------------------------------------------------
   A malha é uma LISTA DE PASSAGEIROS, como a planilha: cada
   linha é uma pessoa chegando ('in') ou saindo ('out').

   1. Qual malha abrir? (lê o endereço)
   2. Dados e funções de apoio
   3. Hotel de cada passageiro (vem das Rooming Lists)
   4. Topo da página
   5. Filtros
   6. Classificar e separar
   7. A tabela
   8. Janela "Editar passageiro"
   9. Início
   Adicionar passageiros fica em malha-lancar.js, a prévia em
   malha-previa.js, o PDF em malha-pdf.js e o Excel em
   malha-excel.js. A janela "Tipos e grupos" fica em
   malha-opcoes.js. A aba Geral, com chegada e saída na mesma
   linha, em malha-geral.js.
   ============================================================ */


/* ------------------------------------------------------------
   1. QUAL MALHA?
   malha.html?evento=<id do evento>&malha=<id do serviço>
   ------------------------------------------------------------ */
const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('evento');
const idMalha = parametros.get('malha');

let evento = null;
let servico = null;        // o cartão desta malha: { id, tipo, nome }
let passageiros = [];      // as linhas do banco (ver dados.js)
let opcoesDoEvento = null; // tipos e grupos criados para o evento: [{ id, campo, nome }]


/* ------------------------------------------------------------
   2. DADOS E FUNÇÕES DE APOIO
   ------------------------------------------------------------ */
const PASSAGEIRO_VAZIO = {
  sentido: 'in', nome: '', grupo: '', tipo: '', hotel: '', companhia: '', voo: '',
  cidade: '', aeroporto: '', data: null, horario: null, transfer: null, observacao: '',
};

const SENTIDOS = {
  in:  { rotulo: 'Chegadas', cidade: 'Origem',  horario: 'Chegada' },
  out: { rotulo: 'Saídas',   cidade: 'Destino', horario: 'Horário' },
  geral: { rotulo: 'Geral' },          // uma linha por pessoa (malha-geral.js)
};

const ICONE_EDITAR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const ICONE_EXCLUIR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';

// Para comparar nomes: sem acento, minúsculo e sem espaço sobrando
function chaveDoNome(nome) {
  return normalizarTexto(nome).replace(/\s+/g, ' ');
}

// Deixa tudo escrito do mesmo jeito, venha da janela ou da planilha
function padronizarPassageiro(p) {
  const limpo = (texto) => texto.trim().replace(/\s+/g, ' ');
  return {
    ...p,
    nome: limpo(p.nome).toUpperCase(),
    grupo: arrumarOpcao('grupo', p.grupo),
    tipo: arrumarOpcao('tipo', p.tipo),
    hotel: limpo(p.hotel),
    companhia: limpo(p.companhia).toUpperCase(),
    voo: limpo(p.voo).toUpperCase(),
    cidade: limpo(p.cidade).toUpperCase(),
    aeroporto: limpo(p.aeroporto).toUpperCase(),
    observacao: limpo(p.observacao),
    transfer: p.sentido === 'out' ? p.transfer : null,    // só existe na saída
  };
}

/*
  Tipo e grupo são de cada evento. Se a opção já foi criada, usa
  o nome dela: "atleta" vira "Atleta", e a lista não se divide.
*/
function arrumarOpcao(campo, texto) {
  const limpo = texto.trim().replace(/\s+/g, ' ');
  const criada = (opcoesDoEvento || [])
    .find((o) => o.campo === campo && normalizarTexto(o.nome) === normalizarTexto(limpo));
  if (criada) return criada.nome;
  return campo === 'grupo' ? limpo.toUpperCase() : limpo;
}

/*
  Os tipos (ou grupos) do evento: os criados na janela "Tipos e
  grupos" e os que algum passageiro usa. Cada um:
    { chave, id (null = só em uso), nome, escritos, pessoas }
  escritos = os jeitos que aparecem nos passageiros ("Atleta", "ATLETA")
*/
function listarOpcoes(campo) {
  const opcoes = new Map();
  const pegar = (texto, id = null) => {
    const chave = normalizarTexto(texto);
    if (!opcoes.has(chave)) opcoes.set(chave, { chave, id, nome: texto, escritos: new Map(), nomes: new Set() });
    return opcoes.get(chave);
  };
  (opcoesDoEvento || []).filter((o) => o.campo === campo).forEach((o) => pegar(o.nome, o.id));
  passageiros.filter((p) => p[campo]).forEach((p) => {
    const opcao = pegar(p[campo]);
    opcao.escritos.set(p[campo], (opcao.escritos.get(p[campo]) || 0) + 1);
    opcao.nomes.add(chaveDoNome(p.nome));        // quem chega e sai conta uma vez
  });
  return [...opcoes.values()]
    .map(({ nomes, escritos, ...opcao }) => {
      // Só em uso, com jeitos diferentes: mostra o mais comum
      const comuns = [...escritos].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([texto]) => texto);
      return { ...opcao, nome: opcao.id ? opcao.nome : comuns[0], escritos: comuns, pessoas: nomes.size };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/*
  Evento sem nenhum tipo (ou grupo) não mostra a coluna, o filtro
  nem o campo. O CSS esconde pelas classes no <body>.
*/
const camposSemUso = new Set();

function esconderCamposSemUso() {
  ['tipo', 'grupo'].forEach((campo) => {
    // null = tabela ainda não criada: mostra tudo, como antes
    const semUso = opcoesDoEvento !== null && listarOpcoes(campo).length === 0;
    if (semUso) camposSemUso.add(campo);
    else camposSemUso.delete(campo);
    document.body.classList.toggle(`malha-sem-${campo}`, semUso);
  });
  document.querySelector('#lancar-sem-opcoes').hidden = camposSemUso.size === 0;
}

// Vazio ou escrito "a confirmar" na planilha: ainda não sabemos
function aConfirmar(texto) {
  return !texto || normalizarTexto(texto).includes('a confirmar');
}

function vooIncompleto(p) {
  return aConfirmar(p.voo) || !p.data || !p.horario;
}

function plural(total, um, varios) {
  return `${total} ${total === 1 ? um : varios}`;
}


/* ------------------------------------------------------------
   3. HOTEL DE CADA PASSAGEIRO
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


/* ------------------------------------------------------------
   4. TOPO DA PÁGINA
   ------------------------------------------------------------ */
function mostrarTopo() {
  const codigo = formatarCodigo(evento);
  document.title = `Malha Aérea - ${codigo} | Constela Eventos`;

  const trilhaEvento = document.querySelector('#trilha-evento');
  trilhaEvento.textContent = codigo;
  trilhaEvento.href = `evento.html?id=${encodeURIComponent(idEvento)}`;
  document.querySelector('#botao-voltar').href = trilhaEvento.href;

  document.querySelector('#malha-evento').textContent = `${codigo} · ${evento.cliente} · ${evento.nome}`;
  document.querySelector('#malha-data').textContent = formatarData(evento.data);
  const total = (sentido) => passageiros.filter((p) => p.sentido === sentido).length;
  document.querySelector('#malha-chegadas').textContent = total('in');
  document.querySelector('#malha-saidas').textContent = total('out');
  document.querySelector('#malha-sem-voo').textContent = passageiros.filter(vooIncompleto).length;
  document.querySelector('#malha-sem-hotel').textContent =
    passageiros.filter((p) => !hotelDoPassageiro(p).nome).length;
}


/* ------------------------------------------------------------
   5. FILTROS
   Cada filtro tem um <select> no HTML e uma função que diz o
   valor do passageiro. As opções saem dos próprios passageiros.
   doVoo: na aba Geral a pessoa tem dois voos, e basta UM deles
   passar em todos os filtros de voo ("GOL" e "24/02" juntos).
   ------------------------------------------------------------ */
const FILTROS = [
  { campo: document.querySelector('#filtro-aeroporto'), valor: (p) => p.aeroporto, doVoo: true },
  { campo: document.querySelector('#filtro-data'),      valor: (p) => p.data || '', rotulo: formatarData, doVoo: true },
  { campo: document.querySelector('#filtro-hotel'),     valor: (p) => hotelDoPassageiro(p).nome },
  { campo: document.querySelector('#filtro-companhia'), valor: (p) => p.companhia, doVoo: true },
  { campo: document.querySelector('#filtro-grupo'),     valor: (p) => p.grupo },
  { campo: document.querySelector('#filtro-tipo'),      valor: (p) => p.tipo },
];

const SITUACOES = {
  'sem-voo': vooIncompleto,
  'sem-hotel': (p) => !hotelDoPassageiro(p).nome,
  'fora-rooming': (p) => !hoteisDaRooming.has(chaveDoNome(p.nome)),
};

const campoBusca = document.querySelector('#campo-busca');
const campoSituacao = document.querySelector('#filtro-situacao');
const campoSeparar = document.querySelector('#separar-por');
const botaoLimpar = document.querySelector('#limpar-filtros');

function sentidoAtual() {
  return document.querySelector('input[name="sentido-lista"]:checked').value;
}

// As linhas da aba aberta, antes dos filtros
function listaDaAba() {
  const sentido = sentidoAtual();
  return sentido === 'geral'
    ? juntarChegadaESaida(passageiros)
    : passageiros.filter((p) => p.sentido === sentido);
}

/*
  Refaz as opções com o que existe no sentido mostrado. "eSuítes"
  e "eSuites" viram uma opção só (comparamos sem acento).
*/
function montarFiltros() {
  const daAba = listaDaAba();
  FILTROS.forEach(({ campo, valor, doVoo, rotulo = (texto) => texto }) => {
    const escolhido = campo.value;
    const opcoes = new Map();
    daAba.flatMap((p) => (doVoo ? voosDe(p) : [p])).forEach((p) => {
      const texto = valor(p);
      if (texto && !opcoes.has(normalizarTexto(texto))) opcoes.set(normalizarTexto(texto), texto);
    });
    while (campo.options.length > 1) campo.remove(1);      // mantém o "Todos"
    [...opcoes].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).forEach(([chave, texto]) => {
      const opcao = criar('option', '', rotulo(texto));
      opcao.value = chave;
      campo.appendChild(opcao);
    });
    campo.value = opcoes.has(escolhido) ? escolhido : '';
  });
}

function filtrar() {
  const busca = chaveDoNome(campoBusca.value);
  const situacao = campoSituacao.value;
  const passa = (p, filtros) => filtros
    .every(({ campo, valor }) => !campo.value || normalizarTexto(valor(p)) === campo.value);

  return listaDaAba().filter((p) => {
    const voos = voosDe(p);
    const texto = `${p.nome} ${voos.map((v) => `${v.voo} ${v.cidade}`).join(' ')}`;
    if (busca && !chaveDoNome(texto).includes(busca)) return false;
    if (situacao && situacao !== 'sem-voo' && !SITUACOES[situacao](p)) return false;
    if (!passa(p, FILTROS.filter((f) => !f.doVoo))) return false;
    return voos.some((v) => passa(v, FILTROS.filter((f) => f.doVoo))
      && (situacao !== 'sem-voo' || vooIncompleto(v)));
  });
}

// Espera uma pausa na digitação antes de refazer a tabela
let esperaDaBusca = null;
campoBusca.addEventListener('input', () => {
  clearTimeout(esperaDaBusca);
  esperaDaBusca = setTimeout(mostrarLista, 200);
});
[...FILTROS.map((f) => f.campo), campoSituacao, campoSeparar].forEach((campo) => {
  campo.addEventListener('change', mostrarLista);
});
document.querySelector('#sentidos').addEventListener('change', () => {
  montarFiltros();
  mostrarLista();
});
botaoLimpar.addEventListener('click', () => {
  campoBusca.value = '';
  campoSituacao.value = '';
  FILTROS.forEach(({ campo }) => { campo.value = ''; });
  mostrarLista();
});


/* ------------------------------------------------------------
   6. CLASSIFICAR E SEPARAR
   Clicar no título de uma coluna classifica por ela; clicar de
   novo inverte. O padrão é a ordem de chegada (ou de saída).
   ------------------------------------------------------------ */
const quando = (p) => (p.data ? `${p.data} ${p.horario || '99'}` : '');

const COLUNAS = [
  { chave: 'nome',       titulo: () => 'Nome',       valor: (p) => p.nome },
  { chave: 'grupo',      titulo: () => 'Grupo',      valor: (p) => p.grupo },
  { chave: 'tipo',       titulo: () => 'Tipo',       valor: (p) => p.tipo },
  { chave: 'hotel',      titulo: () => 'Hotel',      valor: (p) => hotelDoPassageiro(p).nome },
  { chave: 'companhia',  titulo: () => 'Cia',        valor: (p) => p.companhia },
  { chave: 'voo',        titulo: () => 'Voo',        valor: (p) => p.voo },
  { chave: 'cidade',     titulo: (s) => s.cidade,    valor: (p) => p.cidade },
  { chave: 'aeroporto',  titulo: () => 'Aeroporto',  valor: (p) => p.aeroporto },
  { chave: 'quando',     titulo: (s) => s.horario,   valor: quando },
  { chave: 'transfer',   titulo: () => 'Transfer',   valor: (p) => p.transfer || '', soNaSaida: true },
  { chave: 'observacao', titulo: () => 'Observação', valor: (p) => p.observacao },
];

// O transfer só existe na saída; tipo e grupo, só se o evento usar
function colunasDoSentido(sentido) {
  const colunas = sentido === 'geral' ? COLUNAS_GERAL : COLUNAS;
  return colunas.filter((c) => (!c.soNaSaida || sentido === 'out') && !camposSemUso.has(c.chave));
}

let ordem = { chave: 'quando', crescente: true };

// Compara textos, com os vazios sempre no fim
function comparar(a, b, crescente = true) {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return crescente ? a.localeCompare(b, 'pt-BR') : b.localeCompare(a, 'pt-BR');
}

function classificar(lista) {
  const { valor } = colunasDoSentido(sentidoAtual()).find((c) => c.chave === ordem.chave);
  // Empate: horário e depois nome
  return lista
    .map((p) => ({ p, principal: valor(p) }))
    .sort((a, b) => comparar(a.principal, b.principal, ordem.crescente)
      || comparar(quando(a.p), quando(b.p))
      || comparar(a.p.nome, b.p.nome))
    .map(({ p }) => p);
}

/*
  "Separar por": divide a lista em blocos com título e total.
    chave  → quem tem a mesma chave fica junto (e ordena os blocos)
    titulo → o texto do bloco
*/
const SEPARACOES = {
  hotel: {
    chave: (p) => normalizarTexto(hotelDoPassageiro(p).nome),
    titulo: (p) => hotelDoPassageiro(p).nome || 'Hotel a confirmar',
  },
  voo: {
    chave: (p) => (aConfirmar(p.voo) ? '' : `${quando(p)} ${p.companhia} ${p.voo}`),
    titulo: (p) => (aConfirmar(p.voo) ? 'Voo a confirmar'
      : [`${p.companhia} ${p.voo}`.trim(), p.cidade, p.data && formatarData(p.data), p.horario]
        .filter(Boolean).join(' · ')),
  },
  data: {
    chave: (p) => p.data || '',
    titulo: (p) => (p.data ? formatarData(p.data) : 'Data a confirmar'),
  },
  transfer: {
    chave: (p) => (p.transfer ? `${p.data || '9999'} ${p.transfer}` : ''),
    titulo: (p) => (p.transfer ? `Transfer às ${p.transfer} · voos de ${formatarData(p.data)}` : 'Sem horário de transfer'),
  },
  grupo: {
    chave: (p) => p.grupo,
    titulo: (p) => p.grupo || 'Sem grupo',
  },
};

function separar(lista, separacao) {
  const blocos = new Map();
  lista.forEach((p) => {
    const chave = separacao.chave(p);
    if (!blocos.has(chave)) blocos.set(chave, []);
    blocos.get(chave).push(p);
  });
  return [...blocos].sort((a, b) => comparar(a[0], b[0])).map(([, itens]) => itens);
}

// "Hotel A 12 · Hotel B 3": quantos vão para cada hotel
function totaisPorHotel(lista) {
  return separar(lista, SEPARACOES.hotel)
    .map((itens) => `${SEPARACOES.hotel.titulo(itens[0])} ${itens.length}`)
    .join(' · ');
}


/* ------------------------------------------------------------
   7. A TABELA
   ------------------------------------------------------------ */
const cabecalhoTabela = document.querySelector('#malha-cabecalho');
const corpoTabela = document.querySelector('#malha-corpo');

// Dados novos: refaz topo, filtros e tabela
function mostrarTudo() {
  esconderCamposSemUso();
  mostrarTopo();
  montarFiltros();
  mostrarLista();
}

function mostrarLista() {
  const sentido = sentidoAtual();
  const colunas = colunasDoSentido(sentido);
  if (!colunas.some((c) => c.chave === ordem.chave)) {
    ordem = { chave: sentido === 'geral' ? 'quandoIn' : 'quando', crescente: true };
  }

  // O que não dá para separar em cada aba. Na Geral a pessoa tem
  // dois voos e duas datas; o transfer só existe na saída
  const semSeparar = { in: ['transfer'], out: [], geral: ['voo', 'data', 'transfer'] }[sentido];
  [...campoSeparar.options].forEach((opcao) => {
    opcao.disabled = semSeparar.includes(opcao.value) || camposSemUso.has(opcao.value);
    if (opcao.disabled && campoSeparar.value === opcao.value) campoSeparar.value = '';
  });

  const lista = classificar(filtrar());
  mostrarCabecalho(colunas, sentido);

  // O fragmento junta tudo e entra na página de uma vez (mais rápido)
  const fragmento = document.createDocumentFragment();
  const separacao = SEPARACOES[campoSeparar.value];
  if (separacao) {
    separar(lista, separacao).forEach((itens) => {
      fragmento.appendChild(criarTituloDoBloco(itens, separacao, colunas.length + (sentido === 'geral' ? 0 : 1)));
      itens.forEach((p) => fragmento.appendChild(criarLinha(p, colunas)));
    });
  } else {
    lista.forEach((p) => fragmento.appendChild(criarLinha(p, colunas)));
  }
  corpoTabela.replaceChildren(fragmento);

  mostrarSituacaoDosFiltros(lista.length);
}

function mostrarSituacaoDosFiltros(mostrados) {
  const total = listaDaAba().length;
  const campos = [...FILTROS.map((f) => f.campo), campoSituacao];
  campos.forEach((campo) => campo.classList.toggle('filtros__campo--ativo', campo.value !== ''));
  botaoLimpar.hidden = !campoBusca.value && campos.every((campo) => campo.value === '');

  document.querySelector('#malha-contador').textContent = mostrados === total
    ? plural(total, 'passageiro', 'passageiros')
    : `${mostrados} de ${plural(total, 'passageiro', 'passageiros')}`;

  const vazio = document.querySelector('#malha-vazia');
  vazio.hidden = mostrados > 0;
  vazio.textContent = total > 0
    ? 'Nenhum passageiro com esses filtros.'
    : 'Nenhum passageiro aqui ainda. Clique em Adicionar passageiros.';
  document.querySelector('#malha-tabela').hidden = mostrados === 0;
  // Sem ninguém na lista, não há o que ver nem exportar
  document.querySelector('#botao-previa').disabled = mostrados === 0;
  document.querySelector('#botao-exportar').disabled = mostrados === 0;
  document.querySelector('#botao-excel').disabled = mostrados === 0;
}

function mostrarCabecalho(colunas, sentido) {
  const linha = criar('tr');
  colunas.forEach((coluna) => {
    const celula = criar('th');
    celula.scope = 'col';
    const ativa = coluna.chave === ordem.chave;
    if (ativa) celula.setAttribute('aria-sort', ordem.crescente ? 'ascending' : 'descending');

    const botao = criar('button', 'tabela-malha__ordenar', coluna.titulo(SENTIDOS[sentido]));
    botao.type = 'button';
    botao.dataset.coluna = coluna.chave;
    const seta = criar('span', '', ativa ? (ordem.crescente ? ' ▲' : ' ▼') : '');
    seta.setAttribute('aria-hidden', 'true');
    botao.appendChild(seta);
    botao.addEventListener('click', () => {
      ordem = { chave: coluna.chave, crescente: ativa ? !ordem.crescente : true };
      mostrarLista();
      // A tabela foi refeita: devolve o foco do teclado ao título
      cabecalhoTabela.querySelector(`[data-coluna="${coluna.chave}"]`).focus();
    });
    celula.appendChild(botao);
    linha.appendChild(celula);
  });
  if (sentido === 'geral') {               // para editar, use as outras abas
    cabecalhoTabela.replaceChildren(linha);
    return;
  }
  const acoes = criar('th');
  acoes.appendChild(criar('span', 'visualmente-oculto', 'Ações'));
  linha.appendChild(acoes);
  cabecalhoTabela.replaceChildren(linha);
}

function criarTituloDoBloco(itens, separacao, larguraEmColunas) {
  const linha = criar('tr', 'tabela-malha__bloco');
  const celula = criar('th');
  celula.colSpan = larguraEmColunas;
  celula.scope = 'rowgroup';
  celula.append(
    criar('span', '', separacao.titulo(itens[0])),
    criar('span', 'etiqueta', plural(itens.length, 'pax', 'pax')),
  );
  // Fora do "separar por hotel", mostra quantos vão para cada um
  if (separacao !== SEPARACOES.hotel) {
    celula.appendChild(criar('span', 'tabela-malha__hoteis', totaisPorHotel(itens)));
  }
  linha.appendChild(celula);
  return linha;
}

function criarLinha(p, colunas) {
  const linha = criar('tr');
  colunas.forEach((coluna) => {
    if (coluna.chave === 'nome') {
      const nome = criar('th', 'tabela-malha__nome', p.nome);
      nome.scope = 'row';
      linha.appendChild(nome);
    } else if (coluna.chave === 'hotel') {
      const hotel = hotelDoPassageiro(p);
      const celula = criar('td', hotel.nome ? '' : 'texto-alerta', hotel.nome || 'A confirmar');
      celula.title = hotel.explicacao;
      linha.appendChild(celula);
    } else if (coluna.voo) {                // colunas de voo da aba Geral
      const { texto, alerta } = textoDoVooGeral(p, coluna.chave);
      linha.appendChild(criar('td', `tabela-malha__fixo ${alerta ? 'texto-alerta' : ''}`.trim(), texto));
    } else if (coluna.chave === 'voo') {
      const falta = aConfirmar(p.voo);
      linha.appendChild(criar('td', falta ? 'texto-alerta' : 'tabela-malha__fixo', falta ? 'A confirmar' : p.voo));
    } else if (coluna.chave === 'quando') {
      const celula = criar('td', 'tabela-malha__fixo');
      celula.append(
        criar('strong', '', p.horario || '--:--'),
        ` ${p.data ? formatarData(p.data).slice(0, 5) : 'sem data'}`,
      );
      linha.appendChild(celula);
    } else if (coluna.chave === 'transfer') {
      linha.appendChild(criar('td', 'tabela-malha__fixo', p.transfer || '—'));
    } else {
      linha.appendChild(criar('td', '', p[coluna.chave]));
    }
  });

  if (p.geral) return linha;
  const acoes = criar('td', 'tabela-malha__fixo');
  acoes.append(
    criarBotaoIcone(ICONE_EDITAR, `Editar ${p.nome}`, '', () => abrirJanela(p)),
    criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${p.nome}`, 'botao-icone--perigo', () => excluir(p)),
  );
  linha.appendChild(acoes);
  return linha;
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

async function recarregar() {
  passageiros = await carregarMalha(servico.id);
  mostrarTudo();
}

async function excluir(p) {
  if (!confirm(`Excluir ${p.nome} da lista de ${SENTIDOS[p.sentido].rotulo.toLowerCase()}?`)) return;
  try {
    avisar('salvando');
    await excluirDaMalha(p.id);
    passageiros = passageiros.filter((outro) => outro.id !== p.id);
    mostrarTudo();
    avisar('salvo');
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
}


/* ------------------------------------------------------------
   8. JANELA "EDITAR PASSAGEIRO"
   ------------------------------------------------------------ */
const janela = document.querySelector('#janela-passageiro');
const formPassageiro = document.querySelector('#form-passageiro');
const erroPassageiro = document.querySelector('#erro-passageiro');
const botaoSalvar = document.querySelector('#botao-salvar');
// form.elements.nome = o campo com name="nome"
const campos = formPassageiro.elements;

let editando = null;       // o passageiro aberto na janela

function abrirJanela(p) {
  editando = p;
  Object.entries(p).forEach(([chave, valor]) => {
    if (campos[chave]) campos[chave].value = valor ?? '';
  });

  montarSugestoes();
  ajustarAoSentido();
  mostrarHotelDaRooming();
  erroPassageiro.textContent = '';
  janela.showModal();
}

// Sugestões tiradas do que já está na malha e nas Rooming Lists
function montarSugestoes() {
  const preencher = (seletor, valores) => {
    const unicos = [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    document.querySelector(seletor).replaceChildren(...unicos.map((valor) => {
      const opcao = criar('option');
      opcao.value = valor;
      return opcao;
    }));
  };
  preencher('#lista-hoteis', [
    ...passageiros.map((p) => (aConfirmar(p.hotel) ? '' : p.hotel)),
    ...[...hoteisDaRooming.values()].flatMap((hoteis) => [...hoteis]),
  ]);
  preencher('#lista-tipos', listarOpcoes('tipo').map((o) => o.nome));
  preencher('#lista-grupos', listarOpcoes('grupo').map((o) => o.nome));
  preencher('#lista-companhias', ['AZUL', 'GOL', 'LATAM', ...passageiros.map((p) => p.companhia)]);
}

// Chegada tem origem; saída tem destino e horário do transfer
function ajustarAoSentido() {
  const saida = campos.sentido.value === 'out';
  document.querySelector('#rotulo-cidade').textContent = saida ? 'Destino' : 'Origem';
  document.querySelector('#rotulo-horario').textContent = saida ? 'Horário do voo' : 'Horário de chegada';
  document.querySelector('#bloco-transfer').hidden = !saida;
}

function mostrarHotelDaRooming() {
  const daRooming = hoteisDaRooming.get(chaveDoNome(campos.nome.value));
  const dica = document.querySelector('#dica-hotel');
  if (!daRooming) dica.textContent = 'Este nome não está nas Rooming Lists do evento.';
  else if (daRooming.size === 1) dica.textContent = `Na Rooming List: ${[...daRooming][0]}. É este que aparece na malha.`;
  else dica.textContent = `Está em mais de uma Rooming List: ${[...daRooming].join(', ')}. Escolha acima.`;
  dica.hidden = !campos.nome.value.trim();
}

document.querySelector('#passageiro-sentidos').addEventListener('change', ajustarAoSentido);
campos.nome.addEventListener('input', mostrarHotelDaRooming);

document.querySelector('#botao-cancelar').addEventListener('click', () => janela.close());

/*
  Primeiro o banco confirma, depois a janela fecha: se a
  internet cair, nada do que foi digitado se perde.
*/
formPassageiro.addEventListener('submit', async (e) => {
  e.preventDefault();
  const lido = {};
  Object.keys(PASSAGEIRO_VAZIO).forEach((chave) => { lido[chave] = campos[chave].value; });
  ['data', 'horario', 'transfer'].forEach((chave) => { lido[chave] = lido[chave] || null; });
  const dados = padronizarPassageiro(lido);

  erroPassageiro.textContent = dados.nome ? '' : 'Digite o nome do passageiro.';
  if (!dados.nome) return;

  botaoSalvar.disabled = true;         // evita salvar duas vezes
  avisar('salvando');
  try {
    await atualizarNaMalha(editando, dados);
    avisar('salvo');
    janela.close();
    await recarregar();
  } catch (falha) {
    erroPassageiro.textContent = falha.message;
  } finally {
    botaoSalvar.disabled = false;      // "finally" roda dando certo ou errado
  }
});


/* ------------------------------------------------------------
   9. INÍCIO
   ------------------------------------------------------------ */
function esconderMalha(seletorDoAviso) {
  document.querySelector(seletorDoAviso).hidden = false;
  document.querySelector('#secao-malha').hidden = true;
}

async function iniciar() {
  await exigirLogin();

  // Busca o evento e confere se esta malha é mesmo dele
  evento = await carregarEvento(idEvento);
  const servicos = evento ? await carregarServicosDoEvento(idEvento) : [];
  servico = servicos.find((s) => s.id === idMalha && s.tipo === 'malha') || null;
  if (!servico) {
    esconderMalha('#malha-nao-encontrada');
    document.querySelector('#malha-topo').hidden = true;
    return;
  }

  mostrarTopo();
  try {
    passageiros = await carregarMalha(servico.id);
  } catch (falha) {
    document.querySelector('#malha-erro').textContent = falha.message;
    esconderMalha('#malha-erro');
    return;
  }

  try {
    opcoesDoEvento = await carregarOpcoesDoEvento(idEvento);
  } catch {
    // o aviso de erro já apareceu; a malha abre com o que está em uso
  }

  // Sem as roomings, a malha ainda abre, com os hotéis digitados
  try {
    lerHoteisDasRoomings(await carregarRoomings(
      servicos.filter((s) => s.tipo === 'rooming').map((s) => s.id)));
  } catch {
    // o aviso de erro já apareceu
  }
  mostrarTudo();
}

iniciar();
