/* ============================================================
   CONSTELA EVENTOS — Exportar a Rooming List em PDF
   ------------------------------------------------------------
   Usamos duas bibliotecas (pasta js/vendor/):
     - jsPDF: cria o arquivo PDF (página, textos, formas)
     - jsPDF-AutoTable: desenha TABELAS dentro do PDF, e já
       quebra em várias páginas quando a lista é grande

   Medidas do PDF em MILÍMETROS. Folha A4 deitada
   (paisagem): 297 mm de largura × 210 mm de altura.
   x = distância da esquerda; y = distância do topo.

   As 3 versões (modo):
     'cliente'    → valores cobrados do cliente
     'fornecedor' → valores pagos ao hotel
     'sem'        → só quartos e hóspedes (para o hotel)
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

const PDF_MODOS = {
  cliente: 'Valores do cliente',
  fornecedor: 'Valores do fornecedor',
  sem: 'Sem valores',
};

const LARGURA = 297;
const MARGEM = 12;


/* ------------------------------------------------------------
   CABEÇALHO (repetido em todas as páginas)
   Faixa "noite" com a estrela, o nome da marca e o título.
   ------------------------------------------------------------ */
function desenharCabecalhoPdf(doc, modo) {
  doc.setFillColor(...PDF_CORES.noite);   // "..." espalha [R,G,B] em R, G, B
  doc.rect(0, 0, LARGURA, 22, 'F');       // 'F' = preenchido (Fill)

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
  doc.text('ROOMING LIST', LARGURA - MARGEM, 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_CORES.estrela);
  doc.text(PDF_MODOS[modo].toUpperCase(), LARGURA - MARGEM, 16, { align: 'right' });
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
   BLOCO DE INFORMAÇÕES (só na 1ª página)
   3 colunas de "Rótulo: valor".
   ------------------------------------------------------------ */
function desenharInformacoesPdf(doc) {
  const resumo = contarResumo();
  const codigo = formatarCodigo(evento);

  const colunas = [
    [
      ['Cliente', evento.cliente],
      ['Evento', evento.nome],
      ['Nº do evento', codigo],
      ['Data do evento', formatarData(evento.data)],
    ],
    [
      ['Hotel', rooming.hotel],
      ['Check-in padrão', formatarData(rooming.checkin)],
      ['Check-out padrão', formatarData(rooming.checkout)],
      ['CHD isento', rooming.idadeChd !== null ? `abaixo de ${rooming.idadeChd} anos` : 'não definido'],
    ],
    [
      ['Total de quartos', rooming.quantidade ? `${resumo.quartos} de ${rooming.quantidade} contratados` : String(resumo.quartos)],
      ['Por tipo', OCUPACOES.map((o) => `${o.sigla} ${resumo.porTipo[o.chave]}`).join('   ')],
      ['Hóspedes', String(resumo.hospedes)],
      ['CHD isentos', String(resumo.isentos)],
    ],
  ];

  const xColunas = [MARGEM, 107, 200];
  colunas.forEach((linhas, c) => {
    linhas.forEach(([rotulo, valor], l) => {
      const y = 31 + l * 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PDF_CORES.cinza);
      doc.text(rotulo.toUpperCase(), xColunas[c], y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...PDF_CORES.noite);
      // splitTextToSize quebra textos longos; usamos só a 1ª linha
      const texto = doc.splitTextToSize(String(valor || '—'), 60)[0];
      doc.text(texto, xColunas[c] + 29, y);
    });
  });

  // Linha dourada separando as informações da tabela
  doc.setDrawColor(...PDF_CORES.estrela);
  doc.setLineWidth(0.6);
  doc.line(MARGEM, 53, LARGURA - MARGEM, 53);
}


/* ------------------------------------------------------------
   TABELA DE QUARTOS
   Uma LINHA por hóspede (vaga). As colunas do quarto
   (número, categoria, tipo, datas, valores) "juntam" as
   linhas do mesmo quarto com rowSpan — como as células
   mescladas do Excel.
   ------------------------------------------------------------ */
