/* ============================================================
   CONSTELA EVENTOS — Página de UM evento
   ------------------------------------------------------------
   1. Descobre qual evento mostrar (pelo endereço da página)
   2. Preenche os dados do evento na tela
   3. Define os TIPOS de serviço que podem ser adicionados
   4. Os serviços do evento (vêm do banco)
   5. Desenha os cartões dos serviços
   6. Botão "Adicionar" e seu menu de opções
   7. Janela que pede o nome (pasta, estrutura) e o link da pasta
   8. Resumo financeiro
   ============================================================ */


/* ------------------------------------------------------------
   1. QUAL EVENTO?
   window.location.search = a parte "?id=0190E" do endereço.
   URLSearchParams é uma ferramenta do navegador que "lê"
   esses parâmetros para nós.
   ------------------------------------------------------------ */
const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('id');              // ex.: '0190E'
let evento = null;        // preenchido no início, quando o banco responder


/* ------------------------------------------------------------
   2. PREENCHER OS DADOS DO EVENTO
   ------------------------------------------------------------ */
function mostrarDadosDoEvento() {
  const codigo = formatarCodigo(evento);   // '0190' → '0190E' (dados.js)
  document.title = `${codigo} - ${evento.nome} | Constela Eventos`;
  document.querySelector('#trilha-evento').textContent = codigo;
  document.querySelector('#evento-codigo').textContent = `${codigo} · ${evento.cliente}`;
  document.querySelector('#evento-nome').textContent = evento.nome;
  document.querySelector('#evento-data').textContent = formatarData(evento.data);

  const status = document.querySelector('#evento-status');
  status.textContent = evento.status;
  status.classList.add(classeDoStatus(evento.status));

  const proximidade = calcularProximidade(evento.data);
  document.querySelector('#evento-proximidade').innerHTML = proximidade
    ? `<span class="proximidade ${proximidade.classe}" aria-hidden="true"></span> ${proximidade.texto}`
    : 'Sem data definida';
}


/* ------------------------------------------------------------
   3. TIPOS DE SERVIÇO
   Um OBJETO que funciona como "catálogo". Cada chave
   (pasta, rooming...) é um tipo, com suas características:
     rotulo   → nome que aparece na tela
     descricao→ texto curto no cartão
     icone    → desenho em SVG
     cor      → cor de destaque do cartão (classe CSS)
     unico    → true = só pode existir UM por evento
                (Rooming List e Estrutura NÃO são únicas: um
                evento pode ter vários hotéis ou orçamentos)
     emBreve  → true = ainda sem funcionalidade

   Para criar um tipo novo no futuro, basta adicionar aqui:
   o menu e os cartões se adaptam sozinhos!
   ------------------------------------------------------------ */
const TIPOS = {
  pasta: {
    rotulo: 'Pasta',
    descricao: 'Clique para colar o link',
    cor: 'estrela',
    unico: false,
    emBreve: false,
    icone: '<path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/>',
  },
  rooming: {
    rotulo: 'Rooming List',
    descricao: 'Hospedagem e quartos',
    cor: 'escuro',
    unico: false,
    emBreve: false,
    icone: '<path d="M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z"/>',
  },
  estrutura: {
    rotulo: 'Estrutura de Evento',
    descricao: 'Proposta, serviços e fechamento',
    cor: 'suave',
    unico: false,
    emBreve: false,
    icone: '<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>',
  },
  malha: {
    rotulo: 'Malha Aérea',
    descricao: 'Chegadas e saídas',
    cor: 'escuro',
    unico: true,
    emBreve: false,
    icone: '<path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
  },
  contatos: {
    rotulo: 'Registro de contatos',
    descricao: 'Quem procurou a equipe',
    cor: 'suave',
    unico: true,
    emBreve: false,
    icone: '<path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>',
  },
  vendas: {
    rotulo: 'Lista de vendas',
    descricao: 'Quem comprou e como pagou',
    cor: 'estrela',
    unico: true,
    emBreve: false,
    icone: '<path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7.2 14.6l.9-1.6h7.4c.8 0 1.4-.4 1.8-1l3.9-7L19.4 4l-3.9 7h-7L4.3 2H1v2h2l3.6 7.6L5.2 14c-.7 1.3.3 3 1.8 3h12v-2H7.4c-.1 0-.2-.1-.2-.4z"/>',
  },
  credenciamento: {
    rotulo: 'Credenciamento',
    descricao: 'Chegada e entrega de itens',
    cor: 'escuro',
    unico: true,
    emBreve: false,
    icone: '<path d="M19 3h-4.18a3 3 0 0 0-5.64 0H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-2 14-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>',
  },
};


