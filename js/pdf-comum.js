/* ============================================================
   CONSTELA EVENTOS — Peças que se repetem em todos os PDFs
   ------------------------------------------------------------
   Cores da marca, cabeçalho com a estrela e rodapé com o número
   da página. Usado por rooming-pdf.js, estrutura-pdf.js
   e malha-pdf.js.
   Medidas em MILÍMETROS.
   ============================================================ */


// Cores da marca no formato que o jsPDF entende: [R, G, B]
const PDF_CORES = {
  noite: [27, 31, 59],
  estrela: [224, 164, 58],
  estrelaEscura: [140, 98, 22],
  linho: [244, 241, 234],
  cinza: [91, 94, 115],
  borda: [226, 220, 205],
  zebra: [250, 248, 243],     // fundo das linhas alternadas
  alerta: [179, 38, 30],
};

const MARGEM_PDF = 12;


/* ------------------------------------------------------------
   CABEÇALHO (repetido em todas as páginas)
   Faixa "noite" com a estrela, o nome da marca e o título.
   ------------------------------------------------------------ */
function desenharCabecalhoPdf(doc, titulo, subtitulo) {
  const largura = doc.internal.pageSize.getWidth();   // folha em pé ou deitada
  doc.setFillColor(...PDF_CORES.noite);   // "..." espalha [R,G,B] em R, G, B
  doc.rect(0, 0, largura, 22, 'F');       // 'F' = preenchido (Fill)

  desenharEstrela(doc, 19, 11, 7);

  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_CORES.linho);
  doc.text('Constela', 29, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_CORES.estrela);
  doc.text('E V E N T O S', 29.3, 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PDF_CORES.linho);
  doc.text(titulo, largura - MARGEM_PDF, 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_CORES.estrela);
  doc.text(subtitulo.toUpperCase(), largura - MARGEM_PDF, 16, { align: 'right' });
}

/*
  A estrela de 4 pontas da marca, desenhada com linhas.
  São 8 pontos em volta do centro: um "longe" (ponta) e um
  "perto" (cintura), alternando, a cada 45°.
  Math.cos/Math.sin transformam ângulo em posição (x, y).
*/
function desenharEstrela(doc, cx, cy, raio) {
  const pontos = [];
  for (let i = 0; i < 8; i++) {
    const angulo = (Math.PI / 4) * i - Math.PI / 2;     // começa no topo
    const r = i % 2 === 0 ? raio : raio * 0.22;
    pontos.push([cx + r * Math.cos(angulo), cy + r * Math.sin(angulo)]);
  }
  // doc.lines quer o 1º ponto e depois os "passos" de um ponto ao outro
  const passos = pontos.slice(1).map((p, i) => [p[0] - pontos[i][0], p[1] - pontos[i][1]]);
  doc.setFillColor(...PDF_CORES.estrela);
  doc.lines(passos, pontos[0][0], pontos[0][1], [1, 1], 'F', true);
}


/* ------------------------------------------------------------
   RODAPÉ (em todas as páginas): contato + "Página X de Y"
   Só dá para escrever "de Y" no FIM, quando já sabemos
   quantas páginas existem. Por isso passamos por cada
   página depois de tudo pronto (doc.setPage).
   ------------------------------------------------------------ */
function desenharRodapesPdf(doc) {
  const total = doc.internal.getNumberOfPages();
  const largura = doc.internal.pageSize.getWidth();
  const linha = doc.internal.pageSize.getHeight() - 10;
  const agora = new Date();
  const geradoEm = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    doc.setDrawColor(...PDF_CORES.borda);
    doc.setLineWidth(0.3);
    doc.line(MARGEM_PDF, linha, largura - MARGEM_PDF, linha);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_CORES.cinza);
    doc.text(`Constela Eventos · eventos@constela.com.br · Gerado em ${geradoEm}`, MARGEM_PDF, linha + 4);
    doc.text(`Página ${pagina} de ${total}`, largura - MARGEM_PDF, linha + 4, { align: 'right' });
  }
}
