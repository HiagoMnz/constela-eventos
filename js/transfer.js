/* ============================================================
   CONSTELA EVENTOS — Lista de transfer (página transfer.html)
   ------------------------------------------------------------
   As pessoas são as da Malha Aérea. Aqui só se guarda em qual
   veículo cada uma vai (transfer_id). A tabela tem dois tipos de
   bloco:
     - sem veículo: pessoas com voos próximos, no mesmo aeroporto
     - um bloco para cada veículo, com a lotação

   1. Qual malha abrir?
   2. Dados e funções de apoio
   3. Filtros
   4. Montar os blocos
   5. A tabela
   6. Colocar pessoas nos veículos
   7. Início
   As janelas de tipo e de veículo ficam em transfer-veiculos.js;
   o que sai na prévia, no PDF e no Excel, em transfer-exportar.js.
   O hotel de cada pessoa vem do malha-comum.js.
   ============================================================ */


/* ------------------------------------------------------------
   1. QUAL MALHA?
   ------------------------------------------------------------ */
const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('evento');
const idMalha = parametros.get('malha');

let evento = null;
let servico = null;        // o cartão da malha
let passageiros = [];      // as linhas da malha, com transfer_id
let tipos = [];            // [{ id, nome, lugares }]
let veiculos = [];         // ver COLUNAS_VEICULO, no dados.js


/* ------------------------------------------------------------
   2. DADOS E FUNÇÕES DE APOIO
   ------------------------------------------------------------ */
const SENTIDOS = {
  in:  { rotulo: 'Chegadas', cidade: 'Origem',  horario: 'Chegada do voo' },
  out: { rotulo: 'Saídas',   cidade: 'Destino', horario: 'Saída do voo' },
};

function sentidoAtual() {
  return document.querySelector('input[name="sentido-lista"]:checked').value;
}

const pessoasDoSentido = () => passageiros.filter((p) => p.sentido === sentidoAtual());

// Em ordem de saída; os sem horário ficam no fim
const veiculosDoSentido = (sentido = sentidoAtual()) => veiculos
  .filter((v) => v.sentido === sentido)
  .sort((a, b) => comparar(quando(a), quando(b)) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));

const tipoDoVeiculo = (veiculo) => tipos.find((t) => t.id === veiculo.tipo_id) || { nome: '', lugares: 0 };
const pessoasDoVeiculo = (veiculo) => passageiros.filter((p) => p.transfer_id === veiculo.id);

// '24/02 10:30' (ou o que existir)
function textoDoHorario({ data, horario }) {
  return [data && formatarData(data).slice(0, 5), horario].filter(Boolean).join(' ');
}

// { texto: '8 de 15 lugares', passou: false }
function lotacao(veiculo) {
  const { lugares } = tipoDoVeiculo(veiculo);
  const total = pessoasDoVeiculo(veiculo).length;
  const sobra = total - lugares;
  return {
    texto: `${total} de ${plural(lugares, 'lugar', 'lugares')}${sobra > 0 ? ` · ${sobra} a mais` : ''}`,
    passou: sobra > 0,
  };
}

/*
  O horário do veículo combina com o voo da pessoa? Devolve o
  problema, ou ''. É só um aviso: nada é bloqueado.
*/
function problemaDoHorario(p, veiculo) {
  if (!veiculo.data || !p.data) return '';
  // Sem um dos horários, só dá para comparar os dias
  const comHora = Boolean(veiculo.horario && p.horario);
  const momento = (x) => new Date(`${x.data}T${comHora ? x.horario : '00:00'}`).getTime();
  // Na chegada, o veículo sai depois do voo; na saída, antes
  const folga = p.sentido === 'in' ? momento(veiculo) - momento(p) : momento(p) - momento(veiculo);
  if (folga < 0) return p.sentido === 'in' ? 'Sai antes de o voo chegar' : 'Sai depois do voo';
  if (folga > UM_DIA / 2 && (comHora || folga > UM_DIA)) return 'Horário longe do voo';
  if (p.transfer && veiculo.horario && p.transfer !== veiculo.horario) return `Na malha, o transfer está às ${p.transfer}`;
  return '';
}

