/* ============================================================
   CONSTELA EVENTOS — PDF da Estrutura do evento
   ------------------------------------------------------------
   Folha A4 em pé (210 × 297 mm), uma tabela por serviço, na
   mesma ordem da planilha. As peças que se repetem em todos os
   PDFs (cores, estrela, cabeçalho, rodapé) ficam no pdf-comum.js.
   Os textos de cada tabela vêm do estrutura-conteudo.js.

   A versão do cliente nunca mostra custo nem comissão do
   fornecedor. A do fornecedor pode sair só com os serviços DELE.
   ============================================================ */

// Os textos do topo (o Excel usa os mesmos)
function informacoesDaEstrutura(dados) {
  return [
    [['Cliente', evento.cliente], ['CNPJ/CPF', dados.cnpj], ['Solicitante', dados.solicitante],
      ['Telefone', dados.telefone], ['E-mail', dados.email]],
    [['Nº do evento', formatarCodigo(evento)], ['Evento', evento.nome], ['Período', formatarPeriodo(dados)],
      ['Local', dados.local], ['Hotel', dados.hotel]],
  ];
}

function subtituloDaEstrutura(lado, fornecedor) {
  return lado === 'fornecedor'
    ? `Valores do fornecedor${fornecedor ? '' : ' · uso interno'}`
    : `Evento ${formatarCodigo(evento)}`;
}

function desenharDadosGeraisPdf(doc, dados) {
  informacoesDaEstrutura(dados).forEach((linhas, c) => {
    const x = MARGEM_PDF + c * 95;
    linhas.forEach(([rotulo, valor], l) => {
      const y = 31 + l * 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PDF_CORES.cinza);
      doc.text(rotulo.toUpperCase(), x, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...PDF_CORES.noite);
      doc.text(doc.splitTextToSize(String(valor || '—'), 66)[0], x + 25, y);
    });
  });
  doc.setDrawColor(...PDF_CORES.estrela);
  doc.setLineWidth(0.6);
  doc.line(MARGEM_PDF, 58, 210 - MARGEM_PDF, 58);
}

/*
  As fotos do bloco, a partir da altura y. Se a linha de fotos não
  couber no resto da folha, diminui um pouco para caber; se faltar
  muito espaço, vai inteira para a próxima.
  Devolve a altura onde o próximo conteúdo pode começar.
*/
const MENOR_REDUCAO_DA_FOTO = 0.6;

function desenharFotosPdf(doc, bloco, y, cabecalhoDaPagina) {
  const util = 210 - 2 * MARGEM_PDF;
  const espaco = 5;
  const fimDaFolha = 297 - 16;
  const larguraDoQuadro = (porLinha) => (util - espaco * (porLinha - 1)) / porLinha;
  organizarFotos(bloco, larguraDoQuadro).forEach(({ porLinha, altura, fotos }) => {
    const quadro = larguraDoQuadro(porLinha);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const legendas = fotos.map(({ legenda }) => (legenda ? doc.splitTextToSize(legenda, quadro) : []));
    const alturaDasLegendas = Math.max(...legendas.map((l) => l.length)) * 3.6;
    let escala = Math.min(1, (fimDaFolha - y - alturaDasLegendas - 4) / altura);
    if (escala < MENOR_REDUCAO_DA_FOTO) {
      doc.addPage();
      cabecalhoDaPagina();
      y = 28;
      escala = 1;
    }
    // Linha incompleta fica no centro da folha
    const inicio = (210 - quadro * fotos.length - espaco * (fotos.length - 1)) / 2;
    fotos.forEach((f, i) => {
      const centro = inicio + i * (quadro + espaco) + quadro / 2;
      doc.addImage(f.foto, 'JPEG', centro - (f.largura * escala) / 2, y, f.largura * escala, f.altura * escala);
      // O cabeçalho da página muda a letra: acertamos de novo
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PDF_CORES.cinza);
      legendas[i].forEach((texto, l) => {
        doc.text(texto, centro, y + altura * escala + 4 + l * 3.6, { align: 'center' });
      });
    });
    y += altura * escala + alturaDasLegendas + 4;
  });
  return y;
}

