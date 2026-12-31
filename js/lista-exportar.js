/* ============================================================
   CONSTELA EVENTOS — Prévia, PDF e Excel das listas de pessoas
   ------------------------------------------------------------
   Usado pela Lista de vendas, pelo Credenciamento e pela Lista
   de transfer. Os três
   mostram EXATAMENTE a lista da tela: mesma busca, mesmos
   filtros e mesma ordem.

   Cada página tem a sua função montarConteudo(), que diz o que
   sai (vendas-exportar.js, credenciamento-exportar.js):
     { titulo, tituloCurto, vazio, filtros, blocos, totais, aviso }
   Cada BLOCO é uma tabela na prévia e no PDF, e uma aba no Excel.
   No Excel ela recebe 'excel': o transfer usa blocos diferentes lá.

   1. Peças para montar o conteúdo
   2. Prévia
   3. PDF
   4. Excel
   5. Botões

   As peças comuns ficam no pdf-comum.js e no excel-comum.js.
   ============================================================ */


/* ------------------------------------------------------------
   1. PEÇAS PARA MONTAR O CONTEÚDO
   Uma célula é { texto, valor, formato, alerta }:
     texto   → o que aparece na prévia e no PDF
     valor   → número ou data de verdade, para o Excel somar e
               ordenar (sem valor, o Excel usa o texto)
     alerta  → informação que ainda falta, em vermelho
   Uma coluna é { titulo, largura, celula(linha) }. A largura vale
   em caracteres no Excel e em proporção no PDF.
   ------------------------------------------------------------ */
const celulaTexto = (texto) => ({ texto: String(texto || '') });
const celulaNumero = (numero) => ({ texto: String(numero), valor: numero, alinhar: 'center' });
const celulaMoeda = (valor) => ({ texto: formatarMoeda(valor), valor, formato: FORMATO_EXCEL.moeda, alinhar: 'right' });
const celulaData = (data) => (data
  ? { texto: formatarData(data), valor: dataExcel(data), formato: FORMATO_EXCEL.data, alinhar: 'center' }
  : celulaTexto(''));
const celulaObrigatoria = (texto, falta = 'A definir') => ({ texto: texto || falta, alerta: !texto });

function montarBloco(titulo, colunas, linhas) {
  const usadas = colunas.filter((coluna) => !coluna.opcional || linhas.some((linha) => coluna.celula(linha).texto));
  return { titulo, colunas: usadas, linhas: linhas.map((linha) => usadas.map((coluna) => coluna.celula(linha))) };
}

// Os filtros ligados: [['Produto', 'Pacote completo']]
function filtrosLigados() {
  const ligados = LISTA.filtros.map(({ seletor }) => document.querySelector(seletor))
    .filter((campo) => campo.value)
    .map((campo) => [campo.labels[0].textContent.trim(), campo.selectedOptions[0].textContent.trim()]);
  const busca = campoBusca.value.trim();
  if (busca) ligados.push(['Busca', busca]);
  return ligados;
}

// "Situação: Pago · Produto: Pacote completo"
function textoDosFiltros(filtros) {
  return filtros.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join(' · ') || 'Nenhum (lista completa)';
}

// Os textos do topo do PDF e do Excel
function informacoesDaLista({ totais }) {
  return [['Cliente', evento.cliente], ['Evento', evento.nome], ['Data do evento', formatarData(evento.data)],
    // Como texto: o número 0 sairia como "—"
    ...totais.map(([rotulo, valor]) => [rotulo, String(valor)])];
}

function textosCompridosDaLista({ filtros, aviso }) {
  return [['Filtros', textoDosFiltros(filtros)], ...(aviso ? [['Atenção', aviso]] : [])];
}

