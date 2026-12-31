/* ============================================================
   CONSTELA EVENTOS — Página "Pastas dos eventos"
   ------------------------------------------------------------
   1. Monta a tabela com todos os eventos
   2. Status editável direto na lista
   3. Busca e filtros (cliente e status)
   4. Janela de novo evento / editar evento
   ============================================================ */


const corpoTabela = document.querySelector('#lista-eventos');
const campoBusca = document.querySelector('#campo-busca');
const avisoVazio = document.querySelector('#sem-resultados');

// Ícones em SVG usados nas linhas da tabela
const ICONE_PASTA = '<path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/>';
const ICONE_LAPIS = '<path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>';


/* ------------------------------------------------------------
   1. MONTAR A TABELA
   Agora os dados (cliente, nome) podem ser DIGITADOS pelos
   agentes. Por isso montamos as linhas com createElement +
   textContent, e não com innerHTML (proteção contra XSS,
   como explicado no evento.js).
   ------------------------------------------------------------ */

// Pequeno "atalho" para criar elementos com classe e texto
function criar(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

// Cria um ícone SVG a partir do desenho (só desenhos NOSSOS)
function criarIcone(desenho, classe) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'currentColor');
  svg.classList.add(classe);
  svg.innerHTML = desenho;
  return svg;
}

function mostrarEventos(lista) {
  corpoTabela.innerHTML = '';

  /*
    Ordena pelo número do evento (0120, 0185, 0186...).
    localeCompare compara textos; com { numeric: true },
    '0194' vem depois de '0193' do jeito que esperamos.
  */
  const ordenados = [...lista].sort((a, b) =>
    a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
  );

  ordenados.forEach((evento) => {
    corpoTabela.appendChild(criarLinha(evento));
  });

  avisoVazio.hidden = lista.length > 0;
}

function criarLinha(evento) {
  const linha = document.createElement('tr');
  const codigo = formatarCodigo(evento);     // '0190' → '0190E'

  // --- Coluna: código ---
  linha.appendChild(criar('td', 'tabela-eventos__codigo', codigo));

  // --- Coluna: evento (link para a página do evento) ---
  /*
    O "?id=0190E" no endereço é um PARÂMETRO (query string):
    todos os eventos usam a MESMA página evento.html, e é o
    parâmetro que diz QUAL evento mostrar.
    encodeURIComponent protege caracteres especiais no endereço.
  */
  const celulaNome = criar('td', 'tabela-eventos__nome');
  const link = criar('a', 'tabela-eventos__link');
  link.href = `evento.html?id=${encodeURIComponent(evento.id)}`;
  link.append(
    criarIcone(ICONE_PASTA, 'tabela-eventos__icone'),
    criar('span', '', `${evento.cliente} - ${evento.nome}`)
  );
  celulaNome.appendChild(link);
  linha.appendChild(celulaNome);

  // --- Coluna: status (editável) ---
  const celulaStatus = criar('td', 'tabela-eventos__status');
  celulaStatus.appendChild(criarSeletorStatus(evento));
  linha.appendChild(celulaStatus);

  // --- Coluna: data ---
  linha.appendChild(criar('td', 'tabela-eventos__data', formatarData(evento.data)));

  // --- Coluna: proximidade ---
  const celulaProx = criar('td', 'tabela-eventos__proximidade');
  const proximidade = calcularProximidade(evento.data);
  if (proximidade) {
    const bolinha = criar('span', `proximidade ${proximidade.classe}`);
    bolinha.title = proximidade.texto;   // aparece ao passar o mouse
    bolinha.appendChild(criar('span', 'visualmente-oculto', proximidade.texto));
    celulaProx.appendChild(bolinha);
  } else {
    celulaProx.appendChild(criar('span', 'visualmente-oculto', 'Sem data'));
  }
  linha.appendChild(celulaProx);

  // --- Coluna: botão editar (lápis) ---
  const celulaAcoes = criar('td', 'tabela-eventos__acoes');
  const botaoEditar = criar('button', 'botao-icone');
  botaoEditar.type = 'button';
  botaoEditar.setAttribute('aria-label', `Editar evento ${codigo}`);
  botaoEditar.title = 'Editar evento';
  botaoEditar.appendChild(criarIcone(ICONE_LAPIS, 'botao-icone__svg'));
  botaoEditar.addEventListener('click', () => abrirJanelaEvento(evento));
  celulaAcoes.appendChild(botaoEditar);
  linha.appendChild(celulaAcoes);

  return linha;
}


