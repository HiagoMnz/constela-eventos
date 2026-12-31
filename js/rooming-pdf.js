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

   As 4 versões (modo):
     'cliente'    → valores cobrados do cliente
     'fornecedor' → valores pagos ao hotel
     'sem'        → só quartos e hóspedes (para o hotel)
     'terceiros'  → quem paga no lugar do cliente, para o
                    financeiro (desenhado no rooming-terceiros.js)

   Cores, cabeçalho e rodapé ficam no pdf-comum.js.
   ============================================================ */


const PDF_MODOS = {
  cliente: 'Valores do cliente',
  fornecedor: 'Valores do fornecedor',
  sem: 'Sem valores',
  terceiros: 'Pagamentos de terceiros',
};

const LARGURA = 297;
const MARGEM = MARGEM_PDF;


/* ------------------------------------------------------------
   BLOCO DE INFORMAÇÕES (só na 1ª página)
   3 colunas de "Rótulo: valor".
   ------------------------------------------------------------ */
// Os textos (o Excel usa os mesmos)
function informacoesDaRooming() {
  const resumo = contarResumo();
  const codigo = formatarCodigo(evento);

  return [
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
}

function desenharInformacoesPdf(doc) {
  const colunas = informacoesDaRooming();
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
        const nota = modo === 'cliente' ? notaParaCliente(calculo) : '';
        linha.push(celulaQuarto([quarto.observacao, nota].filter(Boolean).join('\n')));
      }

      corpo.push(linha);
    }
  });

  return { cabecalho, corpo };
}


/* ------------------------------------------------------------
   A FUNÇÃO PRINCIPAL (chamada pelo botão "Baixar PDF")
   ------------------------------------------------------------ */
function gerarPdfRooming(modo) {
  const doc = modo === 'terceiros' ? gerarPdfTerceiros() : gerarPdfQuartos(modo);
  doc.save(`${nomeDoArquivoRooming(modo)}.pdf`);
}

// Nome do arquivo, sem caracteres que o Windows não aceita
function nomeDoArquivoRooming(modo) {
  return `ROOMING LIST - ${formatarCodigo(evento)} - ${evento.cliente} - ${rooming.hotel} - ${PDF_MODOS[modo]}`
    .replace(/[\\/:*?"<>|]/g, '');
}

// Os PDFs com a lista completa de quartos
function gerarPdfQuartos(modo) {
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
    didDrawPage: () => desenharCabecalhoPdf(doc, 'ROOMING LIST', PDF_MODOS[modo]),
  });

  // --- Totais (só nas versões com valores) ---
  if (comValores) {
    const totais = calcularTotais(modo);
    const linhas = [
      ['Total sem taxas', formatarMoeda(totais.semTaxas)],
      ...totais.taxas.map((t) => [t.rotulo, formatarMoeda(t.valor)]),
      ['TOTAL COM TAXAS', formatarMoeda(totais.comTaxas)],
    ];
    const comissao = modo === 'fornecedor' ? calcularComissao() : null;
    if (comissao) linhas.push([comissao.rotulo, formatarMoeda(comissao.valor)]);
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
        } else if (dado.row.index > totais.taxas.length + (comissao ? 2 : 1)) {
          dado.cell.styles.textColor = PDF_CORES.alerta;
          dado.cell.styles.fontSize = 7.5;
        }
      },
      didDrawPage: () => desenharCabecalhoPdf(doc, 'ROOMING LIST', PDF_MODOS[modo]),
    });
  }

  desenharRodapesPdf(doc);
  return doc;
}