/* ------------------------------------------------------------
   4. OS SERVIÇOS DESTE EVENTO
   Vêm do banco (tabela "servicos"), carregados no início.
   As funções que falam com o banco ficam no dados.js.
   ------------------------------------------------------------ */

// A lista de serviços deste evento. Ex.:
// [ { id: '3f2a...', tipo: 'pasta', nome: 'CONTRATOS', link: 'https://...' },
//   { id: '9b1c...', tipo: 'rooming', nome: 'Hotel Estrela do Mar' } ]
let servicos = [];

// Dados das rooming lists deste evento (para o resumo dos cartões)
// { idDoServico: { hotel, quartos, ... } }
let roomingsDoEvento = {};

// Totais da malha aérea: { in: 490, out: 446 }
// (null = o evento não tem malha, ou não deu para contar)
let totaisDaMalha = null;

// Os tipos que são listas de pessoas, e como contar cada um
const LISTAS_DE_PESSOAS = {
  contatos: ['contato', 'contatos'],
  vendas: ['venda', 'vendas'],
  credenciamento: ['pessoa', 'pessoas'],
};

// Quantas há em cada lista: { contatos: 30, vendas: 12 }
const totaisDasListas = {};

// O mesmo para as estruturas: { idDoServico: { fase, blocos, ... } }
let estruturasDoEvento = {};


/* ------------------------------------------------------------
   5. DESENHAR OS CARTÕES
   ------------------------------------------------------------ */
const listaServicos = document.querySelector('#lista-servicos');
const avisoVazio = document.querySelector('#servicos-vazio');

function mostrarServicos() {
  listaServicos.innerHTML = '';

  /*
    Ordenamos: primeiro os serviços (Rooming, Malha...) na
    ordem do catálogo, depois as pastas em ordem alfabética.
    .sort() recebe uma função que compara dois itens (a, b):
    número negativo = "a vem antes"; positivo = "b vem antes".
  */
  const ordemTipos = Object.keys(TIPOS);   // ['pasta', 'rooming', ...]
  const ordenados = [...servicos].sort((a, b) => {
    if (a.tipo === 'pasta' && b.tipo === 'pasta') {
      return a.nome.localeCompare(b.nome, 'pt-BR');   // A → Z
    }
    if (a.tipo === 'pasta') return 1;    // pastas vão pro fim
    if (b.tipo === 'pasta') return -1;
    return ordemTipos.indexOf(a.tipo) - ordemTipos.indexOf(b.tipo);
  });
  // ↑ [...servicos] cria uma CÓPIA da lista, para não
  //   bagunçar a ordem original.

  ordenados.forEach((servico) => {
    listaServicos.appendChild(criarCartao(servico));
  });

  avisoVazio.hidden = servicos.length > 0;
  // O resumo financeiro soma as estruturas: sem nenhuma, não há o que mostrar
  document.querySelector('#botao-financeiro').hidden = !servicos.some((s) => s.tipo === 'estrutura');
  atualizarOpcoes();   // desativa no menu os serviços únicos já criados
}