// Os filtros vão no nome: cada recorte vira um arquivo diferente
function nomeDoArquivoDaLista({ titulo, filtros }) {
  return [titulo.toUpperCase(), formatarCodigo(evento), evento.cliente, evento.nome, ...filtros.map(([, valor]) => valor)]
    .filter(Boolean).join(' - ').replace(/\//g, '-').replace(/[\\:*?"<>|]/g, '').slice(0, 150).trim();
}

const semColunasDoExcel = (bloco) => {
  const ficam = bloco.colunas.map((coluna) => !coluna.soExcel);
  return {
    ...bloco,
    colunas: bloco.colunas.filter((_, i) => ficam[i]),
    linhas: bloco.linhas.map((celulas) => celulas.filter((_, i) => ficam[i])),
  };
};


/* ------------------------------------------------------------
   2. PRÉVIA
   ------------------------------------------------------------ */
const janelaPrevia = document.querySelector('#janela-previa');

function criarTabelaDaPrevia({ titulo, colunas, linhas }) {
  const secao = criar('section', 'previa-bloco');
  secao.appendChild(criar('h3', 'previa-bloco__titulo', titulo));
  const tabela = criar('table', `tabela-previa${colunas.length <= 4 ? ' tabela-previa--curta' : ''}`);
  const titulos = criar('tr');
  colunas.forEach((coluna) => {
    const th = criar('th', '', coluna.titulo);
    th.scope = 'col';
    titulos.appendChild(th);
  });
  const cabecalho = criar('thead');
  cabecalho.appendChild(titulos);
  const corpo = criar('tbody');
  // Uma lista com milhares deixaria o celular lento
  const cabem = LISTA.limite ? linhas.slice(0, LISTA.limite) : linhas;
  cabem.forEach((celulas) => {
    const linha = criar('tr');
    celulas.forEach(({ texto, formato, alerta }) => {
      // Datas e valores não quebram em duas linhas
      linha.appendChild(criar('td', `${formato ? 'tabela-malha__fixo' : ''} ${alerta ? 'texto-alerta' : ''}`.trim(), texto));
    });
    corpo.appendChild(linha);
  });
  tabela.append(cabecalho, corpo);
  const rolagem = criar('div', 'tabela-rolagem tabela-rolagem--previa-malha');
  rolagem.appendChild(tabela);
  secao.appendChild(rolagem);
  if (cabem.length < linhas.length) {
    secao.appendChild(criar('p', 'janela__dica', `A prévia mostra ${cabem.length} de ${linhas.length} linhas. O PDF e o Excel saem com todas.`));
  }
  return secao;
}

document.querySelector('#botao-previa').addEventListener('click', () => {
  const conteudo = montarConteudo();
  const resumo = criar('div', 'previa-resumo');
  [...conteudo.totais, ...conteudo.filtros].forEach(([rotulo, valor]) => {
    const item = criar('span', 'previa-resumo__item', `${rotulo}: `);
    item.appendChild(criar('strong', '', String(valor)));
    resumo.appendChild(item);
  });
  document.querySelector('#previa-conteudo').replaceChildren(resumo,
    ...(conteudo.aviso ? [criar('p', 'janela__dica', conteudo.aviso)] : []),
    ...conteudo.blocos.map(semColunasDoExcel).map(criarTabelaDaPrevia));
  janelaPrevia.showModal();
  janelaPrevia.scrollTop = 0;          // o navegador desce até o botão com foco
});


/* ------------------------------------------------------------
   3. PDF — folha A4 deitada (297 × 210 mm)
   ------------------------------------------------------------ */
const LARGURA_UTIL_PDF = 297 - 2 * MARGEM_PDF;

async function gerarPdfDaLista() {
  const conteudo = montarConteudo();
  if (conteudo.vazio) return;
  await carregarJsPdf();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const margens = { left: MARGEM_PDF, right: MARGEM_PDF, top: 28, bottom: 16 };

  // Informações do topo: uma tabela sem bordas, com dois pares por linha
  const rotulo = (texto) => ({ content: texto.toUpperCase(), styles: { fontStyle: 'bold', fontSize: 7.5, textColor: PDF_CORES.cinza } });
  const pares = informacoesDaLista(conteudo);
  const metade = Math.ceil(pares.length / 2);
  const linhas = pares.slice(0, metade).map((par, i) => [par, pares[i + metade]]
    .flatMap((dado) => (dado ? [rotulo(dado[0]), String(dado[1] || '—')] : ['', ''])));
  textosCompridosDaLista(conteudo).forEach(([nome, texto]) => linhas.push([rotulo(nome), { content: texto, colSpan: 3 }]));
  window.autoTable(doc, {
    startY: 27,
    margin: margens,
    theme: 'plain',
    body: linhas,
    styles: { font: 'helvetica', fontSize: 9, cellPadding: { top: 0.8, bottom: 0.8, left: 0, right: 3 }, textColor: PDF_CORES.noite, valign: 'middle' },
    columnStyles: { 0: { cellWidth: 29 }, 1: { cellWidth: 108 }, 2: { cellWidth: 29 } },
  });
  let y = doc.lastAutoTable.finalY + 2;
  doc.setDrawColor(...PDF_CORES.estrela);
  doc.setLineWidth(0.6);
  doc.line(MARGEM_PDF, y, 297 - MARGEM_PDF, y);
  y += 4;

  conteudo.blocos.map(semColunasDoExcel).forEach(({ titulo, colunas, linhas: corpo }) => {
    if (y > 165) {                     // perto do fim da folha, começa na próxima
      doc.addPage();
      y = margens.top;
    }
    const soma = colunas.reduce((total, coluna) => total + coluna.largura, 0);
    // Tabela curta (os resumos) não precisa ocupar a folha toda
    const largura = Math.min(LARGURA_UTIL_PDF, soma * 2);
    window.autoTable(doc, {
      startY: y,
      margin: margens,
      tableWidth: largura,
      theme: 'grid',
      rowPageBreak: 'avoid',
      head: [
        [{ content: titulo, colSpan: colunas.length, styles: { fillColor: PDF_CORES.linho, textColor: PDF_CORES.noite, fontSize: 9 } }],
        colunas.map((coluna) => coluna.titulo),
      ],
      body: corpo.map((celulas) => celulas.map(({ texto, alerta, alinhar }) => (
        { content: texto, styles: { halign: alinhar || 'left', ...(alerta ? { textColor: PDF_CORES.alerta } : {}) } }))),
      styles: { font: 'helvetica', fontSize: colunas.length > 10 ? 7 : 8, cellPadding: 1.4, textColor: PDF_CORES.noite,
        lineColor: PDF_CORES.borda, lineWidth: 0.2, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PDF_CORES.zebra },
      columnStyles: Object.fromEntries(colunas.map((coluna, i) => [i, { cellWidth: coluna.largura / soma * largura }])),
    });
    y = doc.lastAutoTable.finalY + 6;
  });

  // O cabeçalho da marca entra no fim, uma vez em cada página
  for (let pagina = 1; pagina <= doc.internal.getNumberOfPages(); pagina++) {
    doc.setPage(pagina);
    desenharCabecalhoPdf(doc, conteudo.titulo, `Evento ${formatarCodigo(evento)}`);
  }
  desenharRodapesPdf(doc);
  doc.save(`${nomeDoArquivoDaLista(conteudo)}.pdf`);
}


/* ------------------------------------------------------------
   4. EXCEL — cada bloco em uma aba
   ------------------------------------------------------------ */
async function gerarExcelDaLista() {
  const conteudo = montarConteudo('excel');
  if (conteudo.vazio) return;
  const livro = await criarLivroExcel();

  for (const bloco of conteudo.blocos) {
    const total = bloco.colunas.length;
    const larguras = bloco.colunas.map((coluna) => coluna.largura);
    const aba = acrescentarAbaExcel(livro, bloco.titulo, larguras);
    await escreverCabecalhoExcel(livro, aba, total,
      bloco === conteudo.blocos[0] ? conteudo.titulo : `${conteudo.tituloCurto} · ${bloco.titulo}`, `Evento ${formatarCodigo(evento)}`);
    const titulos = escreverInformacoesExcel(aba, total, informacoesDaLista(conteudo), textosCompridosDaLista(conteudo));
    escreverTitulosExcel(aba, titulos, bloco.colunas.map((coluna) => coluna.titulo));
    fixarTitulosExcel(aba, titulos);

    bloco.linhas.forEach((celulas, indice) => {
      const linha = titulos + 1 + indice;
      const fundo = indice % 2 === 0 ? [255, 255, 255] : PDF_CORES.zebra;
      celulas.forEach(({ texto, valor = texto, formato, alinhar, alerta }, c) => {
        escreverExcel(aba, linha, c + 1, c + 1, valor,
          { fundo, formato, alinhar, ...(alerta ? { cor: PDF_CORES.alerta } : {}) });
      });
      ajustarAltura(aba, linha, celulas.map(({ texto }, c) => [texto, larguras[c]]));
    });
    // Setinhas de filtro nos títulos
    aba.autoFilter = { from: { row: titulos, column: 1 }, to: { row: titulos + bloco.linhas.length, column: total } };
  }
  await baixarExcel(livro, nomeDoArquivoDaLista(conteudo));
}


/* ------------------------------------------------------------
   5. BOTÕES
   ------------------------------------------------------------ */
function ligarBotoesDeBaixar(seletor, formato, gerar) {
  document.querySelectorAll(seletor).forEach((botao) => {
    botao.addEventListener('click', async () => {
      botao.disabled = true;                 // evita baixar duas vezes
      try {
        await gerar();
      } catch (falha) {
        console.error(falha);
        avisar('erro', `Não foi possível gerar o ${formato}. Confira a internet e tente de novo. (clique para fechar)`);
      } finally {
        botao.disabled = false;
      }
    });
  });
}

ligarBotoesDeBaixar('#botao-exportar, #previa-exportar', 'PDF', gerarPdfDaLista);
ligarBotoesDeBaixar('#botao-excel, #previa-excel', 'Excel', gerarExcelDaLista);
