/* ============================================================
   CONSTELA EVENTOS — Adicionar passageiros na Malha Aérea
   ------------------------------------------------------------
   Feito para digitar rápido: o voo é escrito UMA vez e vale
   para todos os passageiros da lista. Marcando Chegada e Saída,
   cada pessoa entra nas duas de uma só vez.

   1. Os dois voos (chegada e saída)
   2. As linhas de passageiros
   3. Escolher da Rooming List
   4. Teclado e colar
   5. Abrir e salvar

   Usa funções e variáveis do malha.js, carregado antes dele.
   ============================================================ */
const janelaLancar = document.querySelector('#janela-lancar');
const formLancar = document.querySelector('#form-lancar');
const erroLancar = document.querySelector('#erro-lancar');
const linhasLancar = document.querySelector('#lancar-linhas');

/*
  PREENCHIMENTO AUTOMÁTICO
  Coloca as sugestões nos campos, mas só troca o que está vazio
  ou o que NÓS colocamos antes: o que a pessoa digitou fica. Sem
  isso, trocar o nome deixaria os dados de uma pessoa na outra.
    campos  → { grupo: <input>, tipo: <input> }
    memoria → o que preenchemos da última vez
*/
function sugerir(campos, memoria, sugestoes) {
  Object.keys(sugestoes).forEach((chave) => {
    if (campos[chave].value === (memoria[chave] || '')) {
      campos[chave].value = sugestoes[chave] || '';
      memoria[chave] = sugestoes[chave] || '';
    }
  });
}

// Os <input data-campo="..."> de um pedaço da tela, por nome
function lerCampos(area) {
  const achados = {};
  area.querySelectorAll('[data-campo]').forEach((input) => { achados[input.dataset.campo] = input; });
  return achados;
}


/* ------------------------------------------------------------
   1. OS DOIS VOOS
   ------------------------------------------------------------ */
const CAMPOS_DO_VOO = ['companhia', 'cidade', 'aeroporto', 'data', 'horario', 'transfer'];

// As duas letras do começo do voo dizem a companhia
const COMPANHIA_PELO_CODIGO = { LA: 'LATAM', JJ: 'LATAM', G3: 'GOL', AD: 'AZUL' };

const BLOCOS = [...document.querySelectorAll('.lancar__voo')].map((area) => ({
  area,
  sentido: area.dataset.sentido,
  ligar: area.querySelector('[data-ligar]'),
  campos: lerCampos(area),
  memoria: {},
}));

// 'g3 1218' e 'G31218' são o mesmo voo
function chaveDoVoo(voo) {
  return voo.toUpperCase().replace(/\s+/g, '');
}

// Só o voo que está marcado mostra os campos
function ajustarBlocos() {
  BLOCOS.forEach(({ area, ligar, campos: doVoo }) => {
    area.querySelector('.lancar__campos').hidden = !ligar.checked;
    Object.values(doVoo).forEach((campo) => { campo.disabled = !ligar.checked; });
  });
  mostrarAvisos();
  mostrarHospedes();
}

// Voo que já está na malha: traz companhia, cidade, data e horários
function completarVoo({ sentido, campos: doVoo, memoria }) {
  const chave = chaveDoVoo(doVoo.voo.value);
  const iguais = chave
    ? passageiros.filter((p) => p.sentido === sentido && chaveDoVoo(p.voo) === chave) : [];
  // O mesmo número voa em vários dias: prefere o da data escolhida
  const conhecido = iguais.find((p) => p.data === doVoo.data.value) || iguais[0]
    || { companhia: COMPANHIA_PELO_CODIGO[chave.slice(0, 2)] };

  const sugestoes = {};
  CAMPOS_DO_VOO.filter((campo) => doVoo[campo]).forEach((campo) => { sugestoes[campo] = conhecido[campo]; });
  sugerir(doVoo, memoria, sugestoes);
}

BLOCOS.forEach((bloco) => {
  bloco.ligar.addEventListener('change', ajustarBlocos);
  bloco.campos.voo.addEventListener('input', () => completarVoo(bloco));
});

function montarListaDeVoos() {
  BLOCOS.forEach(({ sentido }) => {
    const unicos = new Map();
    passageiros.filter((p) => p.sentido === sentido && !aConfirmar(p.voo)).forEach((p) => {
      unicos.set(chaveDoVoo(p.voo), p);
    });
    document.querySelector(`#lista-voos-${sentido}`).replaceChildren(...[...unicos.values()].map((p) => {
      const opcao = criar('option', '', [p.companhia, p.cidade, p.horario].filter(Boolean).join(' · '));
      opcao.value = p.voo;
      return opcao;
    }));
  });
}


