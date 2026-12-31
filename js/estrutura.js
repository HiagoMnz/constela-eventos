/* ============================================================
   CONSTELA EVENTOS — Estrutura do evento (estrutura.html)
   ------------------------------------------------------------
   O resumo de todos os serviços contratados. O mesmo cadastro
   passa por três fases: Proposta → Estrutura → Fechamento.
   Um evento pode ter várias (um orçamento por hotel, por
   exemplo). Cada uma é um cartão, com fase e valores próprios.

   1. Tipos de bloco (Hospedagem, A&B, Salas...)
   2. Os dados: criar, carregar e salvar
   3. Topo, fases e dados gerais
   4. Blocos: tabelas editáveis, como na planilha
   5. Resumo e comparação entre as fases
   6. Exportar (a prévia, o PDF e o Excel ficam em arquivos próprios)
   7. Início
   As contas ficam em estrutura-calculos.js.

   COMO OS DADOS FICAM GUARDADOS (um objeto por estrutura):
   {
     fase: 'proposta',              // ou 'estrutura', 'fechamento'
     cnpj, solicitante, telefone, email, inicio, fim, local, hotel,
     comissaoAgencia: 0,            // % sobre os totais parciais
     blocos: [
       { id, tipo: 'ab', titulo, fornecedor, observacoes,
         taxas: { cliente:    { servico: 10, iss: 0 },
                  fornecedor: { servico: 0, iss: 0, comissao: 0 } },
         issSobreServico: 0,
         itens: [
           { id, descricao, qtde, diarias, data, horario,
             servicoDeSala: false,  // em Salas: sala, montagem, pax
             valor: { cliente: 140, fornecedor: 120 } } ],
         imagens: [ ... ] }         // fotos (formato no estrutura-imagens.js)
     ],
     versoes: [ { fase, em, por, blocos, comissaoAgencia } ]
   }                 ↑ cópia de como estava ao terminar cada fase
   ============================================================ */

const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('evento');
const idEstrutura = parametros.get('estrutura');

let evento = null;
let servico = null;      // o cartão desta estrutura: { id, tipo, nome }
let servicos = [];       // todos os cartões do evento


/* ------------------------------------------------------------
   1. TIPOS DE BLOCO
   taxas = o que já vem preenchido (igual à planilha modelo):
     [cliente serviço, cliente ISS, fornecedor ISS, comissão]
     comissão 0 = o bloco já começa como net
   Dá para mudar em cada evento, direto no bloco.
   A ORDEM daqui é a ordem dos blocos numa estrutura nova.
   ------------------------------------------------------------ */
const TIPOS_BLOCO = {
  hospedagem:   { rotulo: 'Hospedagem',          taxas: [10, 5, 5, 10] },
  salas:        { rotulo: 'Salas',               taxas: [0, 5, 5, 10] },
  ab:           { rotulo: 'Alimentos & Bebidas', taxas: [10, 0, 0, 0] },
  equipamentos: { rotulo: 'Equipamentos',        taxas: [10, 5, 0, 0] },
  outros:       { rotulo: 'Outros Serviços',     taxas: [0, 0, 0, 0] },
};

/*
  As COLUNAS de cada tabela. "formato" diz que campo criar:
  texto, longo (várias linhas), numero, data, hora ou calculo.
  "sugestoes" = id da lista (<datalist>) que ajuda a digitar.
  "linhaInteira" = o campo vai embaixo, na largura toda da tabela.
*/
const COLUNA_DATA = { campo: 'data', rotulo: 'Data', formato: 'data' };
const COLUNA_QTDE = { campo: 'qtde', rotulo: 'Qtde', formato: 'numero' };
const COLUNA_DIARIAS = { campo: 'diarias', rotulo: 'Diárias', formato: 'numero' };
const COLUNA_SALA = { campo: 'sala', rotulo: 'Sala', formato: 'texto', sugestoes: 'sugestoes-salas' };
const COLUNA_GRUPO = { campo: 'grupo', rotulo: 'Reunião / dia', formato: 'texto', sugestoes: 'sugestoes-grupos' };
const COLUNAS = {
  hospedagem: [
    { campo: 'descricao', rotulo: 'Apartamento', formato: 'longo' },
    COLUNA_QTDE,
    { campo: 'checkin', rotulo: 'Check-in', formato: 'data' },
    { campo: 'checkout', rotulo: 'Check-out', formato: 'data' },
    { campo: 'diarias', rotulo: 'Diárias', formato: 'calculo' },
  ],
  ab: [
    COLUNA_DATA,
    { campo: 'horario', rotulo: 'Horário', formato: 'hora' },
    { campo: 'descricao', rotulo: 'Item', formato: 'texto', sugestoes: 'sugestoes-refeicoes' },
    COLUNA_QTDE,
  ],
  servicoDeSala: [
    COLUNA_DATA,
    COLUNA_SALA,
    { campo: 'descricao', rotulo: 'Item', formato: 'texto', sugestoes: 'sugestoes-servico-sala' },
    COLUNA_QTDE,
  ],
  salas: [
    COLUNA_DATA,
    COLUNA_SALA,
    { campo: 'pax', rotulo: 'Pax', formato: 'numero' },
    COLUNA_QTDE, COLUNA_DIARIAS,
    { campo: 'descricao', rotulo: 'Reunião', formato: 'texto', sugestoes: 'sugestoes-reunioes', linhaInteira: true },
    { campo: 'montagem', rotulo: 'Montagem', formato: 'longo', linhaInteira: true },
  ],
  equipamentos: [
    COLUNA_DATA,
    COLUNA_SALA,
    { campo: 'descricao', rotulo: 'Equipamento', formato: 'texto', sugestoes: 'sugestoes-equipamentos' },
    COLUNA_QTDE,
  ],
  outros: [
    COLUNA_DATA,
    COLUNA_SALA,
    { campo: 'descricao', rotulo: 'Serviço', formato: 'texto', sugestoes: 'sugestoes-outros' },
    COLUNA_QTDE,
  ],
};

// Na linha nova, estes campos repetem os da linha de cima
// (em A&B, Equipamentos e Outros, Diárias só aparece quando precisa: veja usaDiarias)
const CAMPOS_REPETIDOS = ['data', 'sala', 'grupo', 'checkin', 'checkout'];


/* ------------------------------------------------------------
   2. OS DADOS
   ------------------------------------------------------------ */
function criarBloco(tipo) {
  const [servicoCliente, issCliente, issFornecedor, comissao] = TIPOS_BLOCO[tipo].taxas;
  return {
    id: novoId(),
    tipo,
    titulo: TIPOS_BLOCO[tipo].rotulo,
    fornecedor: '',
    observacoes: '',
    taxas: {
      cliente: { servico: servicoCliente, iss: issCliente },
      fornecedor: { servico: 0, iss: issFornecedor, comissao },
    },
    issSobreServico: 0,
    itens: [],
  };
}

