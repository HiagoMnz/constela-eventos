/* ============================================================
   CONSTELA EVENTOS — Exportar a Rooming List em Excel
   ------------------------------------------------------------
   As mesmas 4 versões do PDF (veja PDF_MODOS, no rooming-pdf.js)
   e as mesmas contas (calcularQuarto e calcularTotais). As peças
   que se repetem ficam no excel-comum.js.
   ============================================================ */

async function gerarExcelRooming(modo) {
  const livro = modo === 'terceiros' ? await montarExcelTerceiros() : await montarExcelQuartos(modo);
  await baixarExcel(livro, nomeDoArquivoRooming(modo));
}


/* ------------------------------------------------------------
   1. A LISTA DE QUARTOS
   Uma linha por vaga, com as células do quarto mescladas.
   ------------------------------------------------------------ */
async function montarExcelQuartos(modo) {
  const comValores = modo !== 'sem';
  const colunas = [
    ['Quarto', 8], ['Categoria', 16], ['Tipo', 15], ['Camas', 24], ['Hóspede', 34], ['CPF', 16],
    ['Nascimento', 12], ['Check-in', 12], ['Check-out', 12], ['Diárias', 8],
    ...(comValores ? [['Diária', 14], ['Total s/ taxas', 15], ['Total c/ taxas', 15]] : []),
    ['Observações', 34],
  ];
  const larguras = colunas.map(([, largura]) => largura);
  const { livro, aba } = await criarExcel('Rooming List', larguras);
  await escreverCabecalhoExcel(livro, aba, colunas.length, 'ROOMING LIST', PDF_MODOS[modo]);

  const titulos = escreverInformacoesExcel(aba, colunas.length, informacoesDaRooming().flat());
  escreverTitulosExcel(aba, titulos, colunas.map(([titulo]) => titulo));
  fixarTitulosExcel(aba, titulos);

  let linha = titulos + 1;
  rooming.quartos.forEach((quarto, indice) => {
    linha = escreverQuartoExcel(aba, linha, quarto, indice, modo, larguras);
  });

  if (comValores) escreverTotaisDaRooming(aba, titulos + 1, linha - 1, modo);
  return livro;
}

function escreverQuartoExcel(aba, linha, quarto, indice, modo, larguras) {
  const calculo = calcularQuarto(quarto);
  const { vagas } = calculo.ocupacao;
  const base = { fundo: indice % 2 === 0 ? [255, 255, 255] : PDF_CORES.zebra };
  const doQuarto = (coluna, valor, estilo) =>
    escreverExcel(aba, linha, coluna, coluna, valor, { ...base, linhas: vagas, ...estilo });
  const data = { formato: FORMATO_EXCEL.data, alinhar: 'center' };

  let tipo = calculo.ocupacao.rotulo;
  if (calculo.isentos > 0) tipo += `\n(cobra ${calculo.ocupacaoCobrada.rotulo})`;
  doQuarto(1, numeroDoQuarto(indice), { alinhar: 'center', negrito: true });
  doQuarto(2, calculo.categoria ? calculo.categoria.nome : '—');
  doQuarto(3, tipo);
  doQuarto(4, quarto.camas || '—');
  doQuarto(8, dataExcel(calculo.checkin), data);
  doQuarto(9, dataExcel(calculo.checkout), data);
  doQuarto(10, calculo.diarias, { alinhar: 'center' });

  let coluna = 11;
  if (modo !== 'sem') {
    const valores = calculo[modo];
    const moeda = { formato: FORMATO_EXCEL.moeda, alinhar: 'right' };
    if (valores) doQuarto(11, valores.tarifa, moeda);
    else doQuarto(11, 'Sem tarifa', { cor: PDF_CORES.alerta });
    doQuarto(12, valores ? valores.semTaxas : '—', moeda);
    doQuarto(13, valores ? valores.comTaxas : '—', { ...moeda, negrito: true });
    coluna = 14;
  }
  const nota = modo === 'cliente' ? notaParaCliente(calculo) : '';
  const observacoes = [quarto.observacao, nota].filter(Boolean).join('\n');
  doQuarto(coluna, observacoes);

  for (let i = 0; i < vagas; i++) {
    const hospede = quarto.hospedes[i] || { nome: '' };
    let nome = hospede.nome || 'Vaga livre';
    if (hospede.nome && ehChdIsento(hospede, calculo.checkin)) nome += ' (CHD isento)';
    escreverExcel(aba, linha + i, 5, 5, nome,
      hospede.nome ? base : { ...base, cor: PDF_CORES.cinza, italico: true });
    escreverExcel(aba, linha + i, 6, 6, hospede.cpf || '', base);     // texto: não perde o zero do começo
    escreverExcel(aba, linha + i, 7, 7, dataExcel(hospede.nascimento), { ...base, ...data });
    ajustarAltura(aba, linha + i, [[nome, larguras[4]]]);
  }

  // Textos do quarto que não cabem: divide a altura entre as vagas dele
  const textos = [[observacoes, larguras[coluna - 1]], [quarto.camas, larguras[3]], [tipo, larguras[2]],
    [calculo.categoria ? calculo.categoria.nome : '', larguras[1]]];
  const linhasDeTexto = Math.max(...textos.map(([texto, largura]) => String(texto || '').split('\n')
    .reduce((soma, parte) => soma + Math.max(1, Math.ceil(parte.length * 1.1 / largura)), 0)));
  for (let i = 0; i < vagas; i++) {
    const fila = aba.getRow(linha + i);
    fila.height = Math.min(409, Math.max(fila.height, (linhasDeTexto * 13.5 + 4) / vagas));
  }
  return linha + vagas;
}