/* ------------------------------------------------------------
   2. AS LINHAS DE PASSAGEIROS
   ------------------------------------------------------------ */
function adicionarLinha(dados = {}) {
  // Quem viaja junto costuma ter o mesmo grupo e tipo: repete os da linha de cima
  const anterior = linhasLancar.lastElementChild ? lerCampos(linhasLancar.lastElementChild) : null;
  const repetir = {
    grupo: dados.grupo || (anterior ? anterior.grupo.value : ''),
    tipo: dados.tipo || (anterior ? anterior.tipo.value : ''),
  };

  const linha = criar('li', 'lancar__linha');
  [
    ['nome', 'Nome completo', 80, 'lista-nomes'],
    ['grupo', 'Grupo', 30, 'lista-grupos'],
    ['tipo', 'Tipo', 30, 'lista-tipos'],
    ['hotel', 'Hotel', 80, 'lista-hoteis'],
  ].forEach(([chave, rotulo, tamanho, lista]) => {
    const maiusculas = chave === 'nome' || chave === 'grupo';
    const input = criar('input', `janela__campo ${maiusculas ? '' : 'janela__campo--normal'}`.trim());
    input.dataset.campo = chave;
    input.maxLength = tamanho;
    input.autocomplete = 'off';
    input.placeholder = rotulo;
    input.setAttribute('aria-label', rotulo);
    if (lista) input.setAttribute('list', lista);
    linha.appendChild(input);
  });

  const daLinha = lerCampos(linha);
  const memoria = {};
  const completar = () => {
    const chave = chaveDoNome(daLinha.nome.value);
    const naMalha = passageiros.find((p) => chaveDoNome(p.nome) === chave) || {};
    const hoteis = [...(hoteisDaRooming.get(chave) || [])];
    const daRooming = hoteis.length === 1;
    sugerir(daLinha, memoria, {
      grupo: naMalha.grupo || repetir.grupo,
      tipo: naMalha.tipo || repetir.tipo,
    });
    // O hotel da Rooming List sempre vence (igual na lista)
    if (daRooming) {
      daLinha.hotel.value = hoteis[0];
      memoria.hotel = hoteis[0];
    } else {
      sugerir(daLinha, memoria, { hotel: aConfirmar(naMalha.hotel) ? '' : naMalha.hotel });
    }
    daLinha.hotel.readOnly = daRooming;
    daLinha.hotel.title = daRooming ? 'Hotel da Rooming List' : '';
  };

  daLinha.nome.value = dados.nome || '';
  daLinha.hotel.value = dados.hotel || '';
  completar();
  daLinha.nome.addEventListener('input', () => { completar(); mostrarAvisos(); });

  linha.appendChild(criarBotaoIcone(ICONE_EXCLUIR, 'Remover da lista', 'botao-icone--perigo', () => {
    linha.remove();
    if (!linhasLancar.children.length) adicionarLinha();
    linhasLancar.lastElementChild.querySelector('input').focus();
    mostrarAvisos();
    mostrarHospedes();
  }));
  linhasLancar.appendChild(linha);
  return linha;
}

// Tira as linhas sem nome (usado antes de juntar várias de uma vez)
function tirarLinhasVazias() {
  [...linhasLancar.children].forEach((linha) => {
    if (!lerCampos(linha).nome.value.trim()) linha.remove();
  });
}

function sentidosLigados() {
  return BLOCOS.filter((b) => b.ligar.checked).map((b) => b.sentido);
}

/*
  Quem já está em cada sentido. Montamos os Sets uma vez a cada
  carga da malha: procurar em um Set é imediato, e percorrer
  milhares de passageiros para cada hóspede travaria a tela.
*/
let quemEsta = { lista: null };
function jaNaMalha(nome) {
  if (quemEsta.lista !== passageiros) {
    quemEsta = { lista: passageiros, in: new Set(), out: new Set() };
    passageiros.forEach((p) => quemEsta[p.sentido].add(chaveDoNome(p.nome)));
  }
  const chave = chaveDoNome(nome);
  return sentidosLigados().filter((sentido) => quemEsta[sentido].has(chave));
}

// Avisa, embaixo da linha, quem já está na malha ou repetiu
function mostrarAvisos() {
  const vistos = new Set();
  [...linhasLancar.children].forEach((linha) => {
    const antigo = linha.querySelector('.lancar__aviso');
    if (antigo) antigo.remove();
    const { nome } = lerCampos(linha);
    const chave = chaveDoNome(nome.value);
    if (!chave) return;

    let texto = jaNaMalha(nome.value).map((s) => `Já está nas ${SENTIDOS[s].rotulo.toLowerCase()}.`).join(' ');
    if (vistos.has(chave)) texto = 'Nome repetido nesta lista.';
    vistos.add(chave);
    if (texto) linha.appendChild(criar('p', 'lancar__aviso texto-alerta', texto));
  });
}

