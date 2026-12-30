/* ============================================================
   CONSTELA EVENTOS — PDF da Malha Aérea
   ------------------------------------------------------------
   Folha A4 deitada (297 × 210 mm). Sai a mesma lista da tela,
   com os filtros escritos no topo. Os textos vêm do
   malha-previa.js; cores, cabeçalho e rodapé, do pdf-comum.js.
   ============================================================ */

// Largura de cada coluna em mm. A Observação fica com o que sobrar
const LARGURAS_PDF = {
  nome: 62, grupo: 18, tipo: 23, hotel: 40, companhia: 17, voo: 21,
  cidade: 20, aeroporto: 19, quando: 23, transfer: 17,
};

// Escreve "RÓTULO  valor" e devolve quantos mm de altura ocupou
function escreverInformacaoPdf(doc, rotulo, valor, x, y, largura, maximoDeLinhas) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_CORES.cinza);
  doc.text(rotulo.toUpperCase(), x, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_CORES.noite);
  const linhas = doc.splitTextToSize(String(valor || '—'), largura).slice(0, maximoDeLinhas);
  doc.text(linhas, x + 29, y);
  return 5.5 + (linhas.length - 1) * 4;
}

// Dados do evento e da lista (só na 1ª página). Devolve onde a tabela começa
function desenharInformacoesDaMalha(doc, conteudo) {
  const colunas = [
    [['Cliente', evento.cliente], ['Evento', evento.nome], ['Data do evento', formatarData(evento.data)]],
    [['Passageiros', conteudo.total], ['Separado por', conteudo.separadoPor || 'Lista única'],
      ['Em ordem de', conteudo.ordenadoPor]],
  ];
  colunas.forEach((linhas, c) => linhas.forEach(([rotulo, valor], l) => {
    escreverInformacaoPdf(doc, rotulo, valor, MARGEM_PDF + c * 140, 31 + l * 5.5, 105, 1);
  }));

  // Estes podem ser compridos: usam a folha toda e quantas linhas precisarem
  let y = 47.5;
  const larguraToda = 297 - 2 * MARGEM_PDF - 29;
  const filtros = conteudo.filtros.map(({ rotulo, valor }) => `${rotulo}: ${valor}`).join(' · ');
  y += escreverInformacaoPdf(doc, 'Filtros', filtros || 'Nenhum (lista completa)', MARGEM_PDF, y, larguraToda);
  y += escreverInformacaoPdf(doc, 'Por hotel', conteudo.porHotel, MARGEM_PDF, y, larguraToda);

  doc.setDrawColor(...PDF_CORES.estrela);
  doc.setLineWidth(0.6);
  doc.line(MARGEM_PDF, y - 1.5, 297 - MARGEM_PDF, y - 1.5);
  return y + 3;
}

function gerarPdfMalha() {
  const conteudo = montarConteudoDaMalha();
  if (conteudo.total === 0) return;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const colunas = conteudo.colunas.length;
  const larguras = {};
  conteudo.colunas.forEach(({ chave }, i) => {
    if (LARGURAS_PDF[chave]) larguras[i] = { cellWidth: LARGURAS_PDF[chave] };
  });
  // Na saída há a coluna do transfer: o nome cede um pouco de espaço
  if (conteudo.colunas.some(({ chave }) => chave === 'transfer')) larguras[0] = { cellWidth: 54 };

  let y = desenharInformacoesDaMalha(doc, conteudo);

  conteudo.blocos.forEach((bloco) => {
    // Perto do fim da folha, o bloco começa na próxima
    if (y > 170) {
      doc.addPage();
      y = 28;
    }
    // Título do bloco + títulos das colunas: se o bloco continuar
    // na outra página, os dois se repetem lá
    const cabecalho = [conteudo.colunas.map(({ titulo }) => titulo)];
    if (bloco.titulo) {
      cabecalho.unshift([{
        content: bloco.hoteis ? `${bloco.titulo}\n${bloco.hoteis}` : bloco.titulo,
        colSpan: colunas,
        styles: { fillColor: PDF_CORES.linho, textColor: PDF_CORES.noite, fontSize: 9 },
      }]);
    }

    window.autoTable(doc, {
      startY: y,
      margin: { left: MARGEM_PDF, right: MARGEM_PDF, top: 28, bottom: 16 },
      theme: 'grid',
      rowPageBreak: 'avoid',
      head: cabecalho,
      body: bloco.linhas.map((celulas) => celulas.map(({ texto, alerta }) => (
        alerta ? { content: texto, styles: { textColor: PDF_CORES.alerta } } : texto))),
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.4, textColor: PDF_CORES.noite,
        lineColor: PDF_CORES.borda, lineWidth: 0.2, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PDF_CORES.zebra },
      columnStyles: larguras,
    });
    y = doc.lastAutoTable.finalY + 5;
  });

  // O cabeçalho da marca entra no fim, uma vez em cada página
  const paginas = doc.internal.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina);
    desenharCabecalhoPdf(doc, `Malha Aérea · ${conteudo.rotulo}`, `Evento ${formatarCodigo(evento)}`);
  }
  desenharRodapesPdf(doc);

  // Os filtros vão no nome: um PDF por hotel não fica com nome igual ao outro
  const partes = ['MALHA AÉREA', conteudo.rotulo, formatarCodigo(evento), evento.cliente, evento.nome,
    ...conteudo.filtros.map(({ valor }) => valor)];
  const nome = partes.filter(Boolean).join(' - ')
    .replace(/\//g, '-').replace(/[\\:*?"<>|]/g, '').slice(0, 150).trim();
  doc.save(`${nome}.pdf`);
}

document.querySelectorAll('#botao-exportar, #previa-exportar').forEach((botao) => {
  botao.addEventListener('click', gerarPdfMalha);
});