function montarTabelaPdf(modo) {
  const comValores = modo !== 'sem';

  const cabecalho = ['Quarto', 'Categoria', 'Tipo', 'Camas', 'Hóspede', 'CPF', 'Nascimento',
    'Check-in', 'Check-out', 'Diárias'];
  if (comValores) cabecalho.push('Diária', 'Total s/ taxas', 'Total c/ taxas');
  cabecalho.push('Observações');

  const corpo = [];
  rooming.quartos.forEach((quarto, indice) => {
    const calculo = calcularQuarto(quarto);
    const valores = comValores ? calculo[modo] : null;
    const vagas = calculo.ocupacao.vagas;
    const fundo = indice % 2 === 0 ? [255, 255, 255] : PDF_CORES.zebra;

    // Célula do quarto: ocupa "vagas" linhas (rowSpan)
    const celulaQuarto = (conteudo, estilos = {}) => ({
      content: conteudo,
      rowSpan: vagas,
      styles: { fillColor: fundo, ...estilos },
    });
    const celula = (conteudo, estilos = {}) => ({ content: conteudo, styles: { fillColor: fundo, ...estilos } });

    for (let i = 0; i < vagas; i++) {
      const hospede = quarto.hospedes[i] || { nome: '' };
      const linha = [];

      if (i === 0) {
        let tipo = calculo.ocupacao.rotulo;
        if (calculo.isentos > 0) tipo += `\n(cobra ${calculo.ocupacaoCobrada.rotulo})`;
        linha.push(
          celulaQuarto(numeroDoQuarto(indice), { halign: 'center', fontStyle: 'bold' }),
          celulaQuarto(calculo.categoria ? calculo.categoria.nome : '—'),
          celulaQuarto(tipo),
          celulaQuarto(quarto.camas || '—'),
        );
      }

      // Colunas do hóspede (uma por linha)
      let nome = hospede.nome || 'Vaga livre';
      if (hospede.nome && ehChdIsento(hospede, calculo.checkin)) nome += ' (CHD isento)';
      linha.push(
        celula(nome, hospede.nome ? {} : { textColor: PDF_CORES.cinza, fontStyle: 'italic' }),
        celula(hospede.cpf || ''),
        celula(hospede.nascimento ? formatarData(hospede.nascimento) : ''),
      );

      if (i === 0) {
        linha.push(
          celulaQuarto(formatarData(calculo.checkin)),
          celulaQuarto(formatarData(calculo.checkout)),
          celulaQuarto(String(calculo.diarias), { halign: 'center' }),
        );
        if (comValores) {
          const semTarifa = { textColor: PDF_CORES.alerta };
          linha.push(
            celulaQuarto(valores ? formatarMoeda(valores.tarifa) : 'Sem tarifa', valores ? { halign: 'right' } : semTarifa),
            celulaQuarto(valores ? formatarMoeda(valores.semTaxas) : '—', { halign: 'right' }),
            celulaQuarto(valores ? formatarMoeda(valores.comTaxas) : '—', { halign: 'right', fontStyle: 'bold' }),
          );
        }
        linha.push(celulaQuarto(quarto.observacao || ''));
      }

      corpo.push(linha);
    }
  });

  return { cabecalho, corpo };
}


/* ------------------------------------------------------------
   RODAPÉ (em todas as páginas): contato + "Página X de Y"
   Só dá para escrever "de Y" no FIM, quando já sabemos
   quantas páginas existem. Por isso passamos por cada
   página depois de tudo pronto (doc.setPage).
   ------------------------------------------------------------ */
function desenharRodapesPdf(doc) {
  const total = doc.internal.getNumberOfPages();
  const agora = new Date();
  const geradoEm = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    doc.setDrawColor(...PDF_CORES.borda);
    doc.setLineWidth(0.3);
    doc.line(MARGEM, 200, LARGURA - MARGEM, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_CORES.cinza);
    doc.text(`Constela Eventos · eventos@constela.com.br · Gerado em ${geradoEm}`, MARGEM, 204);
    doc.text(`Página ${pagina} de ${total}`, LARGURA - MARGEM, 204, { align: 'right' });
  }
}