// Primeira vez que a página abre: os 5 blocos de sempre, vazios
function criarEstruturaNova() {
  return {
    fase: 'proposta',
    cnpj: '', solicitante: '', telefone: '', email: '',
    inicio: evento.data || '', fim: '', local: '', hotel: '',
    comissaoAgencia: 0,
    blocos: Object.keys(TIPOS_BLOCO).map(criarBloco),
    versoes: [],
  };
}

function criarItem(tipo, servicoDeSala, anterior) {
  const item = {
    id: novoId(),
    descricao: '',
    qtde: null,
    valor: { cliente: null, fornecedor: null },
  };
  const colunas = COLUNAS[servicoDeSala ? 'servicoDeSala' : tipo];
  colunas.forEach(({ campo, formato }) => {
    if (campo in item || formato === 'calculo') return;
    item[campo] = formato === 'numero' ? null : '';
    if (anterior && CAMPOS_REPETIDOS.includes(campo)) item[campo] = anterior[campo] || '';
  });
  if (tipo !== 'hospedagem') item.diarias = 1;
  if (anterior?.grupo) item.grupo = anterior.grupo;
  if (tipo === 'ab') item.servicoDeSala = servicoDeSala;
  if (tipo === 'salas') item.qtde = 1;
  if (!anterior) {
    if (tipo === 'hospedagem') {
      item.checkin = estrutura.inicio;
      item.checkout = estrutura.fim;
    } else if ('data' in item) {
      item.data = estrutura.inicio;
    }
  }
  return item;
}

/*
  ESTRUTURAS SALVAS ANTES: em Salas, reunião e montagem eram um
  campo só ("descricao"). Aqui separamos: a primeira linha do
  texto fica na reunião e o resto vai para a montagem. Se o texto
  já começa com "Montagem", vai todo para lá. Nada é apagado.
*/
function atualizarFormato(dados) {
  dados.blocos.filter((b) => b.tipo === 'salas').forEach((bloco) => {
    bloco.itens.forEach((item) => {
      if (item.montagem !== undefined) return;       // já está no formato novo
      const texto = item.descricao.trim();
      const [primeira, ...resto] = /^montagem/i.test(texto) ? ['', texto] : texto.split('\n');
      item.descricao = primeira.trim();
      item.montagem = resto.join('\n').trim();
    });
  });
  dados.blocos = salasAntesDeAB(dados, dados.blocos);
  dados.versoes.forEach((v) => { v.blocos = salasAntesDeAB(dados, v.blocos); });
  return dados;
}

let estrutura = null;

// Controle de quem salvou o quê (igual ao rooming.js, parte 3)
let estruturaLida = null;
let versaoLida = null;
let salvando = false;
let faltaSalvar = false;
let esperaParaSalvar = null;

// Um salvamento por vez; mudou no meio, o "while" dá mais uma volta
async function salvar() {
  clearTimeout(esperaParaSalvar);
  faltaSalvar = true;
  if (salvando) return;
  salvando = true;
  avisar('salvando');
  try {
    let juntou = false;
    while (faltaSalvar) {
      faltaSalvar = false;
      const enviada = copiar(estrutura);
      const versaoNova = await salvarEstrutura(servico.id, enviada, versaoLida);
      if (versaoNova === null) {
        await juntarComOBanco();       // outra pessoa gravou antes
        juntou = true;
        faltaSalvar = true;
      } else {
        estruturaLida = enviada;
        versaoLida = versaoNova;
      }
    }
    avisar('salvo', juntou ? 'Salvo ✓ Juntamos com as alterações de outra pessoa.' : undefined);
  } catch {
    faltaSalvar = true;                // o aviso de erro já está na tela
  } finally {
    salvando = false;
  }
}

/*
  Enquanto a pessoa digita, não vale salvar a cada letra: cada
  tecla cancela a espera anterior e começa outra. Só salva
  quando ela para por quase um segundo (isso se chama "debounce").
*/
function salvarDaquiAPouco() {
  faltaSalvar = true;
  clearTimeout(esperaParaSalvar);
  esperaParaSalvar = setTimeout(salvar, 900);
}

async function juntarComOBanco() {
  const atual = await carregarEstrutura(servico.id);
  if (!atual) {
    throw tratarErro({}, 'Esta estrutura foi excluída por outra pessoa, ou o seu acesso mudou.');
  }
  atualizarFormato(atual.dados);
  const { conflitos } = juntarEstruturas(estruturaLida, estrutura, atual.dados, true);
  let ficarComMinha = true;
  if (conflitos.length > 0) {
    ficarComMinha = confirm(
      `Outra pessoa também alterou:\n\n- ${conflitos.join('\n- ')}\n\n` +
      'OK = ficar com a SUA versão desses itens.\n' +
      'Cancelar = ficar com a versão da OUTRA pessoa.\n\n' +
      'As outras alterações das duas são mantidas.');
  }
  estrutura = juntarEstruturas(estruturaLida, estrutura, atual.dados, ficarComMinha).dados;
  estruturaLida = atual.dados;
  versaoLida = atual.versao;
  mostrarTudo();
}

window.addEventListener('beforeunload', (e) => {
  if (salvando || faltaSalvar) e.preventDefault();
});


/* ------------------------------------------------------------
   3. TOPO, FASES E DADOS GERAIS
   ------------------------------------------------------------ */
function formatarPeriodo(dados) {
  if (!dados.inicio && !dados.fim) return '—';
  if (!dados.fim || dados.fim === dados.inicio) return formatarData(dados.inicio);
  return `${formatarData(dados.inicio)} a ${formatarData(dados.fim)}`;
}

function mostrarTopo() {
  const codigo = formatarCodigo(evento);
  const fase = buscarFase(estrutura.fase);
  document.title = `${fase.rotulo} ${codigo} - ${servico.nome} | Constela Eventos`;
  document.querySelector('#trilha-estrutura').textContent = servico.nome;
  document.querySelector('#es-estrutura').textContent = servico.nome;

  const trilhaEvento = document.querySelector('#trilha-evento');
  trilhaEvento.textContent = codigo;
  trilhaEvento.href = `evento.html?id=${encodeURIComponent(idEvento)}`;
  document.querySelector('#botao-voltar').href = trilhaEvento.href;

  document.querySelector('#es-evento').textContent = `${codigo} · ${evento.cliente}`;
  document.querySelector('#es-nome').textContent = evento.nome;
  document.querySelector('#es-periodo').textContent = formatarPeriodo(estrutura);
  document.querySelector('#es-local').textContent = estrutura.local || '—';
  document.querySelector('#es-hotel').textContent = estrutura.hotel || '—';
}