async function gerarPdfEstrutura(dados, lado, fornecedor) {
  await carregarFotosDoDocumento(dados);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fase = buscarFase(dados.fase);
  const cabecalhoDaPagina = () =>
    desenharCabecalhoPdf(doc, fase.titulo, subtituloDaEstrutura(lado, fornecedor));

  // O que é igual em todas as tabelas deste PDF
  const base = {
    margin: { left: MARGEM_PDF, right: MARGEM_PDF, top: 28, bottom: 16 },
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.6, textColor: PDF_CORES.noite,
      lineColor: PDF_CORES.borda, lineWidth: 0.2, valign: 'middle', overflow: 'linebreak' },
    didDrawPage: cabecalhoDaPagina,
  };

  desenharDadosGeraisPdf(doc, dados);
  let y = 63;

  blocosDoDocumento(dados, fornecedor).forEach((bloco) => {
    const conteudo = montarConteudoDoBloco(bloco, lado);
    const colunas = conteudo.titulos.length;
    const corpo = conteudo.linhas.map(({ grupo, celulas }) => celulas || [{ content: grupo, colSpan: colunas,
      styles: { fillColor: PDF_CORES.linho, fontStyle: 'bold', halign: 'center' } }]);

    const larguras = {};
    conteudo.larguras.forEach((largura, i) => {
      larguras[i] = {
        halign: i >= colunas - 2 ? 'right' : (largura === null ? 'left' : 'center'),
        ...(largura === null ? {} : { cellWidth: largura }),
      };
    });

    window.autoTable(doc, {
      ...base,
      startY: y,
      head: [
        [{ content: bloco.titulo, colSpan: colunas,
          styles: { fontSize: 11, fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho } }],
        conteudo.titulos,
      ],
      body: corpo,
      foot: conteudo.totais.map(({ rotulo, valor }) => [
        { content: rotulo, colSpan: colunas - 1, styles: { halign: 'right' } },
        { content: formatarMoeda(valor), styles: { halign: 'right' } },
      ]),
      showFoot: 'lastPage',
      headStyles: { fillColor: PDF_CORES.linho, textColor: PDF_CORES.estrelaEscura, fontStyle: 'bold', halign: 'center' },
      footStyles: { fillColor: [255, 255, 255], textColor: PDF_CORES.noite, fontStyle: 'normal' },
      columnStyles: larguras,
      didParseCell: ({ section, row, cell }) => {
        // Destaca a linha "TOTAL ..." do rodapé
        if (section === 'foot' && conteudo.totais[row.index].destaque) {
          Object.assign(cell.styles, { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold' });
        }
      },
    });
    y = doc.lastAutoTable.finalY + 2;

    if (bloco.observacoes.trim()) {
      window.autoTable(doc, {
        ...base,
        startY: y,
        body: [[bloco.observacoes.trim()]],
        styles: { ...base.styles, fontSize: 7.5, textColor: PDF_CORES.cinza },
      });
      y = doc.lastAutoTable.finalY;
    }
    if (imagensDoBloco(bloco).length > 0) y = desenharFotosPdf(doc, bloco, y + 3, cabecalhoDaPagina);
    y += 7;
  });

  // Total geral
  const finais = montarTotaisFinais(dados, lado, fornecedor);
  window.autoTable(doc, {
    ...base,
    startY: y,
    theme: 'plain',
    margin: { ...base.margin, left: 100 },
    body: finais.map(({ rotulo, valor }) => [rotulo, formatarMoeda(valor)]),
    styles: { ...base.styles, lineWidth: 0, fontSize: 10, cellPadding: 2.2 },
    columnStyles: { 1: { halign: 'right' } },
    didParseCell: ({ row, cell }) => {
      if (row.index === finais.length - 1) {
        Object.assign(cell.styles, { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold' });
      }
    },
  });

  desenharRodapesPdf(doc);
  doc.save(`${nomeDoArquivoEstrutura(dados, lado, fornecedor)}.pdf`);
}

function nomeDoArquivoEstrutura(dados, lado, fornecedor) {
  const partes = [buscarFase(dados.fase).rotulo.toUpperCase(), formatarCodigo(evento), evento.cliente, evento.nome,
    // Com vários orçamentos no evento, o nome diz de qual é o arquivo
    servico.nome === 'Estrutura de Evento' ? null : servico.nome,
    fornecedor === servico.nome ? null : fornecedor,
    lado === 'fornecedor' ? 'Valores do fornecedor' : null];
  return partes.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g, '');
}