function mostrarTopo() {
  const codigo = formatarCodigo(evento);
  const pessoas = pessoasDoSentido();
  const com = pessoas.filter((p) => p.transfer_id).length;
  document.title = `Lista de transfer - ${codigo} | Constela Eventos`;
  document.querySelector('#transfer-evento').textContent = `${codigo} · ${evento.cliente} · ${evento.nome}`;
  document.querySelector('#transfer-data').textContent = formatarData(evento.data);
  document.querySelector('#transfer-rotulo-pessoas').textContent = SENTIDOS[sentidoAtual()].rotulo;
  document.querySelector('#transfer-pessoas').textContent = pessoas.length;
  document.querySelector('#transfer-com').textContent = com;
  document.querySelector('#transfer-sem').textContent = pessoas.length - com;
  document.querySelector('#transfer-veiculos').textContent = veiculosDoSentido().length;
}


/* ------------------------------------------------------------
   3. FILTROS
   Os nomes LISTA, campoBusca e janelas são os que o
   lista-exportar.js espera encontrar.
   ------------------------------------------------------------ */
const SEM_VEICULO = 'sem';
const LISTA = {
  filtros: [
    { seletor: '#filtro-veiculo', valor: (p) => p.transfer_id || SEM_VEICULO },
    { seletor: '#filtro-data', valor: (p) => p.data || '', rotulo: formatarData },
    { seletor: '#filtro-aeroporto', valor: (p) => normalizarTexto(p.aeroporto), rotulo: (_, p) => p.aeroporto },
    { seletor: '#filtro-hotel', valor: (p) => normalizarTexto(hotelDoPassageiro(p).nome), rotulo: (_, p) => hotelDoPassageiro(p).nome },
  ],
};
const campoBusca = document.querySelector('#campo-busca');
const camposDeFiltro = LISTA.filtros.map(({ seletor }) => document.querySelector(seletor));
const campoVeiculo = document.querySelector('#filtro-veiculo');
const campoJanela = document.querySelector('#juntar-janela');
const campoHoteis = document.querySelector('#juntar-hotel');
const botaoLimpar = document.querySelector('#limpar-filtros');

function trocarOpcoes(campo, opcoes) {
  const escolhido = campo.value;
  while (campo.options.length > 1) campo.remove(1);      // mantém o "Todos"
  opcoes.forEach(([valor, texto]) => campo.appendChild(new Option(texto, valor)));
  campo.value = opcoes.some(([valor]) => valor === escolhido) ? escolhido : '';
}