/*
  CONSULTAR UMA FASE QUE JÁ PASSOU: ao mudar de fase, guardamos uma
  cópia em "versoes". Clicar na fase mostra essa cópia só para
  leitura. A parte editável fica escondida e não muda em nada.
  faseVista = a fase consultada, ou null (a tela normal).
*/
let faseVista = null;

function verFase(fase) {
  faseVista = fase === estrutura.fase ? null : fase;
  mostrarTudo();
  document.querySelector(faseVista ? '#fase-vista-sair' : '#es-fases [aria-current]').focus();
}

function mostrarFaseVista() {
  const versao = estrutura.versoes.find((v) => v.fase === faseVista);
  if (!versao) faseVista = null;      // outra pessoa pode ter voltado a fase
  const vendo = faseVista !== null;

  document.querySelector('#fase-vista-aviso').hidden = !vendo;
  document.querySelector('#fase-vista-conteudo').hidden = !vendo;
  document.querySelector('#estrutura-editavel').hidden = vendo;
  document.querySelector('#botao-dados').hidden = vendo;
  document.querySelector('.fases__acoes').hidden = vendo;
  if (!vendo) return;

  const { rotulo } = buscarFase(faseVista);
  const atual = buscarFase(estrutura.fase).rotulo;
  document.querySelector('#fase-vista-texto').textContent =
    `Você está vendo a ${rotulo} como foi fechada em ${new Date(versao.em).toLocaleDateString('pt-BR')}`
    + `${versao.por ? `, por ${versao.por}` : ''}. É só para consulta.`;
  document.querySelector('#fase-vista-sair').textContent = `Voltar para ${atual} (atual)`;
  // desenharServicos fica no estrutura-previa.js
  document.querySelector('#fase-vista-conteudo').replaceChildren(
    ...desenharServicos(dadosDaVersao(faseVista), ladoDaTela()));
}

document.querySelector('#fase-vista-sair').addEventListener('click', () => verFase(estrutura.fase));

function mostrarFases() {
  const atual = FASES.findIndex((f) => f.chave === estrutura.fase);
  const lista = document.querySelector('#es-fases');
  lista.replaceChildren(...FASES.map((fase, i) => {
    // Fase que já passou (e a atual, durante a consulta) vira botão
    const clicavel = fase.chave !== faseVista && (i === atual ? faseVista !== null
      : estrutura.versoes.some((v) => v.fase === fase.chave));
    const item = criar('li');
    const pilula = criar(clicavel ? 'button' : 'span', 'fases__item', fase.rotulo);
    item.appendChild(pilula);
    if (clicavel) {
      pilula.type = 'button';
      pilula.title = i === atual ? `Voltar para ${fase.rotulo}` : `Ver a ${fase.rotulo} como foi fechada`;
      pilula.addEventListener('click', () => verFase(fase.chave));
    }
    if (fase.chave === faseVista) pilula.classList.add('fases__item--vista');
    if (i < atual) pilula.classList.add('fases__item--feita');
    if (i === atual) {
      pilula.classList.add('fases__item--atual');
      pilula.setAttribute('aria-current', 'step');
      pilula.tabIndex = clicavel ? 0 : -1;       // -1 = recebe o foco só pelo código
    }
    return item;
  }));

  const avancar = document.querySelector('#botao-avancar');
  avancar.hidden = !FASES[atual].avancar;
  avancar.textContent = FASES[atual].avancar || '';

  const voltar = document.querySelector('#botao-voltar-fase');
  voltar.hidden = atual === 0;
  if (atual > 0) voltar.textContent = `Voltar para ${FASES[atual - 1].rotulo}`;
}

/*
  AVANÇAR DE FASE: guarda uma cópia de como estava. É ela que
  permite comparar depois "proposto × realizado", e baixar de
  novo o PDF da proposta mesmo com tudo já alterado.
*/
document.querySelector('#botao-avancar').addEventListener('click', () => {
  const atual = FASES.findIndex((f) => f.chave === estrutura.fase);
  const [antes, depois] = [FASES[atual], FASES[atual + 1]];
  const certeza = confirm(
    `Passar de ${antes.rotulo} para ${depois.rotulo}?\n\n` +
    `Uma cópia da ${antes.rotulo} fica guardada para comparação, e os serviços continuam editáveis.`);
  if (!certeza) return;

  estrutura.versoes.push({
    fase: antes.chave,
    em: new Date().toISOString(),
    por: USUARIO.nome || USUARIO.email,
    blocos: copiar(estrutura.blocos),
    comissaoAgencia: estrutura.comissaoAgencia,
  });
  estrutura.fase = depois.chave;
  salvar();
  mostrarTudo();
});

document.querySelector('#botao-voltar-fase').addEventListener('click', () => {
  const anterior = FASES[FASES.findIndex((f) => f.chave === estrutura.fase) - 1];
  const certeza = confirm(
    `Voltar para ${anterior.rotulo}?\n\n` +
    'Os serviços ficam como estão agora. ' +
    `Só a cópia guardada da ${anterior.rotulo} é descartada (outra será feita quando você avançar).`);
  if (!certeza) return;
  estrutura.versoes = estrutura.versoes.filter((v) => v.fase !== anterior.chave);
  estrutura.fase = anterior.chave;
  salvar();
  mostrarTudo();
});

// --- Janela "Dados gerais" ---
const janelaDados = document.querySelector('#janela-dados');
const formDados = document.querySelector('#form-dados');
const CAMPOS_GERAIS = ['cnpj', 'solicitante', 'telefone', 'email', 'inicio', 'fim', 'local', 'hotel'];

document.querySelector('#botao-dados').addEventListener('click', () => {
  // formDados.elements.cnpj = o campo com name="cnpj"
  CAMPOS_GERAIS.forEach((campo) => { formDados.elements[campo].value = estrutura[campo]; });
  formDados.elements.nome.value = servico.nome;
  document.querySelector('#erro-dados').textContent = '';
  janelaDados.showModal();
});

document.querySelector('#cancelar-dados').addEventListener('click', () => janelaDados.close());

