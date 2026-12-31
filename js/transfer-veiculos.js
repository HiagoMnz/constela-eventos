/* ============================================================
   CONSTELA EVENTOS — Janelas da Lista de transfer
   ------------------------------------------------------------
   1. Tipos de veículo: nome e quantidade de lugares. Cada evento
      cria os seus, nada vem pronto.
   2. Veículo: criar, editar e excluir. Criado a partir de pessoas
      marcadas, já vem com data, horário e tipo sugeridos.
   Usa funções e variáveis do transfer.js, carregado antes dele.
   ============================================================ */


/* ------------------------------------------------------------
   1. TIPOS DE VEÍCULO
   ------------------------------------------------------------ */
const janelaTipos = document.querySelector('#janela-tipos');
const erroTipos = document.querySelector('#erro-tipos');
const novoTipoNome = document.querySelector('#novo-tipo-nome');
const novoTipoLugares = document.querySelector('#novo-tipo-lugares');

// Lê e confere; devolve null (e mostra o erro) se faltar algo
function lerTipo(campoNome, campoLugares, idAtual = null) {
  const nome = campoNome.value.trim().replace(/\s+/g, ' ');
  const lugares = Number(campoLugares.value);
  const repetido = tipos.some((t) => t.id !== idAtual && normalizarTexto(t.nome) === normalizarTexto(nome));
  erroTipos.textContent = '';
  if (!nome) erroTipos.textContent = 'Digite o nome do tipo de veículo.';
  else if (repetido) erroTipos.textContent = `"${nome}" já está na lista.`;
  else if (!Number.isInteger(lugares) || lugares < 1 || lugares > 999) {
    erroTipos.textContent = `Digite quantos lugares tem: ${nome}.`;
  }
  return erroTipos.textContent ? null : { nome, lugares };
}

// Grava e recarrega. Enquanto grava, a janela fica travada
async function gravarTipos(gravacao) {
  const travar = document.querySelector('#tipos-campos');
  travar.disabled = true;
  avisar('salvando');
  let certo = false;
  try {
    await gravacao();
    await recarregar();
    avisar('salvo');
    certo = true;
  } catch (falha) {
    erroTipos.textContent = falha.message;
  }
  travar.disabled = false;
  mostrarTipos();
  // A janela do veículo pode estar aberta atrás. Enquanto a pessoa não
  // escolher um tipo, vale a sugestão, agora com os tipos novos
  montarOpcoesDeTipo(veiculoEditando || escolheuTipo ? undefined : sugerirVeiculo(pessoasParaColocar).tipo_id);
  return certo;
}

function mostrarTipos() {
  const linhas = tipos.map((tipo) => {
    const linha = criar('li', 'opcoes__linha');
    const nome = criar('input', 'janela__campo janela__campo--normal');
    nome.value = tipo.nome;
    nome.maxLength = 30;
    nome.autocomplete = 'off';
    nome.setAttribute('aria-label', `Nome de ${tipo.nome}`);
    const lugares = criar('input', 'janela__campo janela__campo--normal transfer-lugares');
    Object.assign(lugares, { type: 'number', min: 1, max: 999, value: tipo.lugares });
    lugares.setAttribute('aria-label', `Lugares de ${tipo.nome}`);
    // "change" = terminou de editar (Enter ou clicou fora)
    [nome, lugares].forEach((campo) => campo.addEventListener('change', () => {
      const dados = lerTipo(nome, lugares, tipo.id);
      if (dados) gravarTipos(() => salvarTipoDeVeiculo(servico.id, tipo.id, dados));
    }));

    const usos = veiculos.filter((v) => v.tipo_id === tipo.id).length;
    const lixeira = criarBotaoIcone(ICONE_EXCLUIR, `Excluir o tipo ${tipo.nome}`, 'botao-icone--perigo',
      () => gravarTipos(() => excluirTipoDeVeiculo(tipo.id)));
    if (usos > 0) {
      lixeira.disabled = true;
      lixeira.title = 'Em uso: exclua ou troque o tipo dos veículos antes.';
    }
    linha.append(nome, lugares, criar('span', 'opcoes__uso', `lugares · ${plural(usos, 'veículo', 'veículos')}`), lixeira);
    return linha;
  });
  document.querySelector('#lista-tipos').replaceChildren(...(linhas.length > 0 ? linhas
    : [criar('li', 'janela__dica', 'Nenhum tipo ainda. Crie os que este evento vai usar.')]));
}