/*
  Cria o cartão de UM serviço usando createElement.

  ⚠ SEGURANÇA: o nome da pasta é DIGITADO pelo usuário. Se
  usássemos innerHTML com esse texto, alguém poderia digitar
  um código malicioso e ele seria executado (ataque chamado
  XSS). Com .textContent, o texto é sempre tratado como
  texto puro. Regra: dado do usuário → textContent.
*/
function criarCartao(servico) {
  const tipo = TIPOS[servico.tipo];

  const item = document.createElement('li');
  item.className = `cartao cartao--${tipo.cor}`;

  // O cartão inteiro é um BOTÃO (clicável e acessível pelo teclado).
  // A pasta com link é um <a>: leva para outro site, em outra aba
  const link = servico.tipo === 'pasta' && arrumarLink(servico.link);
  const botao = document.createElement(link ? 'a' : 'button');
  botao.className = 'cartao__botao';
  if (link) {
    botao.href = link;
    botao.target = '_blank';
    botao.rel = 'noopener noreferrer';     // o outro site não recebe nada desta página
  } else {
    botao.type = 'button';
    botao.addEventListener('click', () => abrirServico(servico));
  }

  // Ícone: o SVG vem do NOSSO catálogo (seguro usar innerHTML)
  const icone = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icone.setAttribute('viewBox', '0 0 24 24');
  icone.setAttribute('aria-hidden', 'true');
  icone.setAttribute('fill', 'currentColor');
  icone.classList.add('cartao__icone');
  icone.innerHTML = tipo.icone;

  const nome = document.createElement('span');
  nome.className = 'cartao__nome';
  nome.textContent = servico.nome;          // ← textContent: seguro!

  const descricao = document.createElement('span');
  descricao.className = 'cartao__descricao';
  descricao.textContent = tipo.emBreve ? 'Em breve' : descricaoDoCartao(servico, tipo);

  botao.append(icone, nome, descricao);

  // Botão de excluir (o "x" no canto)
  const excluir = document.createElement('button');
  excluir.type = 'button';
  excluir.className = 'cartao__excluir';
  excluir.setAttribute('aria-label', `Excluir ${servico.nome}`);
  excluir.textContent = '×';
  excluir.addEventListener('click', () => excluirServico(servico));

  item.append(botao, excluir);

  if (servico.tipo === 'pasta') {
    const editar = document.createElement('button');
    editar.type = 'button';
    editar.className = 'cartao__excluir cartao__editar';
    editar.setAttribute('aria-label', `Editar nome e link de ${servico.nome}`);
    editar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
    editar.addEventListener('click', () => abrirJanelaNome('pasta', servico));
    excluir.before(editar);
  }
  return item;
}

/*
  Texto pequeno do cartão. Para a Rooming List, mostramos um
  resumo: "12 quartos · 30 hóspedes" (carregado no início).
  Para a Estrutura, a fase e o total do cliente: assim dá para
  comparar dois orçamentos sem abrir nenhum.
*/
function descricaoDoCartao(servico, tipo) {
  if (servico.tipo === 'pasta') {
    const link = arrumarLink(servico.link);
    return link ? `Abre ${lugarDoLink(link)}` : tipo.descricao;
  }
  if (servico.tipo === 'malha' && totaisDaMalha) {
    const { in: chegadas, out: saidas } = totaisDaMalha;
    if (chegadas + saidas === 0) return 'Clique para montar a malha';
    return `${chegadas} ${chegadas === 1 ? 'chegada' : 'chegadas'} · ${saidas} ${saidas === 1 ? 'saída' : 'saídas'}`;
  }
  if (servico.tipo === 'estrutura') {
    const estrutura = estruturasDoEvento[servico.id];
    if (!estrutura) return tipo.descricao;
    // buscarFase e calcularGeral ficam no estrutura-calculos.js
    const { total } = calcularGeral(estrutura, 'cliente');
    return `${buscarFase(estrutura.fase).rotulo} · ${formatarMoeda(total)}`;
  }
  if (servico.tipo in totaisDasListas) {
    const total = totaisDasListas[servico.tipo];
    if (total === 0) return tipo.descricao;
    const [um, varios] = LISTAS_DE_PESSOAS[servico.tipo];
    return `${total} ${total === 1 ? um : varios}`;
  }
  if (servico.tipo !== 'rooming') return tipo.descricao;

  const rooming = roomingsDoEvento[servico.id];
  if (!rooming || !rooming.hotel) return 'Clique para configurar o hotel';

  const quartos = rooming.quartos.length;
  const hospedes = rooming.quartos
    .flatMap((q) => q.hospedes)              // junta os hóspedes de todos os quartos
    .filter((h) => h.nome.trim() !== '').length;
  return `${quartos} ${quartos === 1 ? 'quarto' : 'quartos'} · ${hospedes} ${hospedes === 1 ? 'hóspede' : 'hóspedes'}`;
}

