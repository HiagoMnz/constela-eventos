/* ============================================================
   CONSTELA EVENTOS — A cara de cada agência
   ------------------------------------------------------------
   Constela é o SISTEMA. Cada agência tem nome, logo, cores e
   e-mail próprios, guardados na tabela "agencias". Este arquivo:
     1. Guarda a agência de quem entrou (AGENCIA)
     2. Faz as contas de cor (o texto precisa ficar legível)
     3. Aplica a marca na página
     4. Busca a agência no banco

   Carregado depois do sessao.js, em todas as páginas internas.
   As telas de login não usam: lá aparece sempre a Constela.
   ============================================================ */


/* ------------------------------------------------------------
   1. A AGÊNCIA ATUAL
   Sem logo e sem cores próprias, vale a aparência da Constela.
   ------------------------------------------------------------ */
const AGENCIA_PADRAO = {
  id: null,
  nome: 'Constela Eventos',
  email_contato: 'eventos@constela.com.br',
  logo: null,
  cor_principal: null,
  cor_destaque: null,
  sufixo_evento: 'E',
};
// Os textos ao lado do logo, na página inicial (coluna: texto)
const TEXTOS_PADRAO = {
  titulo_inicio: 'Sistema de Eventos',
  slogan: 'Cada detalhe, uma estrela.',
  frase_inicio: 'Planeje, organize e acompanhe seus eventos em um só lugar',
};
const COR_PRINCIPAL_PADRAO = '#1B1F3B';
const COR_DESTAQUE_PADRAO = '#E0A43A';

let AGENCIA = { ...AGENCIA_PADRAO };

// A agência ainda usa a marca da Constela (a estrela)?
function usaMarcaConstela(agencia = AGENCIA) {
  return !agencia.logo && agencia.nome === AGENCIA_PADRAO.nome;
}


// Banco ainda sem o textos.sql: as colunas não existem (undefined)
// e vale o texto padrão. O slogan é da Constela, então só ela o usa.
function textoDaAgencia(coluna, agencia = AGENCIA) {
  if (agencia[coluna] !== undefined) return agencia[coluna];
  return coluna === 'slogan' && agencia.nome !== AGENCIA_PADRAO.nome ? '' : TEXTOS_PADRAO[coluna];
}


/* ------------------------------------------------------------
   2. CONTAS DE COR
   CONTRASTE = quanto uma cor se destaca da outra, de 1 (iguais)
   a 21 (preto no branco). A regra de acessibilidade (WCAG) pede
   pelo menos 4,5 para textos.
   ------------------------------------------------------------ */