formDados.addEventListener('submit', async (e) => {
  e.preventDefault();                  // fecha só depois de conferir tudo
  const erro = document.querySelector('#erro-dados');
  const { inicio, fim } = formDados.elements;
  const nome = formDados.elements.nome.value.trim();
  if (inicio.value && fim.value && fim.value < inicio.value) {
    erro.textContent = 'O fim do evento está antes do início.';
    return;
  }
  if (!nome) {
    erro.textContent = 'Digite um nome para a estrutura.';
    return;
  }
  if (nomeJaUsado(servicos, 'estrutura', nome, servico.id)) {
    erro.textContent = `Já existe uma estrutura "${nome}" neste evento.`;
    return;
  }

  // O nome fica no cartão (tabela "servicos"), separado dos outros dados
  if (nome !== servico.nome) {
    if (e.submitter) e.submitter.disabled = true;
    try {
      avisar('salvando');
      await renomearServico(servico.id, nome);
      servico.nome = nome;
    } catch (falha) {
      erro.textContent = falha.message;
      return;
    } finally {
      if (e.submitter) e.submitter.disabled = false;
    }
  }
  janelaDados.close();
  CAMPOS_GERAIS.forEach((campo) => { estrutura[campo] = formDados.elements[campo].value.trim(); });
  salvar();
  mostrarTudo();
});


/* ------------------------------------------------------------
   4. BLOCOS
   A tela é redesenhada quando a FORMA muda (linha nova, bloco
   excluído...). Quando só um VALOR muda, atualizamos apenas os
   totais: redesenhar tudo tiraria o cursor do campo.
   ------------------------------------------------------------ */
const listaBlocos = document.querySelector('#lista-blocos');
const ICONE_EXCLUIR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
const ICONE_DUPLICAR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>';

// Qual lado a tela mostra agora: 'cliente' ou 'fornecedor'
function ladoDaTela() {
  return document.querySelector('input[name="lado"]:checked').value;
}

function mudouForma() {
  salvar();
  mostrarTudo();
}

/*
  Cria um campo ligado a um pedaço dos dados: objeto[campo].
  Digitou → muda o objeto → atualiza os totais → salva.
  "chave" identifica o campo, para devolver o cursor a ele se a
  tela for redesenhada.
*/
function criarCampo({ objeto, campo, formato, rotulo, chave, sugestoes, vazio = null }) {
  const el = document.createElement(formato === 'longo' ? 'textarea' : 'input');
  if (formato === 'longo') el.rows = 2;
  else el.type = { numero: 'number', data: 'date', hora: 'time' }[formato] || 'text';
  if (formato === 'numero') {
    el.step = 'any';
    el.min = '0';
    el.inputMode = 'decimal';
  }
  if (sugestoes) el.setAttribute('list', sugestoes);
  el.className = `celula celula--${formato}`;
  el.setAttribute('aria-label', rotulo);
  el.dataset.chave = chave;
  el.value = objeto[campo] ?? '';

  el.addEventListener('input', () => {
    if (formato !== 'numero') objeto[campo] = el.value;
    else objeto[campo] = el.value.trim() === '' ? vazio : Number(el.value);
    atualizarTotais();
    salvarDaquiAPouco();
  });
  return el;
}

/*
  DICA DO OUTRO LADO: ao passar o mouse (ou entrar com o teclado)
  no valor do cliente, um balão mostra o valor do fornecedor, para
  a pessoa se basear nele. No lado do fornecedor, mostra o do cliente.
  É um balão só para a página toda: ele muda de lugar e de texto.
*/
const dicaValor = criar('div', 'dica-valor');
dicaValor.id = 'dica-valor';
dicaValor.setAttribute('role', 'tooltip');
dicaValor.hidden = true;
document.body.appendChild(dicaValor);
let campoDaDica = null;          // em qual campo o balão está agora
let dicaDoFoco = null;           // como mostrar a dica do campo em que a pessoa digita

function posicionarDica() {
  if (!campoDaDica) return;
  // getBoundingClientRect() = onde o campo está na janela, em pixels
  const campo = campoDaDica.getBoundingClientRect();
  const { offsetWidth: largura, offsetHeight: altura } = dicaValor;
  const meio = campo.left + campo.width / 2 - largura / 2;
  // Fica embaixo do campo, sem sair pelos lados; se não couber, vai para cima
  dicaValor.style.left = `${Math.max(8, Math.min(meio, document.documentElement.clientWidth - largura - 8))}px`;
  dicaValor.style.top = `${campo.bottom + 4 + altura < window.innerHeight ? campo.bottom + 4 : campo.top - altura - 4}px`;
}

function esconderDica() {
  campoDaDica?.removeAttribute('aria-describedby');
  campoDaDica = null;
  dicaValor.hidden = true;
}

function ligarDicaDeValor(campo, item, lado) {
  const outro = lado === 'cliente' ? 'fornecedor' : 'cliente';
  const mostrar = () => {
    if (item.valor[outro] === null) return;      // ainda não preenchido: sem balão
    esconderDica();
    dicaValor.textContent = `Valor ${outro}: ${formatarMoeda(item.valor[outro])}`;
    campo.setAttribute('aria-describedby', dicaValor.id);   // leitores de tela leem junto
    campoDaDica = campo;
    dicaValor.hidden = false;
    posicionarDica();
  };
  campo.addEventListener('mouseenter', mostrar);
  campo.addEventListener('focus', () => { dicaDoFoco = mostrar; mostrar(); });
  campo.addEventListener('blur', () => { dicaDoFoco = null; esconderDica(); });
  campo.addEventListener('mouseleave', () => {
    // O mouse saiu: volta para o campo em que a pessoa está digitando
    esconderDica();
    if (dicaDoFoco) dicaDoFoco();
  });
}

// true = ouve também a rolagem de dentro das tabelas
window.addEventListener('scroll', posicionarDica, true);
window.addEventListener('resize', posicionarDica);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') esconderDica(); });

function criarBotaoIcone(icone, descricao, classe, aoClicar) {
  const botao = criar('button', `botao-icone ${classe}`);
  botao.type = 'button';
  botao.innerHTML = icone;                 // ícone do nosso código: seguro
  botao.title = descricao;
  botao.setAttribute('aria-label', descricao);
  botao.addEventListener('click', aoClicar);
  return botao;
}

function criarBotaoTexto(texto, aoClicar) {
  const botao = criar('button', 'botao-texto', texto);
  botao.type = 'button';
  botao.addEventListener('click', aoClicar);
  return botao;
}