document.querySelector('#lancar-mais').addEventListener('click', () => {
  adicionarLinha().querySelector('input').focus();
});


/* ------------------------------------------------------------
   3. ESCOLHER DA ROOMING LIST
   Mostra só quem falta: não aparece quem já está em todos os
   sentidos marcados, nem quem já está na lista desta janela.
   ------------------------------------------------------------ */
const campoHotelLancar = document.querySelector('#lancar-hotel');
const listaHospedes = document.querySelector('#lancar-hospedes');

function montarHoteis() {
  const hoteis = [...new Set([...hoteisDaRooming.values()].flatMap((h) => [...h]))];
  hoteis.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  campoHotelLancar.replaceChildren(...['', ...hoteis].map((hotel) => {
    const opcao = criar('option', '', hotel || 'Todos os hotéis');
    opcao.value = hotel;
    return opcao;
  }));
  document.querySelector('#lancar-rooming').hidden = hoteis.length === 0;
}

function mostrarHospedes() {
  const ligados = sentidosLigados();
  const naJanela = new Set([...linhasLancar.children].map((l) => chaveDoNome(lerCampos(l).nome.value)));
  const faltam = [...nomesDaRooming]
    .filter(([chave]) => !naJanela.has(chave))
    .filter(([chave]) => !campoHotelLancar.value || hoteisDaRooming.get(chave).has(campoHotelLancar.value))
    .filter(([, nome]) => ligados.length === 0 || jaNaMalha(nome).length < ligados.length)
    .map(([, nome]) => nome)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  listaHospedes.replaceChildren(...faltam.map((nome) => {
    const item = criar('li');
    const rotulo = criar('label');
    const caixa = criar('input');
    caixa.type = 'checkbox';
    caixa.value = nome;
    rotulo.append(caixa, ` ${nome}`);
    item.appendChild(rotulo);
    return item;
  }));
  if (faltam.length === 0) listaHospedes.appendChild(criar('li', '', 'Nenhum hóspede faltando.'));
}

campoHotelLancar.addEventListener('change', mostrarHospedes);

document.querySelector('#lancar-todos').addEventListener('click', () => {
  const caixas = [...listaHospedes.querySelectorAll('input')];
  const marcar = caixas.some((c) => !c.checked);      // todos marcados? então desmarca
  caixas.forEach((c) => { c.checked = marcar; });
});

document.querySelector('#lancar-marcados').addEventListener('click', () => {
  const nomes = [...listaHospedes.querySelectorAll('input:checked')].map((c) => c.value);
  if (nomes.length === 0) return;
  tirarLinhasVazias();
  nomes.forEach((nome) => adicionarLinha({ nome }));
  mostrarAvisos();
  mostrarHospedes();
});


/* ------------------------------------------------------------
   4. TECLADO E COLAR
   Enter no voo       → próximo campo
   Enter no passageiro → próxima linha (cria se for a última)
   Enter sem nome     → botão Salvar
   ------------------------------------------------------------ */
formLancar.addEventListener('keydown', (e) => {
  const campo = e.target;
  if (e.key !== 'Enter' || !campo.dataset.campo) return;    // botões funcionam como sempre
  e.preventDefault();

  const linha = campo.closest('.lancar__linha');
  if (linha) {
    if (!lerCampos(linha).nome.value.trim()) {
      document.querySelector('#lancar-salvar').focus();
      return;
    }
    (linha.nextElementSibling || adicionarLinha()).querySelector('input').focus();
    return;
  }
  const ativos = [...formLancar.querySelectorAll('[data-campo]')].filter((c) => !c.disabled);
  ativos[ativos.indexOf(campo) + 1].focus();
});

/*
  Colar do Excel: cada linha copiada vira um passageiro. Se vierem
  mais colunas (separadas por TAB), a ordem é a da planilha:
  Nome, Grupo, Tipo e Hotel.
*/
linhasLancar.addEventListener('paste', (e) => {
  if (e.target.dataset.campo !== 'nome') return;
  const texto = e.clipboardData.getData('text');
  if (!/[\t\n]/.test(texto.trim())) return;           // um nome só: colar normal
  e.preventDefault();

  if (!e.target.value.trim()) e.target.closest('.lancar__linha').remove();
  texto.split(/\r?\n/).forEach((linha) => {
    const [nome, grupo, tipo, hotel] = linha.split('\t').map((v) => v.trim());
    if (nome && normalizarTexto(nome) !== 'nome') adicionarLinha({ nome, grupo, tipo, hotel });
  });
  if (!linhasLancar.children.length) adicionarLinha();
  linhasLancar.lastElementChild.querySelector('input').focus();
  mostrarAvisos();
  mostrarHospedes();
});