/*
  Os totais são FÓRMULAS de soma: se a pessoa mudar um valor na
  planilha, o total acompanha. "result" é o valor já calculado,
  para quem abre o arquivo onde fórmula não roda (como o celular).
*/
function escreverTotaisDaRooming(aba, primeira, ultima, modo) {
  const totais = calcularTotais(modo);
  const somar = (letra, resultado) => ({ formula: `SUM(${letra}${primeira}:${letra}${ultima})`, result: resultado });
  const comissao = modo === 'fornecedor' ? calcularComissao() : null;
  let linha = escreverTotaisExcel(aba, ultima + 2, 10, 12, [
    { rotulo: 'Total sem taxas', valor: somar('L', totais.semTaxas) },
    ...totais.taxas.map((t) => ({ rotulo: t.rotulo, valor: t.valor })),
    { rotulo: 'TOTAL COM TAXAS', valor: somar('M', totais.comTaxas), destaque: true },
    ...(comissao ? [{ rotulo: comissao.rotulo,
      valor: { formula: `SUM(L${primeira}:L${ultima})*${rooming.comissao}/100`, result: comissao.valor } }] : []),
  ]);
  if (totais.semTarifa > 0) {
    escreverExcel(aba, linha, 10, 13, `${totais.semTarifa} quarto(s) sem tarifa fora do total`,
      { cor: PDF_CORES.alerta, alinhar: 'right', borda: false });
  }
}


/* ------------------------------------------------------------
   2. PAGAMENTOS DE TERCEIROS (para o financeiro)
   ------------------------------------------------------------ */
async function montarExcelTerceiros() {
  const larguras = [9, 36, 32, 42, 14, 15, 15, 36];
  const { livro, aba } = await criarExcel('Terceiros', larguras);
  await escreverCabecalhoExcel(livro, aba, larguras.length, 'ROOMING LIST', PDF_MODOS.terceiros);

  const titulos = escreverInformacoesExcel(aba, larguras.length, informacoesDaRooming().flat());
  escreverTitulosExcel(aba, titulos, COLUNAS_TERCEIROS);
  fixarTitulosExcel(aba, titulos);

  const linhas = listarTerceiros();
  let linha = titulos + 1;
  linhas.forEach((item, indice) => {
    const base = { fundo: indice % 2 === 0 ? [255, 255, 255] : PDF_CORES.zebra };
    const moeda = { formato: FORMATO_EXCEL.moeda, alinhar: 'right' };
    const textos = celulasDoTerceiro(item);
    const { valores } = item;
    // Os textos são os do PDF; só o dinheiro vira número
    const celulas = textos.map((texto) => [texto, {}]);
    celulas[0][1] = { alinhar: 'center', negrito: true };
    if (item.problema) celulas[3][1] = { cor: PDF_CORES.alerta };
    ['tarifa', 'semTaxas', 'comTaxas'].forEach((chave, i) => {
      celulas[4 + i] = [valores ? valores[chave] : textos[4 + i], { ...moeda, negrito: i === 2 }];
    });
    celulas.forEach(([valor, estilo], c) => escreverExcel(aba, linha, c + 1, c + 1, valor, { ...base, ...estilo }));
    ajustarAltura(aba, linha, textos.map((texto, c) => [texto, larguras[c]]));
    linha++;
  });

  const totais = totaisDeTerceiros(linhas);
  const intervalo = `G${titulos + 1}:G${linha - 1}`;
  const resumo = [
    ...totais.porPagador.map((p) => ({ rotulo: p.nome, valor: p.total })),
    ...resumoDeTerceiros(totais).map(([rotulo, valor]) => ({ rotulo, valor })),
  ];
  Object.assign(resumo.at(-1), {       // .at(-1) = o último: TOTAL DE TERCEIROS
    valor: { formula: `SUM(${intervalo})`, result: totais.comTaxas },
    destaque: true,
  });
  linha = escreverTotaisExcel(aba, linha + 1, 4, 6, resumo);
  if (totais.pendentes > 0) {
    escreverExcel(aba, linha, 4, 7, `${totais.pendentes} pagamento(s) com pendência`,
      { cor: PDF_CORES.alerta, alinhar: 'right', borda: false });
  }
  return livro;
}