/* ------------------------------------------------------------
   A FUNÇÃO PRINCIPAL (chamada pelo botão "Baixar PDF")
   ------------------------------------------------------------ */
function gerarPdfRooming(modo) {
  // As bibliotecas criam window.jspdf e window.autoTable
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  desenharInformacoesPdf(doc);

  const { cabecalho, corpo } = montarTabelaPdf(modo);
  const comValores = modo !== 'sem';

  // Largura de algumas colunas, pela posição (0 = Quarto,
  // 3 = Camas, 4 = Hóspede, 5 = CPF, 9 = Diárias).
  // As que não estão aqui se ajustam sozinhas.
  const larguras = comValores
    ? { 0: { cellWidth: 12 }, 3: { cellWidth: 30 }, 4: { cellWidth: 44 }, 5: { cellWidth: 23 }, 9: { cellWidth: 12 } }
    : { 0: { cellWidth: 14 }, 3: { cellWidth: 38 }, 4: { cellWidth: 62 }, 5: { cellWidth: 26 }, 9: { cellWidth: 14 } };

  window.autoTable(doc, {
    head: [cabecalho],
    body: corpo,
    startY: 58,
    margin: { left: MARGEM, right: MARGEM, top: 28, bottom: 14 },
    theme: 'grid',
    rowPageBreak: 'avoid',          // não corta um quarto ao meio entre páginas
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.6,
      textColor: PDF_CORES.noite,
      lineColor: PDF_CORES.borda,
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',        // texto longo quebra a linha
    },
    headStyles: {
      fillColor: PDF_CORES.noite,
      textColor: PDF_CORES.linho,
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: larguras,
    // Roda a cada página nova: desenha o cabeçalho com a marca
    didDrawPage: () => desenharCabecalhoPdf(doc, modo),
  });

  // --- Totais (só nas versões com valores) ---
  if (comValores) {
    const totais = calcularTotais(modo);
    const linhas = [
      ['Total sem taxas', formatarMoeda(totais.semTaxas)],
      ...totais.taxas.map((t) => [t.rotulo, formatarMoeda(t.valor)]),
      ['TOTAL COM TAXAS', formatarMoeda(totais.comTaxas)],
    ];
    if (totais.semTarifa > 0) {
      linhas.push([`${totais.semTarifa} quarto(s) sem tarifa fora do total`, '']);
    }

    window.autoTable(doc, {
      body: linhas,
      startY: doc.lastAutoTable.finalY + 5,     // logo abaixo da tabela anterior
      margin: { left: LARGURA - MARGEM - 95, right: MARGEM, top: 28, bottom: 14 },
      tableWidth: 95,
      theme: 'plain',
      rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.8, textColor: PDF_CORES.noite },
      columnStyles: { 1: { halign: 'right' } },
      // Destaque na linha do total (a de índice 1 + nº de taxas)
      didParseCell: (dado) => {
        if (dado.row.index === totais.taxas.length + 1) {
          dado.cell.styles.fillColor = PDF_CORES.noite;
          dado.cell.styles.textColor = PDF_CORES.linho;
          dado.cell.styles.fontStyle = 'bold';
        } else if (dado.row.index > totais.taxas.length + 1) {
          dado.cell.styles.textColor = PDF_CORES.alerta;
          dado.cell.styles.fontSize = 7.5;
        }
      },
      didDrawPage: () => desenharCabecalhoPdf(doc, modo),
    });
  }

  desenharRodapesPdf(doc);

  // Nome do arquivo, sem caracteres que o Windows não aceita
  const nome = `ROOMING LIST - ${formatarCodigo(evento)} - ${evento.cliente} - ${rooming.hotel} - ${PDF_MODOS[modo]}`
    .replace(/[\\/:*?"<>|]/g, '');
  doc.save(`${nome}.pdf`);
}
