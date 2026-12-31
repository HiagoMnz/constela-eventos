/* ============================================================
   CONSTELA EVENTOS — Prévia, PDF e Excel da Lista de vendas
   ------------------------------------------------------------
   Os três mostram EXATAMENTE a lista da tela: mesma busca,
   mesmos filtros e mesma ordem. Tudo sai de uma função só,
   montarConteudoDasVendas(), então nunca ficam diferentes.

   O conteúdo é dividido em BLOCOS (Vendas, Pax, Por
   produto, Por grupo). Cada bloco é uma tabela na prévia e no
   PDF, e uma aba no Excel.

   1. O que vai sair
   2. Prévia
   3. PDF
   4. Excel

   As peças comuns ficam no pdf-comum.js e no excel-comum.js.
   ============================================================ */


/* ------------------------------------------------------------
   1. O QUE VAI SAIR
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

// opcional: a coluna só sai se alguém tiver esse dado
const COLUNAS_VENDAS = [
  { titulo: 'Comprador', largura: 32, celula: (p) => celulaTexto(p.nome) },
  { titulo: 'Telefone', largura: 17, opcional: true, celula: (p) => celulaTexto(p.telefone) },
  // Endereços de e-mail são compridos demais para a folha
  { titulo: 'E-mail', largura: 30, opcional: true, soExcel: true, celula: (p) => celulaTexto(p.email) },
  { titulo: 'Venda em', largura: 13, celula: (p) => celulaData(p.data_venda) },
  { titulo: 'Produto', largura: 26, celula: (p) => celulaObrigatoria(nomeDoProduto(p)) },
  { titulo: 'Qtde.', largura: 8, celula: (p) => celulaNumero(quantidadeDaVenda(p)) },
  { titulo: 'Valor', largura: 15, celula: (p) => (p.valor === null ? celulaObrigatoria('') : { ...celulaMoeda(p.valor), texto: textoDoValor(p) }) },
  { titulo: 'Pagamento', largura: 24, celula: (p) => celulaTexto(textoDosPagamentos(p) || '—') },
  { titulo: 'Situação', largura: 14, celula: (p) => celulaTexto(SITUACOES_VENDA[p.situacao]) },
  { titulo: 'Grupo', largura: 14, opcional: true, celula: (p) => celulaTexto(p.grupo) },
  { titulo: 'Observação', largura: 28, opcional: true, celula: (p) => celulaTexto(p.observacao) },
];

// Aqui cada linha é { venda, pessoa }
const COLUNAS_PARTICIPANTES = [
  { titulo: 'Pax', largura: 32, celula: ({ pessoa }) => celulaObrigatoria(pessoa.nome, 'Nome a definir') },
  { titulo: 'Tipo', largura: 16, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.tipo) },
  { titulo: 'Comprador', largura: 28, celula: ({ venda }) => celulaTexto(venda.nome) },
  { titulo: 'Produto', largura: 24, celula: ({ venda }) => celulaObrigatoria(nomeDoProduto(venda)) },
  { titulo: 'Preço', largura: 18, celula: ({ pessoa }) => celulaTexto(pessoa.faixa) },
  { titulo: 'Situação', largura: 14, celula: ({ venda }) => celulaTexto(SITUACOES_VENDA[venda.situacao]) },
  { titulo: 'CPF', largura: 17, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.cpf) },
  { titulo: 'RG', largura: 15, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.rg) },
  { titulo: 'Nascimento', largura: 14, opcional: true, celula: ({ pessoa }) => celulaData(pessoa.nascimento) },
];

/*
  Uma coluna para cada item adicional respondido (tamanho da
  camiseta...). Dois produtos que pedem um item com o mesmo nome
  usam a mesma coluna.
*/
function colunasDosItens(linhas) {
  const nomes = new Map();
  linhas.forEach(({ pessoa }) => itensGuardados(pessoa).forEach(({ nome }) => {
    if (!nomes.has(normalizarTexto(nome))) nomes.set(normalizarTexto(nome), nome);
  }));
  return [...nomes].map(([chave, titulo]) => ({
    titulo,
    largura: 18,
    celula: ({ pessoa }) => celulaTexto(itensGuardados(pessoa)
      .filter(({ nome }) => normalizarTexto(nome) === chave).map(({ valor }) => valor).join(', ')),
  }));
}

const colunasDoResumo = (titulo) => [
  { titulo, largura: 40, celula: (grupo) => celulaTexto(grupo.nome) },
  { titulo: 'Qtde.', largura: 10, celula: (grupo) => celulaNumero(grupo.quantidade) },
  { titulo: 'Recebido', largura: 18, celula: (grupo) => celulaMoeda(grupo.pago) },
  { titulo: 'A receber', largura: 18, celula: (grupo) => celulaMoeda(grupo.receber) },
];

function montarBloco(titulo, colunas, linhas) {
  const usadas = colunas.filter((coluna) => !coluna.opcional || linhas.some((linha) => coluna.celula(linha).texto));
  return { titulo, colunas: usadas, linhas: linhas.map((linha) => usadas.map((coluna) => coluna.celula(linha))) };
}

// Os filtros ligados: [['Produto', 'Pacote completo']]
function filtrosDasVendas() {
  const ligados = LISTA.filtros.map(({ seletor }) => document.querySelector(seletor))
    .filter((campo) => campo.value)
    .map((campo) => [campo.labels[0].textContent.trim(), campo.selectedOptions[0].textContent.trim()]);
  const busca = campoBusca.value.trim();
  if (busca) ligados.push(['Busca', busca]);
  return ligados;
}