/* ------------------------------------------------------------
   2. STATUS EDITÁVEL NA LISTA
   Usamos um <select> estilizado como "etiqueta" colorida.
   Ao trocar a opção, o evento 'change' dispara: atualizamos
   o evento, salvamos e trocamos a cor da etiqueta.
   ------------------------------------------------------------ */
function criarSeletorStatus(evento) {
  const seletor = document.createElement('select');
  seletor.className = `status status--seletor ${classeDoStatus(evento.status)}`;
  /*
    Obs.: se um filtro de status estiver ativo e você mudar o
    status aqui, a linha NÃO some na hora (seria estranho ela
    "fugir" da tela enquanto você clica). Ela sai da lista na
    próxima vez que os filtros forem aplicados.
  */
  // Sem <label> visível na tabela, o aria-label diz o que é
  seletor.setAttribute('aria-label', `Status do evento ${formatarCodigo(evento)}`);

  STATUS_EVENTO.forEach((status) => {
    const opcao = criar('option', '', status);
    opcao.value = status;
    opcao.selected = status === evento.status;   // marca o status atual
    seletor.appendChild(opcao);
  });

  seletor.addEventListener('change', async () => {
    const anterior = evento.status;
    evento.status = seletor.value;
    // Troca a classe de cor: remove a antiga, coloca a nova
    seletor.className = `status status--seletor ${classeDoStatus(evento.status)}`;

    /*
      try/catch: "tente salvar; se der erro, desfaça".
      Assim a tela nunca mostra um status que não foi salvo.
    */
    try {
      avisar('salvando');
      await atualizarEvento(evento.id, { status: evento.status });
      avisar('salvo');
    } catch {
      evento.status = anterior;
      seletor.value = anterior;
      seletor.className = `status status--seletor ${classeDoStatus(anterior)}`;
    }
  });

  return seletor;
}


/* ------------------------------------------------------------
   3. BUSCA E FILTROS
   Os três funcionam JUNTOS: um evento só aparece se passar
   na busca E no filtro de cliente E no filtro de status.
   ------------------------------------------------------------ */
const filtroCliente = document.querySelector('#filtro-cliente');
const filtroStatus = document.querySelector('#filtro-status');
const botaoLimpar = document.querySelector('#limpar-filtros');
const contador = document.querySelector('#contador-eventos');

// Opções do filtro de status: vêm da lista oficial (dados.js)
STATUS_EVENTO.forEach((status) => {
  const opcao = criar('option', '', status);
  opcao.value = status;
  filtroStatus.appendChild(opcao);
});

/*
  Opções do filtro de cliente: os clientes que EXISTEM na
  lista, sem repetir e em ordem alfabética.
  Chamamos de novo sempre que um evento é criado/editado
  (pode ter surgido um cliente novo).
*/
function atualizarFiltroCliente() {
  const selecionado = filtroCliente.value;   // guarda a escolha atual

  // Remove as opções antigas, MENOS a primeira ("Todos os clientes")
  while (filtroCliente.options.length > 1) {
    filtroCliente.remove(1);
  }

  listarClientes().forEach((cliente) => {
    const opcao = criar('option', '', cliente);
    opcao.value = cliente;
    filtroCliente.appendChild(opcao);
  });

  /*
    Devolve a escolha anterior, se o cliente ainda existir.
    Se não existir mais (ex.: foi renomeado), volta para "Todos".
  */
  filtroCliente.value = listarClientes().includes(selecionado) ? selecionado : '';
}