/*
  Endereço da página de uma Rooming List. Levamos DOIS ids:
  o do evento (para mostrar cliente, código...) e o do serviço
  (para saber QUAL das rooming lists abrir).
*/
function enderecoDaRooming(servico) {
  return `rooming.html?evento=${encodeURIComponent(idEvento)}&rooming=${servico.id}`;
}

// Endereço da página da Estrutura do evento (mesma ideia)
function enderecoDaEstrutura(servico) {
  return `estrutura.html?evento=${encodeURIComponent(idEvento)}&estrutura=${servico.id}`;
}

// Endereço da página da Malha Aérea (mesma ideia)
function enderecoDaMalha(servico) {
  return `malha.html?evento=${encodeURIComponent(idEvento)}&malha=${servico.id}`;
}

// Contatos, vendas e credenciamento: a página tem o nome do tipo
function enderecoDaLista(servico) {
  return `${servico.tipo}.html?evento=${encodeURIComponent(idEvento)}&${servico.tipo}=${servico.id}`;
}

/*
  Confere o link colado e devolve o endereço completo, ou '' se
  não servir. Só aceita https: um "javascript:..." rodaria código
  na página de quem clicasse.
*/
function arrumarLink(texto) {
  const colado = (texto || '').trim();
  if (!colado || /\s/.test(colado)) return '';
  try {
    // Sem o "https://" na frente? Completa
    const endereco = new URL(/^[a-z][a-z0-9+.-]*:/i.test(colado) ? colado : `https://${colado}`);
    return endereco.protocol === 'https:' && endereco.hostname.includes('.') ? endereco.href : '';
  } catch {
    return '';                               // não é um endereço
  }
}

function lugarDoLink(link) {
  const { hostname } = new URL(link);
  if (hostname.endsWith('.sharepoint.com')) return 'no SharePoint';
  if (hostname === 'drive.google.com' || hostname === 'docs.google.com') return 'no Google Drive';
  return `em ${hostname.replace(/^www\./, '')}`;
}

// O que acontece ao clicar num cartão
function abrirServico(servico) {
  const tipo = TIPOS[servico.tipo];
  if (tipo.emBreve) {
    alert(`"${tipo.rotulo}" ainda está em desenvolvimento.`);
  } else if (servico.tipo === 'rooming') {
    // window.location.href = "vá para este endereço"
    window.location.href = enderecoDaRooming(servico);
  } else if (servico.tipo === 'estrutura') {
    window.location.href = enderecoDaEstrutura(servico);
  } else if (servico.tipo === 'malha') {
    window.location.href = enderecoDaMalha(servico);
  } else if (servico.tipo in LISTAS_DE_PESSOAS) {
    window.location.href = enderecoDaLista(servico);
  } else {
    abrirJanelaNome('pasta', servico);     // pasta ainda sem link: pede o link
  }
}

