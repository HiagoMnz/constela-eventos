/* ============================================================
   CONSTELA EVENTOS — Peças que se repetem em todos os PDFs
   ------------------------------------------------------------
   Cores da marca, cabeçalho com a estrela e rodapé com o número
   da página. Usado por rooming-pdf.js, estrutura-pdf.js
   e malha-pdf.js.
   Medidas em MILÍMETROS.
   ============================================================ */


// Cores da marca no formato que o jsPDF entende: [R, G, B].
// "get" = calculado na hora do uso: assim valem as cores da
// agência de quem está logado (js/agencia.js).
const PDF_CORES = {
  get noite() { return corEmRgb(coresDaAgencia(AGENCIA)['--noite']); },
  get estrela() { return corEmRgb(coresDaAgencia(AGENCIA)['--estrela']); },
  get estrelaEscura() { return corEmRgb(coresDaAgencia(AGENCIA)['--estrela-escura']); },
  get estrelaNoEscuro() { return corEmRgb(coresDaAgencia(AGENCIA)['--estrela-no-escuro']); },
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

  if (usaMarcaConstela()) desenharMarcaConstela(doc);
  else desenharMarcaDaAgencia(doc, largura / 2 - MARGEM_PDF);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PDF_CORES.linho);
  doc.text(titulo, largura - MARGEM_PDF, 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_CORES.estrelaNoEscuro);
  doc.text(subtitulo.toUpperCase(), largura - MARGEM_PDF, 16, { align: 'right' });
}

function desenharMarcaConstela(doc) {
  desenharEstrela(doc, 19, 11, 7);

  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_CORES.linho);
  doc.text('Constela', 29, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_CORES.estrelaNoEscuro);
  doc.text('E V E N T O S', 29.3, 16);
}

// Logo (num quadro branco, para aparecer no fundo escuro) + nome
function desenharMarcaDaAgencia(doc, larguraMaxima) {
  let x = MARGEM_PDF;
  if (AGENCIA.logo) {
    const imagem = doc.getImageProperties(AGENCIA.logo);
    const escala = Math.min(40 / imagem.width, 14 / imagem.height);   // cabe em 40 x 14 mm
    const [l, a] = [imagem.width * escala, imagem.height * escala];
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, 3, l + 2, 16, 1.5, 1.5, 'F');
    doc.addImage(AGENCIA.logo, imagem.fileType, x + 1, 11 - a / 2, l, a);
    x += l + 6;
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_CORES.linho);
  // Nome comprido: diminui a letra até caber
  let tamanho = 14;
  doc.setFontSize(tamanho);
  while (tamanho > 7 && doc.getTextWidth(AGENCIA.nome) > larguraMaxima - (x - MARGEM_PDF)) {
    tamanho -= 1;
    doc.setFontSize(tamanho);
  }
  doc.text(AGENCIA.nome, x, 11, { baseline: 'middle' });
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
    const contato = [AGENCIA.nome, AGENCIA.email_contato, `Gerado em ${geradoEm}`].filter(Boolean).join(' · ');
    doc.text(contato, MARGEM_PDF, linha + 4);
    doc.text(`Página ${pagina} de ${total}`, largura - MARGEM_PDF, linha + 4, { align: 'right' });
  }
}


/* ------------------------------------------------------------
   CARREGAR A BIBLIOTECA SÓ NA HORA
   Para páginas que quase nunca geram PDF (o Credenciamento, usado
   no celular): os 450 KB só são baixados no primeiro clique. Onde
   a página já carrega a biblioteca, não faz nada.
   ------------------------------------------------------------ */
async function carregarJsPdf() {
  // A segunda precisa da primeira, por isso uma de cada vez
  if (!window.jspdf) await carregarScript('js/vendor/jspdf.umd.min.js');
  if (!window.autoTable) await carregarScript('js/vendor/jspdf.plugin.autotable.min.js');
}

function carregarScript(endereco) {
  return new Promise((pronto, falhou) => {
    const script = document.createElement('script');
    script.src = endereco;
    script.onload = pronto;
    script.onerror = () => {
      script.remove();
      falhou(new Error(`Não foi possível carregar ${endereco}.`));
    };
    document.head.appendChild(script);
  });
}