// '#1B1F3B' → [27, 31, 59]
function corEmRgb(cor) {
  return [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
}

function rgbEmCor(rgb) {
  return `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
}

// O brilho que o olho percebe: 0 (preto) a 1 (branco)
function brilho(cor) {
  const [r, g, b] = corEmRgb(cor).map((n) => {
    const v = n / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(corA, corB) {
  const [claro, escuro] = [brilho(corA), brilho(corB)].sort((a, b) => b - a);
  return (claro + 0.05) / (escuro + 0.05);
}

// Mistura a cor com preto ou branco, aos poucos, até dar leitura sobre o fundo
function ajustarAteLer(cor, fundo, destino) {
  const [de, ate] = [corEmRgb(cor), corEmRgb(destino)];
  for (let parte = 0; parte < 1; parte += 0.05) {
    const tentativa = rgbEmCor(de.map((n, i) => n + (ate[i] - n) * parte));
    if (contraste(tentativa, fundo) >= 4.5) return tentativa;
  }
  return destino;
}

// Das 2 cores escolhidas saem todas as variáveis usadas no style.css
function coresDaAgencia({ cor_principal: principal, cor_destaque: destaque }) {
  const noite = principal || COR_PRINCIPAL_PADRAO;
  const estrela = destaque || COR_DESTAQUE_PADRAO;
  const sobre = [noite, '#FFFFFF', '#000000'];
  return {
    '--noite': noite,
    '--estrela': estrela,
    '--estrela-escura': destaque ? ajustarAteLer(estrela, '#F4F1EA', '#000000') : '#8C6216',
    '--estrela-no-escuro': ajustarAteLer(estrela, noite, '#FFFFFF'),
    // Texto em cima do destaque: a 1ª que dá leitura
    '--sobre-estrela': sobre.find((cor) => contraste(cor, estrela) >= 4.5),
  };
}


/* ------------------------------------------------------------
   3. APLICAR NA PÁGINA
   ------------------------------------------------------------ */

// Troca a estrela da Constela pelo logo (ou só o nome) da agência
function preencherMarca(bloco, agencia) {
  if (!bloco.dataset.original) bloco.dataset.original = bloco.innerHTML;   // para poder voltar
  if (usaMarcaConstela(agencia)) {
    bloco.innerHTML = bloco.dataset.original;
    return;
  }
  const partes = [];
  if (agencia.logo) {
    const imagem = document.createElement('img');
    imagem.className = 'marca__logo';
    imagem.src = agencia.logo;
    imagem.alt = '';
    partes.push(imagem);
  }
  const nome = document.createElement('span');
  nome.className = 'marca__nome marca__nome--agencia';
  nome.textContent = agencia.nome;
  bloco.replaceChildren(...partes, nome);
}

function aplicarCores(elemento, agencia) {
  Object.entries(coresDaAgencia(agencia)).forEach(([nome, cor]) => elemento.style.setProperty(nome, cor));
}

function aplicarAgencia(agencia) {
  AGENCIA = agencia;
  aplicarCores(document.documentElement, agencia);
  document.querySelectorAll('.marca').forEach((bloco) => {
    preencherMarca(bloco, agencia);
    if (bloco.matches('a')) bloco.setAttribute('aria-label', `${agencia.nome} — página inicial`);
  });
  const email = document.querySelector('.cabecalho__email');
  if (email) {
    email.hidden = !agencia.email_contato;
    email.href = `mailto:${agencia.email_contato}`;
    email.textContent = agencia.email_contato;
  }
  // data-texto="slogan" (etc.) = lugar de um texto da agência (painel.html)
  document.querySelectorAll('[data-texto]').forEach((lugar) => {
    lugar.textContent = textoDaAgencia(lugar.dataset.texto, agencia);
    lugar.hidden = !lugar.textContent;
  });
  // O texto do rodapé vem logo depois do ano
  const ano = document.querySelector('.rodape #ano-atual');
  if (ano) {
    ano.nextSibling.textContent = agencia.nome === AGENCIA_PADRAO.nome
      ? ' Constela Eventos. Todos os direitos reservados.'
      : ` ${agencia.nome} · Feito com Constela`;
  }
}


/* ------------------------------------------------------------
   4. BUSCAR NO BANCO
   Guardamos uma cópia no navegador só para a página já abrir
   com a cara certa, sem "piscar" a da Constela. A cópia some
   quando a pessoa clica em Sair.
   ------------------------------------------------------------ */
const CHAVE_AGENCIA = 'constela:agencia';

function guardarCopiaDaAgencia(agencia) {
  if (SIMULANDO) return;                // a simulação não mexe na cópia real
  try {
    if (agencia) localStorage.setItem(CHAVE_AGENCIA, JSON.stringify(agencia));
    else localStorage.removeItem(CHAVE_AGENCIA);
  } catch {
    // navegador sem espaço ou em modo restrito: só perde a cópia
  }
}

/*
  Chamada pelo exigirLogin(). Devolve false se a pessoa não pode
  entrar porque a agência está suspensa.
*/
async function carregarAgencia(perfil) {
  // Banco ainda sem o agencias.sql: tudo continua como antes
  if (!('agencia_id' in perfil)) {
    aplicarAgencia({ ...AGENCIA_PADRAO });
    return true;
  }
  const { data, error } = await banco.from('agencias')
    .select('*').eq('id', perfil.agencia_id).maybeSingle();
  if (error) throw tratarErro(error, 'Não foi possível carregar os dados da agência. Recarregue a página.');
  if (!data) return false;              // o banco esconde a agência suspensa
  aplicarAgencia(data);
  guardarCopiaDaAgencia(data);
  return true;
}

try {
  const copia = JSON.parse(localStorage.getItem(CHAVE_AGENCIA));
  if (!SIMULANDO && copia && copia.nome) aplicarAgencia({ ...AGENCIA_PADRAO, ...copia });
} catch {
  // cópia estragada: a do banco chega em seguida
}