async function excluirServico(servico) {
  // Na Rooming List, avisamos quantos quartos serão perdidos
  let aviso = `Excluir "${servico.nome}"?`;
  if (servico.tipo === 'rooming') {
    const rooming = roomingsDoEvento[servico.id];
    const quartos = rooming ? rooming.quartos.length : 0;
    if (quartos > 0) {
      aviso += `\n\nOs ${quartos} quartos cadastrados nela também serão apagados.`;
    }
  }

  if (servico.tipo === 'pasta') {
    aviso += '\n\nSó o atalho sai daqui. Os arquivos continuam no SharePoint ou no Google Drive.';
  }

  if (servico.tipo === 'estrutura') {
    aviso += '\n\nTodos os serviços e valores cadastrados nela também serão apagados.';
  }

  if (servico.tipo === 'malha') {
    aviso += '\n\nTodas as chegadas e saídas cadastradas nela, e a lista de transfer, também serão apagadas.';
  }

  if (servico.tipo === 'contatos') {
    aviso += '\n\nTodos os contatos dele também serão apagados. As vendas continuam na Lista de vendas.';
  }
  if (servico.tipo === 'vendas') {
    aviso += '\n\nTodas as vendas cadastradas nela também serão apagadas.';
  }
  if (servico.tipo === 'credenciamento') {
    aviso += '\n\nA lista de pessoas, as chegadas, os itens e as entregas também serão apagados.';
  }

  // confirm() abre uma janelinha com OK/Cancelar e devolve true/false
  const certeza = confirm(aviso);
  if (!certeza) return;

  try {
    avisar('salvando');
    // O banco apaga junto a rooming do serviço ("cascade")
    await excluirServicoDoBanco(servico.id);
    // Mantém na tela todos, MENOS o que tem esse id
    servicos = servicos.filter((s) => s.id !== servico.id);
    delete roomingsDoEvento[servico.id];
    if (servico.tipo === 'malha') totaisDaMalha = null;
    delete totaisDasListas[servico.tipo];
    delete estruturasDoEvento[servico.id];
    mostrarServicos();
    avisar('salvo');
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
}

// Cria o serviço no banco (ele gera o id) e mostra o cartão
async function adicionarServico(tipoChave, nome) {
  avisar('salvando');
  const novo = await inserirServico(idEvento, tipoChave, nome);
  servicos.push(novo);
  mostrarServicos();
  avisar('salvo');
  return novo;
}


/* ------------------------------------------------------------
   6. BOTÃO "ADICIONAR" E SEU MENU
   ------------------------------------------------------------ */
const botaoAdicionar = document.querySelector('#botao-adicionar');
const listaOpcoes = document.querySelector('#opcoes-adicionar');

function abrirOpcoes(abrir) {
  listaOpcoes.hidden = !abrir;
  botaoAdicionar.setAttribute('aria-expanded', abrir);
}

botaoAdicionar.addEventListener('click', () => {
  abrirOpcoes(listaOpcoes.hidden);   // se está escondido, abre; senão, fecha
});

// Fecha ao clicar fora ou apertar Esc (igual ao menu hambúrguer)
document.addEventListener('click', (e) => {
  if (!botaoAdicionar.contains(e.target) && !listaOpcoes.contains(e.target)) {
    abrirOpcoes(false);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') abrirOpcoes(false);
});

/*
  Cria uma opção no menu para cada tipo do catálogo.
  Object.entries(TIPOS) devolve pares [chave, valor]:
  [ ['pasta', {...}], ['rooming', {...}], ... ]
*/
function montarOpcoes() {
  Object.entries(TIPOS).forEach(([chave, tipo]) => {
    const item = document.createElement('li');
    const opcao = document.createElement('button');
    opcao.type = 'button';
    opcao.className = 'adicionar__opcao';
    opcao.dataset.tipo = chave;    // vira o atributo data-tipo="pasta" no HTML
    opcao.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${tipo.icone}</svg>
      <span>${tipo.rotulo}</span>
      ${tipo.emBreve ? '<small>Em breve</small>' : ''}
    `;

    opcao.addEventListener('click', async () => {
      abrirOpcoes(false);
      if (JANELAS_DE_NOME[chave]) {
        abrirJanelaNome(chave);           // pasta e estrutura precisam de um nome
        return;
      }
      botaoAdicionar.disabled = true;     // evita criar dois com clique duplo
      try {
        const novo = await adicionarServico(chave, tipo.rotulo);   // usa o próprio rótulo
        // Rooming: já abre a página dela (lá, a janela "Dados do
        // hotel" abre sozinha, porque ainda não há hotel)
        if (chave === 'rooming') window.location.href = enderecoDaRooming(novo);
        if (chave === 'malha') window.location.href = enderecoDaMalha(novo);
        if (chave in LISTAS_DE_PESSOAS) window.location.href = enderecoDaLista(novo);
      } catch {
        // o aviso de erro já apareceu (tratarErro, no sessao.js)
      } finally {
        botaoAdicionar.disabled = false;
      }
    });

    item.appendChild(opcao);
    listaOpcoes.appendChild(item);
  });
}

/*
  Serviços "únicos" que já existem ficam DESATIVADOS no menu
  (não dá para criar 2 Malhas Aéreas no mesmo evento).
  .some() devolve true se PELO MENOS UM item cumprir a condição.
*/
function atualizarOpcoes() {
  listaOpcoes.querySelectorAll('.adicionar__opcao').forEach((opcao) => {
    const chave = opcao.dataset.tipo;
    const jaExiste = servicos.some((s) => s.tipo === chave);
    opcao.disabled = TIPOS[chave].unico && jaExiste;
  });
}


/* ------------------------------------------------------------
   7. JANELA QUE PEDE O NOME
   A mesma janela serve para pasta e para estrutura: só os
   textos mudam, e eles ficam neste catálogo. A pasta pede também
   o link, e a janela dela serve para criar e para editar.
     preparar → ajusta o nome digitado antes de salvar
   ------------------------------------------------------------ */
const JANELAS_DE_NOME = {
  pasta: {
    titulo: 'Nova pasta',
    rotulo: 'Nome da pasta',
    exemplo: 'Ex.: CONTRATOS',
    botao: 'Criar pasta',
    sugestoes: 'sugestoes-pastas',
    preparar: (nome) => nome.toUpperCase(),    // MAIÚSCULAS, como no SharePoint
    vazio: 'Digite um nome para a pasta.',
    repetido: (nome) => `Já existe uma pasta "${nome}" neste evento.`,
  },
  estrutura: {
    titulo: 'Nova estrutura',
    rotulo: 'Nome da estrutura (o hotel ou o lugar do orçamento)',
    exemplo: 'Ex.: Hotel Estrela do Mar',
    botao: 'Criar estrutura',
    sugestoes: '',
    preparar: (nome) => nome,
    vazio: 'Digite um nome para a estrutura.',
    repetido: (nome) => `Já existe uma estrutura "${nome}" neste evento.`,
  },
};

const janelaNome = document.querySelector('#janela-nome');
const formNome = document.querySelector('#form-nome');
const campoNome = document.querySelector('#nome-servico');
const erroNome = document.querySelector('#erro-nome');
const campoLink = document.querySelector('#link-pasta');
let tipoDaJanela = 'pasta';      // qual dos dois a janela está criando
let pastaEmEdicao = null;        // null = criando

// Preenche as sugestões (<option>) do <datalist>
PASTAS_SUGERIDAS.forEach((nome) => {
  const opcao = document.createElement('option');
  opcao.value = nome;
  document.querySelector('#sugestoes-pastas').appendChild(opcao);
});

function abrirJanelaNome(tipo, pasta = null) {
  const textos = JANELAS_DE_NOME[tipo];
  tipoDaJanela = tipo;
  pastaEmEdicao = pasta;
  document.querySelector('#janela-nome-titulo').textContent = pasta ? 'Editar pasta' : textos.titulo;
  document.querySelector('#rotulo-nome').textContent = textos.rotulo;
  document.querySelector('#criar-nome').textContent = pasta ? 'Salvar' : textos.botao;
  document.querySelector('#parte-link').hidden = tipo !== 'pasta';
  campoLink.required = tipo === 'pasta';
  campoNome.placeholder = textos.exemplo;
  // O campo mostra tudo em maiúsculas; esta classe desliga isso
  campoNome.classList.toggle('janela__campo--normal', tipo !== 'pasta');
  campoNome.setAttribute('list', textos.sugestoes);
  campoNome.value = pasta ? pasta.nome : '';
  campoLink.value = pasta ? pasta.link || '' : '';
  erroNome.textContent = '';
  janelaNome.showModal();        // abre a <dialog> como janela "modal"
  if (pasta) campoLink.focus();  // o nome já existe: o que falta é o link
}

document.querySelector('#cancelar-nome').addEventListener('click', () => janelaNome.close());

/*
  'submit' acontece ao clicar em Criar ou apertar Enter.
  e.submitter = o botão que enviou.
  e.preventDefault() = "não feche a janela ainda".
*/
formNome.addEventListener('submit', async (e) => {
  e.preventDefault();       // fecha só depois que o banco confirmar

  const tipo = tipoDaJanela;
  const textos = JANELAS_DE_NOME[tipo];
  const nome = textos.preparar(campoNome.value.trim());

  if (!nome) {
    erroNome.textContent = textos.vazio;
    return;
  }
  const editada = pastaEmEdicao;
  if (nomeJaUsado(servicos, tipo, nome, editada?.id)) {
    erroNome.textContent = textos.repetido(nome);
    return;
  }
  const link = tipo === 'pasta' ? arrumarLink(campoLink.value) : '';
  if (tipo === 'pasta' && !link) {
    erroNome.textContent = 'Este link não funciona. Abra a pasta no SharePoint ou no Google Drive, copie o link e cole aqui.';
    return;
  }

  if (e.submitter) e.submitter.disabled = true;    // evita clique duplo
  try {
    if (tipo === 'pasta') {
      avisar('salvando');
      if (editada) {
        await salvarPasta(editada.id, nome, link);
        Object.assign(editada, { nome, link });
      } else {
        servicos.push(await inserirPasta(idEvento, nome, link));
      }
      mostrarServicos();
      avisar('salvo');
      janelaNome.close();
      return;
    }
    const novo = await adicionarServico(tipo, nome);
    janelaNome.close();
    window.location.href = enderecoDaEstrutura(novo);
  } catch (falha) {
    erroNome.textContent = falha.message;
  } finally {
    if (e.submitter) e.submitter.disabled = false;
  }
});


/* ------------------------------------------------------------
   8. RESUMO FINANCEIRO
   Soma os serviços das estruturas do evento. As contas e a
   tabela ficam no resumo-financeiro.js.
   ------------------------------------------------------------ */
const janelaFinanceiro = document.querySelector('#janela-financeiro');
const escolhaEstruturas = document.querySelector('#financeiro-estruturas');

// Os cartões de estrutura que já têm dados salvos
function estruturasComDados() {
  return servicos.filter((s) => s.tipo === 'estrutura' && estruturasDoEvento[s.id]);
}

/*
  Com várias estruturas, quais já vêm marcadas? As de contrato
  assinado (Estrutura ou Fechamento). Se todas ainda são propostas,
  só a primeira: podem ser orçamentos do mesmo evento em lugares
  diferentes, e somar todas daria um valor que não existe.
*/
function montarEscolhaDeEstruturas() {
  const lista = estruturasComDados();
  const assinadas = lista.filter((s) => estruturasDoEvento[s.id].fase !== 'proposta');
  const marcadas = assinadas.length > 0 ? assinadas : lista.slice(0, 1);

  escolhaEstruturas.replaceChildren(...lista.map((servico) => {
    const opcao = criar('label', 'bolinhas__opcao');
    const caixa = criar('input');
    caixa.type = 'checkbox';
    caixa.value = servico.id;
    caixa.checked = marcadas.includes(servico);
    opcao.append(caixa, `${servico.nome} (${buscarFase(estruturasDoEvento[servico.id].fase).rotulo})`);
    return opcao;
  }));
  document.querySelector('#financeiro-escolha').hidden = lista.length < 2;
}

function mostrarFinanceiro() {
  const conteudo = document.querySelector('#financeiro-conteudo');
  const ids = [...escolhaEstruturas.querySelectorAll('input:checked')].map((caixa) => caixa.value);
  const escolhidas = estruturasComDados().filter((s) => ids.includes(s.id));
  const grupos = escolhidas
    .map((s) => ({ titulo: s.nome, linhas: linhasDaEstrutura(estruturasDoEvento[s.id], roomingsDoEvento) }))
    .filter((g) => g.linhas.length > 0);

  if (grupos.length === 0) {
    conteudo.replaceChildren(criar('p', 'aviso-vazio', estruturasComDados().length > 1 && ids.length === 0
      ? 'Marque pelo menos uma estrutura.'
      : 'Ainda não há serviços cadastrados nesta estrutura.'));
    return;
  }
  const contar = (lado) => escolhidas.reduce(
    (soma, s) => soma + calcularGeral(estruturasDoEvento[s.id], lado).incompletas, 0);
  const aviso = criarAvisoFinanceiro(contar('fornecedor'), contar('cliente'), 'linhas');
  conteudo.replaceChildren(criarResumoFinanceiro(grupos), ...(aviso ? [aviso] : []));
}

escolhaEstruturas.addEventListener('change', mostrarFinanceiro);

document.querySelector('#botao-financeiro').addEventListener('click', async (e) => {
  const botao = e.currentTarget;
  botao.disabled = true;
  try {
    // Busca de novo: alguém pode ter mudado um valor com esta página aberta
    const idsDe = (tipo) => servicos.filter((s) => s.tipo === tipo).map((s) => s.id);
    [roomingsDoEvento, estruturasDoEvento] = await Promise.all([
      carregarRoomings(idsDe('rooming')), carregarEstruturas(idsDe('estrutura')),
    ]);
    mostrarServicos();
    montarEscolhaDeEstruturas();
    mostrarFinanceiro();
    janelaFinanceiro.showModal();
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  } finally {
    botao.disabled = false;
  }
});


/* ------------------------------------------------------------
   INÍCIO: login → evento → serviços → roomings → tela
   ------------------------------------------------------------ */
async function iniciar() {
  await exigirLogin();
  evento = await carregarEvento(idEvento);

  if (!evento) {
    // Código inválido ou ausente no endereço
    document.querySelector('#evento-nao-encontrado').hidden = false;
    document.querySelector('.evento-topo').hidden = true;
    document.querySelector('#titulo-servicos').parentElement.hidden = true;
    document.querySelector('#trilha-evento').textContent = 'Não encontrado';
    return;
  }

  mostrarDadosDoEvento();
  montarOpcoes();
  servicos = await carregarServicosDoEvento(idEvento);
  if (servicos.some((s) => s.tipo === 'pasta')) {
    const links = await carregarLinksDasPastas(idEvento);
    servicos.forEach((s) => { if (s.tipo === 'pasta') s.link = links[s.id] || ''; });
  }
  const idsRooming = servicos.filter((s) => s.tipo === 'rooming').map((s) => s.id);
  const idsEstrutura = servicos.filter((s) => s.tipo === 'estrutura').map((s) => s.id);
  // Promise.all = faz os dois pedidos ao mesmo tempo e espera ambos
  [roomingsDoEvento, estruturasDoEvento] = await Promise.all([
    carregarRoomings(idsRooming), carregarEstruturas(idsEstrutura),
  ]);

  const malha = servicos.find((s) => s.tipo === 'malha');
  if (malha) {
    // É só o resumo do cartão: se falhar, a página continua
    try {
      totaisDaMalha = await contarMalha(malha.id);
    } catch (falha) {
      console.error(falha);
    }
  }
  await Promise.all(servicos.filter((s) => s.tipo in LISTAS_DE_PESSOAS).map(async (s) => {
    try {
      totaisDasListas[s.tipo] = await contarPessoas(s.tipo, s.id);
    } catch (falha) {
      console.error(falha);
    }
  }));
  mostrarServicos();
}

iniciar();