/*
  Lista de clientes únicos.
  new Set(...) cria um "conjunto": uma coleção que NÃO aceita
  itens repetidos. O [... ] transforma de volta em array.
*/
function listarClientes() {
  return [...new Set(EVENTOS.map((e) => e.cliente))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function aplicarFiltros() {
  const termo = campoBusca.value.trim().toLowerCase();
  const cliente = filtroCliente.value;     // '' = todos
  const status = filtroStatus.value;       // '' = todos

  /*
    .filter() cria uma NOVA lista só com os itens em que a
    função devolver true. Cada "if" abaixo é uma regra: se o
    evento NÃO passar nela, devolvemos false (fica de fora).
  */
  const filtrados = EVENTOS.filter((evento) => {
    // Filtro de cliente (só vale se algum cliente foi escolhido)
    if (cliente && evento.cliente !== cliente) return false;

    // Filtro de status
    if (status && evento.status !== status) return false;

    // Busca: juntamos código, cliente e nome num texto só
    const textoCompleto = `${formatarCodigo(evento)} ${evento.cliente} ${evento.nome}`.toLowerCase();
    return textoCompleto.includes(termo);
  });

  mostrarEventos(filtrados);

  // Contador: "1 evento" ou "5 eventos" (singular/plural)
  const total = filtrados.length;
  contador.textContent = `${total} ${total === 1 ? 'evento' : 'eventos'}`;

  // Mostra o "Limpar filtros" só se algo estiver ativo
  botaoLimpar.hidden = !(termo || cliente || status);

  // Destaca visualmente os filtros que estão em uso
  filtroCliente.classList.toggle('filtros__campo--ativo', cliente !== '');
  filtroStatus.classList.toggle('filtros__campo--ativo', status !== '');
}

/*
  'input'  → dispara a cada tecla digitada (busca)
  'change' → dispara quando uma opção é escolhida (selects)
*/
campoBusca.addEventListener('input', aplicarFiltros);
filtroCliente.addEventListener('change', aplicarFiltros);
filtroStatus.addEventListener('change', aplicarFiltros);

botaoLimpar.addEventListener('click', () => {
  campoBusca.value = '';
  filtroCliente.value = '';
  filtroStatus.value = '';
  aplicarFiltros();
  campoBusca.focus();   // devolve o foco para a busca
});


/* ------------------------------------------------------------
   4. JANELA NOVO / EDITAR EVENTO
   ------------------------------------------------------------ */
const janela = document.querySelector('#janela-evento');
const form = document.querySelector('#form-evento');
const tituloJanela = document.querySelector('#janela-evento-titulo');
const botaoSalvar = document.querySelector('#botao-salvar-evento');
const erro = document.querySelector('#erro-evento');

const campos = {
  numero: document.querySelector('#campo-numero'),
  cliente: document.querySelector('#campo-cliente'),
  nome: document.querySelector('#campo-nome'),
  data: document.querySelector('#campo-data'),
  status: document.querySelector('#campo-status'),
};

/*
  Guarda QUAL evento está sendo editado.
  null = estamos criando um evento novo.
*/
let eventoEmEdicao = null;

// Cria as opções do <select> de status da janela
STATUS_EVENTO.forEach((status) => {
  const opcao = criar('option', '', status);
  opcao.value = status;
  campos.status.appendChild(opcao);
});

// Sugestões de clientes no formulário: os que já existem
function atualizarSugestoesClientes() {
  const lista = document.querySelector('#sugestoes-clientes');
  lista.innerHTML = '';
  listarClientes().forEach((cliente) => {   // função da parte 3
    const opcao = document.createElement('option');
    opcao.value = cliente;
    lista.appendChild(opcao);
  });
}

/*
  Abre a janela.
  - Sem parâmetro → modo "novo evento" (campos vazios).
  - Com um evento → modo "editar" (campos preenchidos).
*/
function abrirJanelaEvento(evento = null) {
  eventoEmEdicao = evento;
  erro.textContent = '';
  atualizarSugestoesClientes();

  if (evento) {
    tituloJanela.textContent = `Editar evento ${formatarCodigo(evento)}`;
    botaoSalvar.textContent = 'Salvar alterações';
    campos.numero.value = evento.numero;
    campos.cliente.value = evento.cliente;
    campos.nome.value = evento.nome;
    campos.data.value = evento.data || '';     // || '' = se for null, usa vazio
    campos.status.value = evento.status;
  } else {
    tituloJanela.textContent = 'Novo evento';
    botaoSalvar.textContent = 'Adicionar evento';
    form.reset();                              // limpa todos os campos
    campos.status.value = 'Orçamento';         // status inicial padrão
  }

  janela.showModal();
}

document.querySelector('#botao-novo-evento')
  .addEventListener('click', () => abrirJanelaEvento());

/*
  Ao enviar o formulário: validar, salvar no banco e redesenhar.
  Como salvar leva um instante, SEMPRE seguramos a janela
  aberta (preventDefault) e só fechamos (janela.close()) depois
  que o banco confirmar. Se der erro, ela continua aberta.
*/
form.addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;
  e.preventDefault();

  // Lê e padroniza os valores (maiúsculas, como no SharePoint)
  const dados = {
    numero: padronizarNumero(campos.numero.value),
    cliente: campos.cliente.value.trim().toUpperCase(),
    nome: campos.nome.value.trim().toUpperCase(),
    data: campos.data.value || null,           // vazio vira null (sem data)
    status: campos.status.value,
  };

  // --- Validações ---
  if (dados.numero === '0000' || !campos.numero.value.trim()) {
    return mostrarErro(e, 'Digite o número do evento.');
  }
  if (!dados.cliente || !dados.nome) {
    return mostrarErro(e, 'Preencha o cliente e o nome do evento.');
  }

  // Número repetido? (ignorando o próprio evento, se for edição)
  const repetido = EVENTOS.some((ev) =>
    ev.numero === dados.numero && ev !== eventoEmEdicao
  );
  if (repetido) {
    return mostrarErro(e, `Já existe um evento ${formatarCodigo(dados)}.`);
  }

  // --- Salvar no banco ---
  botaoSalvar.disabled = true;               // evita clique duplo
  const textoBotao = botaoSalvar.textContent;
  botaoSalvar.textContent = 'Salvando...';
  try {
    if (eventoEmEdicao) {
      // Envia só o que MUDOU: assim não desfazemos o que outra
      // pessoa alterou nos outros campos deste mesmo evento.
      const mudancas = {};
      Object.keys(dados).forEach((campo) => {
        if (dados[campo] !== eventoEmEdicao[campo]) mudancas[campo] = dados[campo];
      });
      if (Object.keys(mudancas).length > 0) await atualizarEvento(eventoEmEdicao.id, mudancas);
      /*
        Object.assign(destino, origem) copia as chaves de
        "dados" para dentro do evento existente. O id NÃO muda,
        então as pastas do evento continuam ligadas a ele.
      */
      Object.assign(eventoEmEdicao, dados);
    } else {
      // O banco cria o id e devolve o evento completo
      const novo = await inserirEvento(dados);
      EVENTOS.push(novo);
    }
    janela.close();
    avisar('salvo');
    atualizarFiltroCliente();   // pode ter surgido um cliente novo
    aplicarFiltros();           // redesenha a tabela (respeitando busca e filtros)
  } catch (falha) {
    erro.textContent = falha.message;      // mostra o erro dentro da janela
  } finally {
    // "finally" roda sempre, dando certo ou errado
    botaoSalvar.disabled = false;
    botaoSalvar.textContent = textoBotao;
  }
});

function mostrarErro(evento, mensagem) {
  evento.preventDefault();       // não fecha a janela
  erro.textContent = mensagem;
}


/* ------------------------------------------------------------
   INÍCIO: confere o login, busca os eventos e monta a tabela
   ------------------------------------------------------------ */
async function iniciar() {
  await exigirLogin();
  document.querySelector('#sufixo-numero').textContent = AGENCIA.sufixo_evento;
  await carregarEventos();
  atualizarFiltroCliente();
  aplicarFiltros();
}

iniciar();