async function adicionarTipo() {
  const dados = lerTipo(novoTipoNome, novoTipoLugares);
  if (!dados) return;
  if (await gravarTipos(() => salvarTipoDeVeiculo(servico.id, null, dados))) {
    novoTipoNome.value = '';
    novoTipoLugares.value = '';
  }
  novoTipoNome.focus();
}

function abrirTipos() {
  erroTipos.textContent = '';
  mostrarTipos();
  janelaTipos.showModal();
  novoTipoNome.focus();
}

document.querySelector('#adicionar-tipo').addEventListener('click', adicionarTipo);
document.querySelector('#botao-tipos').addEventListener('click', abrirTipos);
document.querySelector('#veiculo-tipos').addEventListener('click', abrirTipos);
// Enter grava o campo, em vez de fechar a janela
janelaTipos.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
  e.preventDefault();
  if (e.target === novoTipoNome || e.target === novoTipoLugares) adicionarTipo();
  else e.target.blur();
});


/* ------------------------------------------------------------
   2. VEÍCULO
   ------------------------------------------------------------ */
const janelaVeiculo = document.querySelector('#janela-veiculo');
const formVeiculo = document.querySelector('#form-veiculo');
const erroVeiculo = document.querySelector('#erro-veiculo');
const camposVeiculo = formVeiculo.elements;
const CAMPOS_DO_VEICULO = ['nome', 'data', 'horario', 'ponto_encontro', 'motorista', 'telefone', 'placa', 'observacao'];

let veiculoEditando = null;            // null = veículo novo
let pessoasParaColocar = [];           // quem entra no veículo novo
let escolheuTipo = false;

function montarOpcoesDeTipo(escolhido = camposVeiculo.tipo_id.value) {
  const campo = camposVeiculo.tipo_id;
  campo.replaceChildren(...tipos.map((t) => new Option(`${t.nome} (${plural(t.lugares, 'lugar', 'lugares')})`, t.id)));
  if (tipos.length === 0) campo.appendChild(new Option('Nenhum tipo criado', ''));
  campo.value = tipos.some((t) => t.id === escolhido) ? escolhido : campo.options[0].value;
}

/*
  O que dá para preencher a partir das pessoas marcadas:
    chegada → sai no horário do último voo
    saída   → no horário de transfer da malha, se tiver
    tipo    → o menor em que todos cabem (ou o maior que existir)
*/
function sugerirVeiculo(pessoas) {
  const tamanhos = [...tipos].sort((a, b) => a.lugares - b.lugares);
  const tipo = tamanhos.find((t) => t.lugares >= pessoas.length) || tamanhos[tamanhos.length - 1];
  const sugestao = { tipo_id: tipo ? tipo.id : '' };
  const comData = pessoas.filter((p) => p.data).sort(porHorario);
  if (comData.length === 0) return sugestao;
  if (sentidoAtual() === 'in') {
    // Quem está sem horário iria para o fim da ordem: não serve de último voo
    const comHorario = comData.filter((p) => p.horario);
    const ultimo = comHorario[comHorario.length - 1] || comData[0];
    return { ...sugestao, data: ultimo.data, horario: ultimo.horario };
  }
  const transfers = comData.map((p) => p.transfer).filter(Boolean).sort();
  const hoteis = new Set(pessoas.map((p) => hotelDoPassageiro(p).nome));
  return { ...sugestao, data: comData[0].data, horario: transfers[0], ponto_encontro: hoteis.size === 1 ? [...hoteis][0] : '' };
}