function criarTabela(bloco, servicoDeSala) {
  const lado = ladoDaTela();
  const nomeColunas = servicoDeSala ? 'servicoDeSala' : bloco.tipo;
  const itens = bloco.itens.filter((i) => Boolean(i.servicoDeSala) === servicoDeSala);
  const colunas = [...COLUNAS[nomeColunas]];
  const temDiariasAntigas = TIPOS_SEM_DIARIAS.includes(bloco.tipo) && usaDiarias(itens);
  if (temDiariasAntigas) colunas.push(COLUNA_DIARIAS);
  // Linhas salvas antes tinham "Reunião / dia": o texto continua à mostra
  if (TIPOS_POR_SALA.includes(bloco.tipo) && itens.some((i) => i.grupo)) colunas.splice(2, 0, COLUNA_GRUPO);

  const caixa = criar('div', 'bloco__tabela');
  if (itens.length > 0) {
    const rolagem = criar('div', 'bloco__rolagem');
    const tabela = criar('table', `planilha planilha--${nomeColunas}`);
    tabela.appendChild(criar('caption', 'visualmente-oculto',
      servicoDeSala ? 'Serviço de sala' : bloco.titulo));

    const titulos = criar('tr');
    [...colunas.filter((c) => !c.linhaInteira).map((c) => c.rotulo), lado === 'cliente' ? 'Valor cliente' : 'Valor fornecedor', 'Total', 'Ações']
      .forEach((texto) => {
        const th = criar('th', '', texto);
        th.scope = 'col';
        titulos.appendChild(th);
      });
    const thead = criar('thead');
    thead.appendChild(titulos);
    const corpo = criar('tbody');
    itens.forEach((item, i) => corpo.append(...criarLinhas(bloco, item, i, colunas, lado)));
    tabela.append(thead, corpo);
    rolagem.appendChild(tabela);
    caixa.appendChild(rolagem);
    if (temDiariasAntigas) {
      caixa.appendChild(criar('p', 'janela__dica',
        'A coluna Diárias aparece porque alguma linha salva não tem 1 diária, e isso muda o total. '
        + 'Com 1 em todas, ela some.'));
    }
  }

  caixa.appendChild(criarBotaoTexto(servicoDeSala ? '+ Adicionar serviço de sala' : '+ Adicionar linha', () => {
    const novo = criarItem(bloco.tipo, servicoDeSala, itens[itens.length - 1]);
    bloco.itens.push(novo);
    mudouForma();
    // Já deixa o cursor na primeira coluna da linha nova
    listaBlocos.querySelector(`[data-chave^="${novo.id}:"]`).focus();
  }));
  return caixa;
}