function montarConteudoDasVendas() {
  const vendas = classificar(filtrar());
  const validas = vendas.filter(vendaValida);
  const total = contarVendas(validas);
  const participantes = vendas.flatMap((venda) => venda.participantes.map((pessoa) => ({ venda, pessoa })));
  const filtros = filtrosDasVendas();

  const blocos = [montarBloco('Vendas', COLUNAS_VENDAS, vendas)];
  if (participantes.length > 0) {
    blocos.push(montarBloco('Pax', [...COLUNAS_PARTICIPANTES, ...colunasDosItens(participantes)], participantes));
  }
  if (validas.length > 0) {
    blocos.push(montarBloco('Por produto', colunasDoResumo('Produto'), resumirPor(validas, nomeDoProduto, 'Produto a definir')));
  }
  if (validas.some((p) => p.grupo)) {
    blocos.push(montarBloco('Por grupo', colunasDoResumo('Grupo'), resumirPor(validas, (p) => p.grupo, 'Sem grupo')));
  }
  const foraDoTotal = vendas.length - validas.length;
  return {
    vazio: vendas.length === 0,
    filtros,
    blocos,
    totais: [
      ['Vendas', total.vendas],
      ['Pax', total.quantidade],
      ['Recebido', formatarMoeda(total.pago)],
      ['A receber', formatarMoeda(total.receber)],
    ],
    aviso: foraDoTotal > 0
      ? `${plural(foraDoTotal, 'venda cancelada ou reembolsada aparece', 'vendas canceladas ou reembolsadas aparecem')} na lista, mas fora dos totais.` : '',
  };
}

// "Situação: Pago · Produto: Pacote completo"
function textoDosFiltros(filtros) {
  return filtros.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join(' · ') || 'Nenhum (lista completa)';
}

// Os textos do topo do PDF e do Excel
function informacoesDasVendas({ totais }) {
  return [['Cliente', evento.cliente], ['Evento', evento.nome], ['Data do evento', formatarData(evento.data)], ...totais];
}

function textosCompridosDasVendas({ filtros, aviso }) {
  return [['Filtros', textoDosFiltros(filtros)], ...(aviso ? [['Atenção', aviso]] : [])];
}

// Os filtros vão no nome: cada recorte vira um arquivo diferente
function nomeDoArquivoDasVendas({ filtros }) {
  return ['LISTA DE VENDAS', formatarCodigo(evento), evento.cliente, evento.nome, ...filtros.map(([, valor]) => valor)]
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
  linhas.forEach((celulas) => {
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
  return secao;
}

document.querySelector('#botao-previa').addEventListener('click', () => {
  const conteudo = montarConteudoDasVendas();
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

function gerarPdfDasVendas() {
  const conteudo = montarConteudoDasVendas();
  if (conteudo.vazio) return;
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const margens = { left: MARGEM_PDF, right: MARGEM_PDF, top: 28, bottom: 16 };

  // Informações do topo: uma tabela sem bordas, com dois pares por linha
  const rotulo = (texto) => ({ content: texto.toUpperCase(), styles: { fontStyle: 'bold', fontSize: 7.5, textColor: PDF_CORES.cinza } });
  const pares = informacoesDasVendas(conteudo);
  const metade = Math.ceil(pares.length / 2);
  const linhas = pares.slice(0, metade).map((par, i) => [par, pares[i + metade]]
    .flatMap((dado) => (dado ? [rotulo(dado[0]), String(dado[1] || '—')] : ['', ''])));
  textosCompridosDasVendas(conteudo).forEach(([nome, texto]) => linhas.push([rotulo(nome), { content: texto, colSpan: 3 }]));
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
    desenharCabecalhoPdf(doc, 'Lista de vendas', `Evento ${formatarCodigo(evento)}`);
  }
  desenharRodapesPdf(doc);
  doc.save(`${nomeDoArquivoDasVendas(conteudo)}.pdf`);
}

document.querySelectorAll('#botao-exportar, #previa-exportar').forEach((botao) => {
  botao.addEventListener('click', gerarPdfDasVendas);
});


/* ------------------------------------------------------------
   4. EXCEL — cada bloco em uma aba
   ------------------------------------------------------------ */
async function gerarExcelDasVendas() {
  const conteudo = montarConteudoDasVendas();
  if (conteudo.vazio) return;
  const livro = await criarLivroExcel();

  for (const bloco of conteudo.blocos) {
    const total = bloco.colunas.length;
    const larguras = bloco.colunas.map((coluna) => coluna.largura);
    const aba = acrescentarAbaExcel(livro, bloco.titulo, larguras);
    await escreverCabecalhoExcel(livro, aba, total,
      bloco.titulo === 'Vendas' ? 'Lista de vendas' : `Vendas · ${bloco.titulo}`, `Evento ${formatarCodigo(evento)}`);
    const titulos = escreverInformacoesExcel(aba, total, informacoesDasVendas(conteudo), textosCompridosDasVendas(conteudo));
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
  await baixarExcel(livro, nomeDoArquivoDasVendas(conteudo));
}

document.querySelectorAll('#botao-excel, #previa-excel').forEach((botao) => {
  botao.addEventListener('click', async () => {
    botao.disabled = true;                 // evita baixar duas vezes
    try {
      await gerarExcelDasVendas();
    } catch (falha) {
      console.error(falha);
      avisar('erro', 'Não foi possível gerar o Excel. Confira a internet e tente de novo. (clique para fechar)');
    } finally {
      botao.disabled = false;
    }
  });
});