/* ------------------------------------------------------------
   5. ABRIR E SALVAR
   ------------------------------------------------------------ */

// Lista vazia e sugestões em dia com o que está na malha
function prepararLancamento() {
  linhasLancar.replaceChildren();
  adicionarLinha();
  montarSugestoes();
  montarListaDeVoos();
  document.querySelector('#lista-nomes').replaceChildren(
    ...[...new Set([...nomesDaRooming.values(), ...passageiros.map((p) => p.nome)])].map((nome) => {
      const opcao = criar('option');
      opcao.value = nome;
      return opcao;
    }));
  erroLancar.textContent = '';
  ajustarBlocos();
}

document.querySelector('#botao-adicionar').addEventListener('click', () => {
  BLOCOS.forEach((bloco) => {
    bloco.ligar.checked = ['geral', bloco.sentido].includes(sentidoAtual());
    bloco.memoria = {};
    Object.values(bloco.campos).forEach((campo) => { campo.value = ''; });
  });
  montarHoteis();
  prepararLancamento();
  janelaLancar.showModal();
  BLOCOS.find((b) => b.ligar.checked).campos.voo.focus();
});

document.querySelector('#lancar-cancelar').addEventListener('click', () => {
  const digitados = [...linhasLancar.children].filter((l) => lerCampos(l).nome.value.trim()).length;
  if (digitados > 1 && !confirm(`Fechar sem salvar os ${digitados} passageiros da lista?`)) return;
  janelaLancar.close();
});

// Cada passageiro vira uma linha para cada sentido marcado
function montarPassageiros() {
  return BLOCOS.filter((b) => b.ligar.checked).flatMap(({ sentido, campos: doVoo }) => {
    const voo = { ...PASSAGEIRO_VAZIO, sentido, voo: doVoo.voo.value };
    CAMPOS_DO_VOO.filter((campo) => doVoo[campo]).forEach((campo) => { voo[campo] = doVoo[campo].value; });
    ['data', 'horario', 'transfer'].forEach((campo) => { voo[campo] = voo[campo] || null; });

    return [...linhasLancar.children].map(lerCampos)
      .filter((c) => c.nome.value.trim())
      .map((c) => padronizarPassageiro({
        ...voo, nome: c.nome.value, grupo: c.grupo.value, tipo: c.tipo.value, hotel: c.hotel.value,
      }));
  });
}

formLancar.addEventListener('submit', async (e) => {
  e.preventDefault();
  const novos = montarPassageiros();
  erroLancar.textContent = '';
  if (sentidosLigados().length === 0) erroLancar.textContent = 'Marque Chegada, Saída ou as duas.';
  else if (novos.length === 0) erroLancar.textContent = 'Digite o nome de pelo menos um passageiro.';
  else if ([...linhasLancar.children].some((l) => {
    const c = lerCampos(l);
    return !c.nome.value.trim() && !c.hotel.readOnly && c.hotel.value.trim();
  })) erroLancar.textContent = 'Há uma linha com hotel, mas sem nome.';
  if (erroLancar.textContent) return;

  // Pode ser outra pessoa com o mesmo nome: quem decide é o agente
  const avisados = linhasLancar.querySelectorAll('.lancar__aviso').length;
  if (avisados > 0 && !confirm(`${plural(avisados, 'passageiro já está na malha ou está repetido', 'passageiros já estão na malha ou estão repetidos')}. Adicionar mesmo assim?`)) return;

  const continuar = e.submitter && e.submitter.value === 'outro';
  const botoes = formLancar.querySelectorAll('button[type="submit"]');
  botoes.forEach((botao) => { botao.disabled = true; });      // evita salvar duas vezes
  avisar('salvando');
  try {
    await inserirNaMalha(servico.id, novos);
  } catch (falha) {
    erroLancar.textContent = falha.message;       // nada se perde: a janela continua aberta
    return;
  } finally {
    botoes.forEach((botao) => { botao.disabled = false; });
  }

  avisar('salvo');
  if (!continuar) janelaLancar.close();
  try {
    await recarregar();
  } catch {
    // já foi salvo; o aviso de erro da recarga já apareceu
  }
  if (!continuar) return;

  // Próximo voo: mantém a data e o aeroporto, que costumam repetir
  BLOCOS.forEach((bloco) => {
    bloco.memoria = {};
    Object.entries(bloco.campos).forEach(([chave, campo]) => {
      if (chave !== 'data' && chave !== 'aeroporto') campo.value = '';
    });
  });
  prepararLancamento();
  BLOCOS.find((b) => b.ligar.checked).campos.voo.focus();
});