// Devolve uma lista: a linha do item e, se houver, a do campo de linha inteira
function criarLinhas(bloco, item, indice, colunas, lado) {
  const linha = criar('tr');
  const extras = [];
  const numero = `linha ${indice + 1}`;

  colunas.forEach(({ campo, rotulo, formato, sugestoes, linhaInteira }) => {
    const celula = criar('td');
    if (formato === 'calculo') {
      const conta = criar('span', 'planilha__conta');
      conta.dataset.diarias = item.id;
      celula.appendChild(conta);
    } else {
      celula.appendChild(criarCampo({
        objeto: item, campo, formato, sugestoes,
        rotulo: `${rotulo}, ${numero}`, chave: `${item.id}:${campo}`,
      }));
    }
    if (linhaInteira) {
      const extra = criar('tr', 'planilha__extra');
      const titulo = criar('th', '', rotulo);
      titulo.scope = 'row';
      celula.colSpan = colunas.length + 1;     // o resto da largura
      extra.append(titulo, celula);
      extras.push(extra);
      return;
    }
    linha.appendChild(celula);
  });

  const celulaValor = criar('td');
  const campoValor = criarCampo({
    objeto: item.valor, campo: lado, formato: 'numero',
    rotulo: `Valor, ${numero}`, chave: `${item.id}:valor`,
  });
  ligarDicaDeValor(campoValor, item, lado);
  celulaValor.appendChild(campoValor);
  const celulaTotal = criar('td', 'planilha__total');
  celulaTotal.dataset.total = item.id;

  const acoes = criar('td', 'planilha__acoes');
  acoes.append(
    criarBotaoIcone(ICONE_DUPLICAR, `Duplicar ${numero}`, '', () => {
      const copia = { ...copiar(item), id: novoId() };
      delete copia.daRooming;            // a cópia é uma linha digitada
      bloco.itens.splice(bloco.itens.indexOf(item) + 1, 0, copia);   // logo abaixo
      mudouForma();
    }),
    criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${numero}`, 'botao-icone--perigo', () => {
      if (item.descricao && !confirm(`Excluir "${item.descricao}"?`)) return;
      bloco.itens = bloco.itens.filter((i) => i !== item);
      mudouForma();
    }),
  );
  linha.append(celulaValor, celulaTotal, acoes);
  return [linha, ...extras];
}

/*
  SERVIÇO DE SALA: água e café mudam por sala e por dia. Este
  botão olha o bloco Salas e cria as linhas que faltam, uma de
  água e uma de café para cada sala em cada dia.
*/
function puxarDasSalas(bloco) {
  const salas = estrutura.blocos.filter((b) => b.tipo === 'salas').flatMap((b) => b.itens);
  const jaTem = (s) => bloco.itens.some((i) =>
    i.servicoDeSala && i.data === s.data && normalizarTexto(i.sala) === normalizarTexto(s.sala));
  const faltam = salas.filter((s) => s.sala.trim() && !jaTem(s));

  if (faltam.length === 0) {
    alert(salas.some((s) => s.sala.trim())
      ? 'Todas as salas já têm serviço de sala.'
      : 'Preencha primeiro o nome das salas, no bloco Salas.');
    return;
  }
  faltam.forEach((s) => {
    ['Garrafa de água', 'Garrafa de café'].forEach((descricao, i) => {
      const item = criarItem('ab', true, s);     // repete data e sala
      item.descricao = descricao;
      if (i === 0) item.qtde = s.pax;            // sugestão: uma água por pessoa
      bloco.itens.push(item);
    });
  });
  mudouForma();
}

/*
  Equipamentos e serviços costumam se repetir nos dias do evento. Copia
  todas as linhas do último dia para o dia seguinte.
*/
function repetirNoDiaSeguinte(bloco) {
  const datas = bloco.itens.map((i) => i.data).filter(Boolean).sort();
  if (datas.length === 0) {
    alert('Preencha primeiro a data das linhas.');
    return;
  }
  const ultima = datas.at(-1);
  const dia = new Date(`${ultima}T00:00:00Z`);       // Z = horário universal: não pula dia
  dia.setUTCDate(dia.getUTCDate() + 1);
  const seguinte = dia.toISOString().slice(0, 10);

  const doDia = bloco.itens.filter((i) => i.data === ultima);
  const quantas = doDia.length === 1 ? 'a linha' : `as ${doDia.length} linhas`;
  if (!confirm(`Copiar ${quantas} de ${formatarData(ultima)} para ${formatarData(seguinte)}?`)) return;
  bloco.itens.push(...doDia.map((i) => {
    const copia = { ...copiar(i), id: novoId(), data: seguinte, diarias: 1 };
    delete copia.daRooming;
    return copia;
  }));
  mudouForma();
}

// Preenche só os valores de fornecedor que estão VAZIOS
function copiarValoresDoCliente(bloco) {
  bloco.itens.forEach((item) => {
    if (item.valor.fornecedor === null) item.valor.fornecedor = item.valor.cliente;
  });
  mudouForma();
}

function criarRodapeDoBloco(bloco, lado) {
  const rodape = criar('div', 'bloco__rodape');

  const obs = criar('label', 'bloco__obs');
  obs.append(criar('span', 'bloco__rotulo', 'Observações (aparecem no PDF e no Excel)'),
    criarCampo({ objeto: bloco, campo: 'observacoes', formato: 'longo',
      rotulo: `Observações de ${bloco.titulo}`, chave: `${bloco.id}:observacoes` }));
  obs.querySelector('textarea').rows = 5;

  const contas = criar('dl', 'bloco__contas');
  function linhaConta(rotulo, conta, taxa) {
    const grupo = criar('div', conta === 'total' ? 'bloco__conta bloco__conta--total' : 'bloco__conta');
    const dt = criar('dt', '', rotulo);
    if (taxa) {
      dt.append(criarCampo({ ...taxa, formato: 'numero', vazio: 0,
        rotulo: `${rotulo} de ${bloco.titulo}, em %`, chave: `${bloco.id}:${taxa.campo}` }), '%');
    }
    const dd = criar('dd');
    if (conta) dd.dataset.conta = `${bloco.id}:${conta}`;
    grupo.append(dt, dd);
    contas.appendChild(grupo);
  }
  const taxas = bloco.taxas[lado];
  linhaConta('Total parcial', 'parcial');
  linhaConta('Taxa de serviço', 'servico', { objeto: taxas, campo: 'servico' });
  linhaConta('ISS', 'iss', { objeto: taxas, campo: 'iss' });
  linhaConta('ISS também sobre', null, { objeto: bloco, campo: 'issSobreServico' });
  contas.lastChild.classList.add('bloco__conta--detalhe');
  contas.lastChild.lastChild.textContent = 'da taxa de serviço';
  linhaConta('Total', 'total');

  rodape.append(obs, contas);
  return rodape;
}

/*
  COMISSÃO DO BLOCO: net ou comissionado, e quanto. Muda de evento
  para evento e de serviço para serviço, por isso fica em cada
  bloco. Net é guardado como comissão 0.
*/
function criarComissaoDoBloco(bloco) {
  const taxas = bloco.taxas.fornecedor;
  const comissionado = taxas.comissao > 0;
  const chaveDaTaxa = `${bloco.id}:comissao`;

  const caixa = criar('fieldset', 'bolinhas bolinhas--bloco');
  caixa.appendChild(criar('legend', 'visualmente-oculto', `Comissão de ${bloco.titulo}`));
  const rotulo = criar('span', 'bolinhas__titulo', 'Comissão');
  rotulo.setAttribute('aria-hidden', 'true');      // o <legend> já diz isso
  caixa.appendChild(rotulo);

  [['Net', false], ['Comissionado', true]].forEach(([texto, valor]) => {
    const opcao = criar('label', 'bolinhas__opcao');
    const bolinha = criar('input');
    bolinha.type = 'radio';
    bolinha.name = `comissao-${bloco.id}`;         // um grupo de bolinhas por bloco
    bolinha.checked = valor === comissionado;
    bolinha.autocomplete = 'off';
    bolinha.dataset.chave = `${bloco.id}:${valor ? 'comissionado' : 'net'}`;
    bolinha.addEventListener('change', () => {
      // Começa com a porcentagem de costume do serviço, ou 10%
      taxas.comissao = valor ? TIPOS_BLOCO[bloco.tipo].taxas[3] || 10 : 0;
      mudouForma();
      if (valor) listaBlocos.querySelector(`[data-chave="${chaveDaTaxa}"]`).select();
    });
    opcao.append(bolinha, texto);
    caixa.appendChild(opcao);
  });

  if (comissionado) {
    const campo = criar('span', 'bolinhas__campo');
    campo.append(criarCampo({ objeto: taxas, campo: 'comissao', formato: 'numero', vazio: 0,
      rotulo: `Comissão de ${bloco.titulo}, em %`, chave: chaveDaTaxa }), '%');
    const valor = criar('span', 'bolinhas__valor', 'A receber: ');
    const conta = criar('strong');
    conta.dataset.conta = chaveDaTaxa;
    valor.appendChild(conta);
    caixa.append(campo, valor);
  }
  return caixa;
}

function criarCartaoBloco(bloco) {
  const lado = ladoDaTela();
  const cartao = criar('section', 'bloco');
  cartao.setAttribute('aria-label', bloco.titulo);

  const topo = criar('div', 'bloco__topo faixa');
  const titulo = criarCampo({ objeto: bloco, campo: 'titulo', formato: 'texto',
    rotulo: 'Título do bloco', chave: `${bloco.id}:titulo` });
  titulo.classList.add('bloco__titulo');
  const fornecedor = criar('label', 'bloco__fornecedor', 'Fornecedor');
  fornecedor.appendChild(criarCampo({ objeto: bloco, campo: 'fornecedor', formato: 'texto',
    rotulo: `Fornecedor de ${bloco.titulo}`, chave: `${bloco.id}:fornecedor`, sugestoes: 'sugestoes-fornecedores' }));
  fornecedor.querySelector('input').placeholder = estrutura.hotel || 'O hotel do evento';
  topo.append(titulo, fornecedor,
    criarBotaoIcone(ICONE_EXCLUIR, `Excluir bloco ${bloco.titulo}`, 'botao-icone--perigo', () => {
      if (!confirm(`Excluir o bloco "${bloco.titulo}" e as ${bloco.itens.length} linhas dele?`)) return;
      estrutura.blocos = estrutura.blocos.filter((b) => b !== bloco);
      mudouForma();
    }));
  cartao.append(topo, criarComissaoDoBloco(bloco));
  if (bloco.tipo === 'hospedagem') {
    const lugar = criar('div');              // preenchido por atualizarFaixas()
    lugar.dataset.elo = bloco.id;
    cartao.appendChild(lugar);
  }

  if (bloco.tipo === 'ab') {
    cartao.append(criar('h3', 'bloco__subtitulo', 'Refeições e coffee breaks'), criarTabela(bloco, false));
    cartao.append(criar('h3', 'bloco__subtitulo', 'Serviço de sala'), criarTabela(bloco, true));
    cartao.lastChild.appendChild(criarBotaoTexto('+ Água e café para cada sala', () => puxarDasSalas(bloco)));
  } else {
    cartao.appendChild(criarTabela(bloco, false));
  }
  if (TIPOS_POR_SALA.includes(bloco.tipo) && bloco.itens.length > 0) {
    cartao.lastChild.appendChild(criarBotaoTexto('+ Repetir o último dia no dia seguinte', () => repetirNoDiaSeguinte(bloco)));
  }
  if (TIPOS_COM_IMAGEM.includes(bloco.tipo)) cartao.appendChild(criarParteDeImagens(bloco));
  if (lado === 'fornecedor' && bloco.itens.some((i) => i.valor.fornecedor === null && i.valor.cliente !== null)) {
    cartao.appendChild(criarBotaoTexto('Copiar os valores do cliente para os que estão vazios',
      () => copiarValoresDoCliente(bloco)));
  }

  cartao.appendChild(criarRodapeDoBloco(bloco, lado));
  return cartao;
}

// Preenche as listas de sugestões com o que já foi digitado
function mostrarSugestoes() {
  const itens = estrutura.blocos.flatMap((b) => b.itens);
  const listas = {
    'sugestoes-salas': itens.map((i) => i.sala),
    'sugestoes-equipamentos': estrutura.blocos.filter((b) => b.tipo === 'equipamentos').flatMap((b) => b.itens.map((i) => i.descricao)),
    'sugestoes-outros': estrutura.blocos.filter((b) => b.tipo === 'outros').flatMap((b) => b.itens.map((i) => i.descricao)),
    'sugestoes-reunioes': estrutura.blocos.filter((b) => b.tipo === 'salas').flatMap((b) => b.itens.map((i) => i.descricao)),
    'sugestoes-grupos': itens.map((i) => i.grupo),
    'sugestoes-fornecedores': [estrutura.hotel, ...estrutura.blocos.map((b) => b.fornecedor)],
  };
  Object.entries(listas).forEach(([id, textos]) => {
    const unicos = [...new Set(textos.filter(Boolean))];
    document.getElementById(id).replaceChildren(...unicos.map((texto) => {
      const opcao = document.createElement('option');
      opcao.value = texto;
      return opcao;
    }));
  });
}

document.querySelector('#botao-adicionar-bloco').addEventListener('click', () => {
  const bloco = criarBloco(document.querySelector('#tipo-bloco').value);
  estrutura.blocos.push(bloco);
  mudouForma();
  const titulo = listaBlocos.querySelector(`[data-chave="${bloco.id}:titulo"]`);
  titulo.scrollIntoView({ block: 'center' });
  titulo.focus();
});

document.querySelector('#alternador-lado').addEventListener('change', mostrarTudo);


/* ------------------------------------------------------------
   5. TOTAIS, RESUMO E COMPARAÇÃO
   ------------------------------------------------------------ */
function atualizarTotais() {
  const lado = ladoDaTela();
  // Busca pelo atributo data-... e escreve o texto, se existir na tela
  const escrever = (nome, chave, texto) => {
    const el = listaBlocos.querySelector(`[data-${nome}="${chave}"]`);
    if (el) el.textContent = texto;
    return el;
  };

  estrutura.blocos.forEach((bloco) => {
    bloco.itens.forEach((item) => {
      const total = totalDoItem(bloco, item, lado);
      escrever('total', item.id, total === null ? 'falta preencher' : formatarMoeda(total))
        .classList.toggle('texto-alerta', total === null);
      if (bloco.tipo === 'hospedagem') escrever('diarias', item.id, diariasDoItem(bloco, item));
    });
    const contas = calcularBloco(bloco, lado);
    ['parcial', 'servico', 'iss', 'total'].forEach((conta) => {
      escrever('conta', `${bloco.id}:${conta}`, formatarMoeda(contas[conta]));
    });
    // A comissão vem sempre dos valores do fornecedor, nos dois lados da tela
    escrever('conta', `${bloco.id}:comissao`, formatarMoeda(calcularBloco(bloco, 'fornecedor').comissao));
  });

  atualizarFaixas();       // estrutura-rooming.js
  mostrarResumo();
  mostrarComparacao();
}

function criarLinhaResumo(tag, celulas) {
  const linha = criar('tr');
  celulas.forEach((texto, i) => {
    const celula = criar(i === 0 ? 'th' : tag, i > 0 && /^-?R\$/.test(texto) ? 'numero' : '', texto);
    if (i === 0) celula.scope = 'row';
    linha.appendChild(celula);
  });
  return linha;
}

function mostrarResumo() {
  const cliente = calcularGeral(estrutura, 'cliente');
  const fornecedor = calcularGeral(estrutura, 'fornecedor');

  document.querySelector('#resumo-corpo').replaceChildren(
    ...estrutura.blocos.filter((b) => b.itens.length > 0).map((bloco) => {
      const doFornecedor = calcularBloco(bloco, 'fornecedor');
      return criarLinhaResumo('td', [bloco.titulo, fornecedorDoBloco(estrutura, bloco),
        formatarMoeda(calcularBloco(bloco, 'cliente').total),
        formatarMoeda(doFornecedor.total), formatarMoeda(doFornecedor.comissao)]);
    }));

  // No topo, o total da fase que está na tela (pode ser uma consulta)
  document.querySelector('#es-total').textContent = formatarMoeda(calcularGeral(dadosDaVersao(faseVista), 'cliente').total);
  document.querySelector('#total-comissao-agencia').textContent = formatarMoeda(cliente.comissaoAgencia);
  document.querySelector('#total-cliente').textContent = formatarMoeda(cliente.total);
  document.querySelector('#total-fornecedor').textContent = formatarMoeda(fornecedor.total);
  // Terceiros pagam para a agência: fora do total do cliente, dentro do lucro
  const terceiros = estrutura.blocos.reduce((soma, b) => soma + terceirosDoBloco(b, roomingsDoEvento), 0);
  document.querySelector('#linha-terceiros').hidden = terceiros === 0;
  document.querySelector('#total-terceiros').textContent = formatarMoeda(terceiros);
  const markup = cliente.total + terceiros - fornecedor.total;
  document.querySelector('#total-markup').textContent = formatarMoeda(markup);
  document.querySelector('#total-comissoes').textContent = formatarMoeda(fornecedor.comissoes);
  document.querySelector('#total-resultado').textContent =
    formatarMoeda(markup + fornecedor.comissoes);

  // Linha sem valor fica fora da soma: melhor avisar do que esconder
  const avisos = [];
  if (cliente.incompletas) avisos.push(`${cliente.incompletas} no cliente`);
  if (fornecedor.incompletas) avisos.push(`${fornecedor.incompletas} no fornecedor`);
  document.querySelector('#resumo-aviso').textContent = avisos.length
    ? `Linhas incompletas, fora dos totais: ${avisos.join(' e ')}.` : '';
}

// Só aparece depois da primeira mudança de fase
function mostrarComparacao() {
  const secao = document.querySelector('#secao-comparacao');
  secao.hidden = estrutura.versoes.length === 0;
  if (secao.hidden) return;

  const colunas = [...estrutura.versoes, estrutura];
  const cabecalho = ['Serviço', ...colunas.map((v) => buscarFase(v.fase).rotulo), 'Diferença'];
  document.querySelector('#comparacao-topo').replaceChildren(...cabecalho.map((texto) => {
    const th = criar('th', '', texto);
    th.scope = 'col';
    return th;
  }));

  const linhaCom = (titulo, valores) => criarLinhaResumo('td',
    [titulo, ...valores, valores.at(-1) - valores[0]].map((v, i) => (i === 0 ? v : formatarMoeda(v))));

  // Todos os blocos que já existiram, mesmo os excluídos depois
  const titulos = new Map();
  colunas.forEach((v) => v.blocos.forEach((b) => titulos.set(b.id, b.titulo)));
  const linhas = [...titulos]
    .map(([id, titulo]) => [titulo, colunas.map((v) => {
      const bloco = v.blocos.find((b) => b.id === id);
      return bloco ? calcularBloco(bloco, 'cliente').total : 0;
    })])
    .filter(([, valores]) => valores.some((v) => v !== 0));
  linhas.push(['Total geral', colunas.map((v) => calcularGeral({ ...estrutura, ...v }, 'cliente').total)]);
  document.querySelector('#comparacao-corpo').replaceChildren(...linhas.map(([t, v]) => linhaCom(t, v)));
}

function mostrarTudo() {
  // Guarda onde estava o cursor, para devolver depois de redesenhar
  const chave = document.activeElement?.dataset?.chave;

  dicaDoFoco = null;     // o campo dela vai ser recriado
  esconderDica();
  mostrarTopo();
  mostrarFaseVista();
  mostrarFases();
  mostrarSugestoes();
  listaBlocos.replaceChildren(...estrutura.blocos.map(criarCartaoBloco));

  const comissao = criarCampo({ objeto: estrutura, campo: 'comissaoAgencia', formato: 'numero',
    rotulo: 'Comissão da agência, em %', chave: 'comissaoAgencia', vazio: 0 });
  document.querySelector('#campo-comissao').replaceChildren(comissao);

  atualizarTotais();
  preencherFotos();        // estrutura-imagens.js
  if (chave) document.querySelector(`[data-chave="${CSS.escape(chave)}"]`)?.focus({ preventScroll: true });
}


/* ------------------------------------------------------------
   6. EXPORTAR
   ------------------------------------------------------------ */
const janelaExportar = document.querySelector('#janela-exportar');
const formExportar = document.querySelector('#form-exportar');
const erroExportar = document.querySelector('#erro-exportar');

function criarOpcao(valor, texto) {
  const opcao = criar('option', '', texto);
  opcao.value = valor;
  return opcao;
}

// A estrutura de agora, ou como ela estava no fim de uma fase
function dadosDaVersao(fase) {
  const versao = estrutura.versoes.find((v) => v.fase === fase);
  return versao ? { ...estrutura, ...versao } : estrutura;
}

function atualizarExportar() {
  const { modo, versao, fornecedor } = formExportar.elements;
  const dados = dadosDaVersao(versao.value);
  const escolhido = fornecedor.value;
  const todos = modo.value === 'fornecedor' ? 'Todos (só para uso interno)' : 'Todos';
  const nomes = listarFornecedores(dados);
  fornecedor.replaceChildren(criarOpcao('', todos), ...nomes.map((n) => criarOpcao(n, n)));
  if (nomes.includes(escolhido)) fornecedor.value = escolhido;

  const { incompletas } = calcularGeral(dados, modo.value, fornecedor.value || null);
  erroExportar.textContent = incompletas
    ? `Atenção: ${incompletas} linha(s) incompleta(s) vão sair como "a definir", fora do total.` : '';
}

function abrirExportar(lado) {
  const { versao } = formExportar.elements;
  versao.replaceChildren(
    criarOpcao(estrutura.fase, `${buscarFase(estrutura.fase).rotulo} (atual)`),
    ...[...estrutura.versoes].reverse().map((v) => criarOpcao(v.fase,
      `${buscarFase(v.fase).rotulo} (como estava em ${new Date(v.em).toLocaleDateString('pt-BR')})`)));
  if (faseVista) versao.value = faseVista;        // consultando uma fase: já vem ela
  formExportar.elements.modo.value = lado;
  atualizarExportar();
  janelaExportar.showModal();
}

document.querySelector('#botao-exportar').addEventListener('click', () => abrirExportar(ladoDaTela()));

formExportar.addEventListener('change', atualizarExportar);

formExportar.addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;
  const { modo, versao, fornecedor } = formExportar.elements;
  const dados = dadosDaVersao(versao.value);
  if (listarFornecedores(dados).length === 0) {
    e.preventDefault();
    erroExportar.textContent = 'Adicione pelo menos um serviço antes de exportar.';
    return;
  }
  if (formExportar.elements.formato.value === 'excel') {
    e.preventDefault();          // a janela fecha quando o arquivo ficar pronto
    exportarExcelDaJanela(janelaExportar, e.submitter, erroExportar,
      () => gerarExcelEstrutura(dados, modo.value, fornecedor.value || null));
    return;
  }
  e.preventDefault();            // idem: antes do PDF, as imagens precisam chegar
  const botao = e.submitter;
  if (botao) botao.disabled = true;
  try {
    await gerarPdfEstrutura(dados, modo.value, fornecedor.value || null);
    janelaExportar.close();
  } catch (falha) {
    console.error(falha);
    erroExportar.textContent = 'Não foi possível gerar o PDF. Confira a internet e tente de novo.';
  } finally {
    if (botao) botao.disabled = false;
  }
});


/* ------------------------------------------------------------
   7. INÍCIO
   ------------------------------------------------------------ */
async function iniciar() {
  await exigirLogin();

  evento = await carregarEvento(idEvento);
  if (evento) {
    servicos = await carregarServicosDoEvento(idEvento);
    servico = servicos.find((s) => s.id === idEstrutura && s.tipo === 'estrutura') || null;
  }
  if (!servico) {
    document.querySelector('#estrutura-nao-encontrada').hidden = false;
    return;
  }

  const salva = await carregarEstrutura(servico.id);
  estrutura = salva ? atualizarFormato(salva.dados) : criarEstruturaNova();
  estruturaLida = copiar(estrutura);
  versaoLida = salva ? salva.versao : null;

  try {
    await buscarRoomings();
  } catch {
    // Sem as roomings a página continua; a faixa da Hospedagem avisa
  }

  document.querySelector('#tipo-bloco').append(
    ...Object.entries(TIPOS_BLOCO).map(([chave, tipo]) => criarOpcao(chave, tipo.rotulo)));
  document.querySelector('#estrutura-conteudo').hidden = false;
  mostrarTudo();
  if (salva) limparFotosSemUso();
}

iniciar();