function abrirVeiculo(veiculo, pessoas = []) {
  veiculoEditando = veiculo;
  pessoasParaColocar = pessoas;
  escolheuTipo = false;
  const inicial = veiculo || sugerirVeiculo(pessoas);
  CAMPOS_DO_VEICULO.forEach((campo) => { camposVeiculo[campo].value = inicial[campo] || ''; });
  montarOpcoesDeTipo(inicial.tipo_id);

  document.querySelector('#janela-veiculo-titulo').textContent = veiculo ? `Editar ${veiculo.nome}`
    : `Novo veículo · ${SENTIDOS[sentidoAtual()].rotulo}`;
  const dica = document.querySelector('#veiculo-dica');
  dica.hidden = pessoas.length === 0;
  dica.textContent = `Ao salvar, ${pessoas.length === 1 ? `${pessoas[0].nome} entra` : `as ${pessoas.length} pessoas marcadas entram`} neste veículo.`;
  erroVeiculo.textContent = '';
  janelaVeiculo.showModal();
  // Primeiro veículo do evento: sem tipo não dá para criar
  if (tipos.length === 0) abrirTipos();
}

// 'Van' → 'Van 1', ou o próximo número livre neste sentido
function nomeAutomatico(tipo) {
  const usados = new Set(veiculosDoSentido().filter((v) => v !== veiculoEditando).map((v) => normalizarTexto(v.nome)));
  let numero = 1;
  while (usados.has(normalizarTexto(`${tipo.nome} ${numero}`))) numero++;
  return `${tipo.nome} ${numero}`;
}

formVeiculo.addEventListener('submit', async (e) => {
  e.preventDefault();
  const tipo = tipos.find((t) => t.id === camposVeiculo.tipo_id.value);
  erroVeiculo.textContent = tipo ? '' : 'Crie um tipo de veículo primeiro, com a quantidade de lugares.';
  if (!tipo) return;

  const dados = { tipo_id: tipo.id };
  CAMPOS_DO_VEICULO.forEach((campo) => { dados[campo] = camposVeiculo[campo].value.trim(); });
  dados.nome = dados.nome || nomeAutomatico(tipo);
  dados.placa = dados.placa.toUpperCase();
  dados.data = dados.data || null;
  dados.horario = dados.horario || null;
  if (!veiculoEditando) dados.sentido = sentidoAtual();

  const salvar = document.querySelector('#veiculo-salvar');
  salvar.disabled = true;              // evita criar dois
  avisar('salvando');
  try {
    const id = await salvarVeiculo(servico.id, veiculoEditando, dados);
    janelaVeiculo.close();
    // Se esta parte falhar, o veículo já existe: as pessoas continuam
    // marcadas, e é só colocar de novo
    if (pessoasParaColocar.length === 0 || !await colocar(pessoasParaColocar.map((p) => p.id), id)) {
      const falhou = pessoasParaColocar.length > 0;
      await recarregar();
      if (!falhou) avisar('salvo');
    }
  } catch (falha) {
    erroVeiculo.textContent = falha.message;
  } finally {
    salvar.disabled = false;
  }
});

camposVeiculo.tipo_id.addEventListener('change', () => { escolheuTipo = true; });
document.querySelector('#veiculo-cancelar').addEventListener('click', () => janelaVeiculo.close());
document.querySelector('#botao-veiculo').addEventListener('click', () => abrirVeiculo(null));

async function apagarVeiculo(veiculo) {
  const total = pessoasDoVeiculo(veiculo).length;
  const aviso = total > 0 ? `\n\n${plural(total, 'pessoa volta', 'pessoas voltam')} a ficar sem veículo.` : '';
  if (!confirm(`Excluir ${veiculo.nome}?${aviso}`)) return;
  avisar('salvando');
  try {
    await excluirVeiculo(veiculo.id);
    await recarregar();
    avisar('salvo');
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
}