function montarFiltros() {
  LISTA.filtros.forEach(({ valor, rotulo }, i) => {
    if (camposDeFiltro[i] === campoVeiculo) {
      trocarOpcoes(campoVeiculo, [[SEM_VEICULO, 'Sem veículo'], ...veiculosDoSentido().map((v) => [v.id, v.nome])]);
      return;
    }
    const opcoes = new Map();
    pessoasDoSentido().forEach((p) => {
      const chave = valor(p);
      if (chave && !opcoes.has(chave)) opcoes.set(chave, rotulo(chave, p));
    });
    trocarOpcoes(camposDeFiltro[i], [...opcoes].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')));
  });
}

function filtrar() {
  const busca = chaveDoNome(campoBusca.value);
  return pessoasDoSentido().filter((p) => (
    (!busca || chaveDoNome(`${p.nome} ${p.companhia} ${p.voo} ${p.cidade}`).includes(busca))
    && LISTA.filtros.every(({ valor }, i) => !camposDeFiltro[i].value || valor(p) === camposDeFiltro[i].value)
  ));
}


/* ------------------------------------------------------------
   4. MONTAR OS BLOCOS
   Cada bloco: { veiculo (ou null), titulo, pessoas }
   ------------------------------------------------------------ */
const emMinutos = (horario) => Number(horario.slice(0, 2)) * 60 + Number(horario.slice(3, 5));
const porHorario = (a, b) => comparar(quando(a), quando(b)) || comparar(a.nome, b.nome);

/*
  Junta quem chega (ou sai) no mesmo dia, no mesmo aeroporto e em
  horários próximos. A janela conta a partir do PRIMEIRO voo do
  bloco: com 1 hora, 10:00 e 11:00 ficam juntos; 11:10 abre outro.
*/
function juntarSemVeiculo(pessoas) {
  const janela = Number(campoJanela.value);
  const blocos = [];
  const abertos = new Map();           // dia + aeroporto (+ hotel) → último bloco
  [...pessoas].sort(porHorario).forEach((p) => {
    const hotel = campoHoteis.value ? hotelDoPassageiro(p).nome || 'Hotel a confirmar' : '';
    const chave = [p.data, p.horario ? '' : 'sem', normalizarTexto(p.aeroporto), normalizarTexto(hotel)].join('|');
    let bloco = abertos.get(chave);
    const cabe = bloco && (!p.horario || emMinutos(p.horario) - emMinutos(bloco.pessoas[0].horario) <= janela);
    if (!cabe) {
      bloco = { veiculo: null, hotel, pessoas: [] };
      abertos.set(chave, bloco);
      blocos.push(bloco);
    }
    bloco.pessoas.push(p);
  });
  blocos.forEach((bloco) => {
    const primeiro = bloco.pessoas[0];
    const ultimo = bloco.pessoas[bloco.pessoas.length - 1];
    let horas = 'horário a confirmar';
    if (primeiro.horario) {
      horas = primeiro.horario === ultimo.horario ? primeiro.horario : `${primeiro.horario} a ${ultimo.horario}`;
    }
    bloco.titulo = ['Sem veículo', primeiro.data ? formatarData(primeiro.data) : 'data a confirmar', horas,
      primeiro.aeroporto || 'aeroporto a confirmar', bloco.hotel].filter(Boolean).join(' · ');
  });
  return blocos;
}

function montarBlocos() {
  const pessoas = filtrar();
  // Veículo ainda vazio aparece, a não ser que um filtro de pessoa esteja ligado
  const filtraPessoas = campoBusca.value.trim() !== ''
    || camposDeFiltro.some((campo) => campo !== campoVeiculo && campo.value);
  const deVeiculos = veiculosDoSentido()
    .filter((v) => !campoVeiculo.value || campoVeiculo.value === v.id)
    .map((veiculo) => ({
      veiculo,
      titulo: veiculo.nome,
      pessoas: pessoas.filter((p) => p.transfer_id === veiculo.id).sort(porHorario),
    }))
    .filter((bloco) => bloco.pessoas.length > 0 || !filtraPessoas);
  return [...juntarSemVeiculo(pessoas.filter((p) => !p.transfer_id)), ...deVeiculos];
}

// "Hotel A 12 · Hotel B 3": quantos vão para cada hotel
function totaisPorHotel(pessoas) {
  const totais = new Map();
  pessoas.forEach((p) => {
    const nome = hotelDoPassageiro(p).nome || 'Hotel a confirmar';
    const chave = normalizarTexto(nome);
    totais.set(chave, { nome, total: (totais.get(chave)?.total || 0) + 1 });
  });
  return [...totais.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(({ nome, total }) => `${nome} ${total}`).join(' · ');
}

// "Sai 24/02 14:30 · Encontro: portão B · João (21 9...)"
function detalhesDoVeiculo(v) {
  const motorista = [v.motorista, v.telefone].filter(Boolean).join(' ');
  return [
    textoDoHorario(v) ? `Sai ${textoDoHorario(v)}` : 'Horário de saída a definir',
    v.ponto_encontro && `Encontro: ${v.ponto_encontro}`,
    motorista ? `Motorista: ${motorista}` : 'Motorista a definir',
    v.placa && `Placa ${v.placa}`,
    v.observacao,
  ].filter(Boolean).join(' · ');
}


/* ------------------------------------------------------------
   5. A TABELA
   ------------------------------------------------------------ */
const cabecalhoTabela = document.querySelector('#transfer-cabecalho');
const corpoTabela = document.querySelector('#transfer-corpo');
const marcados = new Set();            // ids das pessoas marcadas

function mostrarTudo() {
  mostrarTopo();
  montarFiltros();
  mostrarLista();
}

function colunasDaTela() {
  const sentido = SENTIDOS[sentidoAtual()];
  const temGrupo = pessoasDoSentido().some((p) => p.grupo);
  return ['Nome', 'Veículo', sentido.horario, 'Voo', sentido.cidade, 'Aeroporto', 'Hotel', ...(temGrupo ? ['Grupo'] : [])];
}

function mostrarLista() {
  const blocos = montarBlocos();
  const visiveis = blocos.flatMap((b) => b.pessoas);
  // Só fica marcado quem está na tela: nada muda sem a pessoa ver
  const idsVisiveis = new Set(visiveis.map((p) => p.id));
  [...marcados].filter((id) => !idsVisiveis.has(id)).forEach((id) => marcados.delete(id));

  const colunas = colunasDaTela();
  const titulos = criar('tr');
  colunas.forEach((titulo) => {
    const th = criar('th', 'tabela-transfer__titulo', titulo);
    th.scope = 'col';
    titulos.appendChild(th);
  });
  cabecalhoTabela.replaceChildren(titulos);

  const fragmento = document.createDocumentFragment();
  blocos.forEach((bloco) => {
    fragmento.appendChild(criarTituloDoBloco(bloco, colunas.length));
    bloco.pessoas.forEach((p) => fragmento.appendChild(criarLinha(p, bloco.veiculo, colunas.length > 7)));
  });
  corpoTabela.replaceChildren(fragmento);

  const total = pessoasDoSentido().length;
  camposDeFiltro.forEach((campo) => campo.classList.toggle('filtros__campo--ativo', campo.value !== ''));
  botaoLimpar.hidden = !campoBusca.value && camposDeFiltro.every((campo) => !campo.value);
  document.querySelector('#transfer-contador').textContent = visiveis.length === total
    ? plural(total, 'pessoa', 'pessoas') : `${visiveis.length} de ${plural(total, 'pessoa', 'pessoas')}`;
  const vazia = document.querySelector('#transfer-vazia');
  vazia.hidden = blocos.length > 0;
  vazia.textContent = total > 0 ? 'Ninguém com esses filtros.'
    : `Nenhuma ${sentidoAtual() === 'in' ? 'chegada' : 'saída'} na Malha Aérea ainda. Adicione os passageiros lá e eles aparecem aqui.`;
  document.querySelector('#transfer-tabela').hidden = blocos.length === 0;
  document.querySelectorAll('#botao-previa, #botao-exportar, #botao-excel').forEach((botao) => {
    botao.disabled = blocos.length === 0;
  });
  mostrarMarcados();
}

function criarTituloDoBloco(bloco, larguraEmColunas) {
  const { veiculo, pessoas } = bloco;
  const linha = criar('tr', `tabela-malha__bloco ${veiculo ? 'tabela-transfer__veiculo' : ''}`.trim());
  const celula = criar('th');
  celula.colSpan = larguraEmColunas;
  celula.scope = 'rowgroup';
  const conteudo = criar('div', 'tabela-transfer__bloco');

  if (pessoas.length > 0) {
    const caixa = criar('input', 'tabela-transfer__marcar');
    caixa.type = 'checkbox';
    caixa.setAttribute('aria-label', `Marcar todos: ${bloco.titulo}`);
    caixa.addEventListener('change', () => {
      pessoas.forEach((p) => (caixa.checked ? marcados.add(p.id) : marcados.delete(p.id)));
      mostrarMarcados();
    });
    // Para acertar o quadradinho quando as pessoas mudam uma a uma
    caixa.dataset.bloco = pessoas.map((p) => p.id).join(' ');
    conteudo.appendChild(caixa);
  }

  const textos = criar('div', 'tabela-transfer__textos');
  textos.appendChild(criar('span', '', bloco.titulo));
  if (veiculo) {
    const { texto, passou } = lotacao(veiculo);
    textos.append(
      criar('span', `etiqueta ${passou ? 'tabela-transfer__lotado' : ''}`.trim(), texto),
      criar('span', 'tabela-malha__hoteis', `${tipoDoVeiculo(veiculo).nome} · ${detalhesDoVeiculo(veiculo)}`),
    );
  } else {
    textos.appendChild(criar('span', 'etiqueta etiqueta--suave', plural(pessoas.length, 'pessoa', 'pessoas')));
  }
  if (pessoas.length > 0) textos.appendChild(criar('span', 'tabela-malha__hoteis', totaisPorHotel(pessoas)));
  conteudo.appendChild(textos);

  if (veiculo) {
    conteudo.append(
      criarBotaoIcone(ICONE_EDITAR, `Editar ${veiculo.nome}`, '', () => abrirVeiculo(veiculo)),
      criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${veiculo.nome}`, 'botao-icone--perigo', () => apagarVeiculo(veiculo)),
    );
  }
  celula.appendChild(conteudo);
  linha.appendChild(celula);
  return linha;
}

function criarLinha(p, veiculo, comGrupo) {
  const linha = criar('tr');

  // O nome é o rótulo do quadradinho: clicar nele também marca
  const nome = criar('th', 'tabela-malha__nome');
  nome.scope = 'row';
  const rotulo = criar('label', 'tabela-transfer__pessoa');
  const caixa = criar('input', 'tabela-transfer__marcar');
  caixa.type = 'checkbox';
  caixa.dataset.pessoa = p.id;
  caixa.addEventListener('change', () => {
    if (caixa.checked) marcados.add(p.id);
    else marcados.delete(p.id);
    mostrarMarcados();
  });
  rotulo.append(caixa, criar('span', '', p.nome));
  nome.appendChild(rotulo);

  const escolha = criar('select', 'tabela-transfer__escolha');
  escolha.dataset.escolha = p.id;
  escolha.setAttribute('aria-label', `Veículo de ${p.nome}`);
  escolha.append(new Option(veiculo ? 'Tirar do veículo' : 'Escolha...', ''),
    ...veiculosPara(p).map((v) => new Option(`${v.nome}${textoDoHorario(v) ? ` · ${textoDoHorario(v)}` : ''}`, v.id)),
    new Option('+ Novo veículo...', 'novo'));
  escolha.value = p.transfer_id || '';
  escolha.addEventListener('change', async () => {
    const destino = escolha.value;
    escolha.value = p.transfer_id || '';         // só muda na tela depois do banco
    if (destino === 'novo') abrirVeiculo(null, [p]);
    else await colocar([p.id], destino || null);
  });
  const celulaDaEscolha = criar('td');
  celulaDaEscolha.appendChild(escolha);
  const problema = veiculo ? problemaDoHorario(p, veiculo) : '';
  if (problema) celulaDaEscolha.appendChild(criar('span', 'tabela-transfer__problema', problema));

  const horario = criar('td', 'tabela-malha__fixo');
  horario.append(criar('strong', '', p.horario || '--:--'), ` ${p.data ? formatarData(p.data).slice(0, 5) : 'sem data'}`);
  const hotel = hotelDoPassageiro(p).nome;
  const semVoo = aConfirmar(p.voo);

  linha.append(nome, celulaDaEscolha, horario,
    criar('td', semVoo ? 'texto-alerta' : 'tabela-malha__fixo', semVoo ? 'A confirmar' : `${p.companhia} ${p.voo}`.trim()),
    criar('td', '', p.cidade), criar('td', '', p.aeroporto),
    criar('td', hotel ? '' : 'texto-alerta', hotel || 'A confirmar'));
  if (comGrupo) linha.appendChild(criar('td', '', p.grupo));
  return linha;
}

/*
  Os veículos que fazem sentido para a pessoa: do dia do voo, da
  véspera ou do dia seguinte (voo de madrugada). Os sem data e o
  veículo atual aparecem sempre.
*/
function veiculosPara(p) {
  return veiculosDoSentido(p.sentido).filter((v) => !v.data || !p.data || v.id === p.transfer_id
    || Math.abs(paraData(v.data) - paraData(p.data)) < 1.5 * UM_DIA);
}


/* ------------------------------------------------------------
   6. COLOCAR PESSOAS NOS VEÍCULOS
   ------------------------------------------------------------ */
const barraMarcados = document.querySelector('#transfer-marcados');
const destinoMarcados = document.querySelector('#marcados-destino');
const botaoColocar = document.querySelector('#marcados-colocar');

function mostrarMarcados() {
  corpoTabela.querySelectorAll('[data-pessoa]').forEach((caixa) => { caixa.checked = marcados.has(caixa.dataset.pessoa); });
  corpoTabela.querySelectorAll('[data-bloco]').forEach((caixa) => {
    const ids = caixa.dataset.bloco.split(' ');
    const quantos = ids.filter((id) => marcados.has(id)).length;
    caixa.checked = quantos === ids.length;
    caixa.indeterminate = quantos > 0 && quantos < ids.length;    // o tracinho
  });
  barraMarcados.hidden = marcados.size === 0;
  document.querySelector('#marcados-total').textContent = plural(marcados.size, 'marcado', 'marcados');

  const escolhido = destinoMarcados.value;
  const opcoes = veiculosDoSentido().map((v) => new Option(
    [v.nome, textoDoHorario(v), lotacao(v).texto].filter(Boolean).join(' · '), v.id));
  destinoMarcados.replaceChildren(new Option('+ Novo veículo', 'novo'), ...opcoes, new Option('Tirar do veículo', 'tirar'));
  if ([...destinoMarcados.options].some((o) => o.value === escolhido)) destinoMarcados.value = escolhido;
}

/*
  Busca tudo de novo: a lotação conta também o que os outros da
  equipe acabaram de marcar.
*/
async function recarregar() {
  ({ tipos, veiculos, passageiros } = await carregarTransfer(servico.id));
  mostrarTudo();
}

// Devolve true se deu certo. O aviso de erro sai do tratarErro (sessao.js)
async function colocar(ids, idVeiculo) {
  avisar('salvando');
  corpoTabela.inert = true;            // sem cliques enquanto grava
  botaoColocar.disabled = true;
  try {
    await colocarNoVeiculo(ids, idVeiculo);
    ids.forEach((id) => marcados.delete(id));
    await recarregar();
    avisar('salvo');
    // A tabela foi refeita: o foco do teclado volta para a pessoa
    if (ids.length === 1) corpoTabela.querySelector(`[data-escolha="${ids[0]}"]`)?.focus({ preventScroll: true });
    return true;
  } catch {
    return false;
  } finally {
    corpoTabela.inert = false;
    botaoColocar.disabled = false;
  }
}

botaoColocar.addEventListener('click', () => {
  const destino = destinoMarcados.value;
  if (destino === 'novo') abrirVeiculo(null, passageiros.filter((p) => marcados.has(p.id)));
  else colocar([...marcados], destino === 'tirar' ? null : destino);
});
document.querySelector('#marcados-limpar').addEventListener('click', () => {
  marcados.clear();
  mostrarMarcados();
});

let esperaDaBusca = null;
campoBusca.addEventListener('input', () => {
  clearTimeout(esperaDaBusca);
  esperaDaBusca = setTimeout(mostrarLista, 200);
});
[...camposDeFiltro, campoJanela, campoHoteis].forEach((campo) => campo.addEventListener('change', mostrarLista));
document.querySelector('#sentidos').addEventListener('change', () => {
  marcados.clear();
  mostrarTudo();
});
botaoLimpar.addEventListener('click', () => {
  campoBusca.value = '';
  camposDeFiltro.forEach((campo) => { campo.value = ''; });
  mostrarLista();
});


/* ------------------------------------------------------------
   7. INÍCIO
   ------------------------------------------------------------ */
function esconderTransfer(seletorDoAviso) {
  document.querySelector(seletorDoAviso).hidden = false;
  document.querySelector('#secao-transfer').hidden = true;
  document.querySelector('.rooming-topo__acoes').hidden = true;
}

async function iniciar() {
  await exigirLogin();
  evento = await carregarEvento(idEvento);
  const servicos = evento ? await carregarServicosDoEvento(idEvento) : [];
  servico = servicos.find((s) => s.id === idMalha && s.tipo === 'malha') || null;
  if (!servico) {
    esconderTransfer('#transfer-nao-encontrada');
    document.querySelector('#transfer-topo').hidden = true;
    return;
  }

  const trilha = document.querySelector('#trilha-evento');
  trilha.textContent = formatarCodigo(evento);
  trilha.href = `evento.html?id=${encodeURIComponent(idEvento)}`;
  const enderecoDaMalha = `malha.html?evento=${encodeURIComponent(idEvento)}&malha=${servico.id}`;
  document.querySelector('#trilha-malha').href = enderecoDaMalha;
  document.querySelector('#botao-voltar').href = enderecoDaMalha;
  mostrarTopo();

  // Sem as roomings, a lista ainda abre, com os hotéis digitados na malha
  try {
    lerHoteisDasRoomings(await carregarRoomings(servicos.filter((s) => s.tipo === 'rooming').map((s) => s.id)));
  } catch {
    // o aviso de erro já apareceu
  }
  try {
    await recarregar();
  } catch (falha) {
    document.querySelector('#transfer-erro').textContent = falha.message;
    esconderTransfer('#transfer-erro');
  }
}

iniciar();
