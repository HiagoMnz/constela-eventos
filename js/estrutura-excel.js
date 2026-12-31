/* ============================================================
   CONSTELA EVENTOS — Excel da Estrutura do evento
   ------------------------------------------------------------
   Mesmo conteúdo e mesma ordem do PDF: tudo sai do
   montarConteudoDoBloco() (estrutura-conteudo.js). A versão do
   cliente nunca leva custo nem comissão do fornecedor.

   Os totais são FÓRMULAS: mudar uma quantidade ou um valor na
   planilha refaz a conta até o total geral.
   ============================================================ */

/*
  Todos os blocos usam as mesmas 8 colunas da planilha, mas cada
  um tem uma quantidade diferente de informações. A coluna larga
  do bloco (largura null) mescla as que sobram; assim Valor e
  Total ficam sempre embaixo uns dos outros.
*/
const LARGURAS_EXCEL_ESTRUTURA = [12, 28, 13, 13, 13, 10, 15, 17];
const COLUNAS_EXCEL_ESTRUTURA = LARGURAS_EXCEL_ESTRUTURA.length;

// Onde cada coluna do bloco começa e termina: [[1, 2], [3, 3], ...]
function posicoesDoBloco(larguras) {
  const sobra = COLUNAS_EXCEL_ESTRUTURA - larguras.length;
  let proxima = 1;
  return larguras.map((largura) => {
    const de = proxima;
    const ate = de + (largura === null ? sobra : 0);
    proxima = ate + 1;
    return [de, ate];
  });
}

async function gerarExcelEstrutura(dados, lado, fornecedor) {
  await carregarFotosDoDocumento(dados);
  const fase = buscarFase(dados.fase);
  const { livro, aba } = await criarExcel(fase.rotulo, LARGURAS_EXCEL_ESTRUTURA, { deitada: false });
  await escreverCabecalhoExcel(livro, aba, COLUNAS_EXCEL_ESTRUTURA, fase.titulo, subtituloDaEstrutura(lado, fornecedor));
  let linha = escreverInformacoesExcel(aba, COLUNAS_EXCEL_ESTRUTURA, informacoesDaEstrutura(dados).flat());

  // Em que linhas ficaram o parcial e o total de cada bloco
  const parciais = [];
  const totais = [];
  blocosDoDocumento(dados, fornecedor).forEach((bloco) => {
    const fim = escreverBlocoExcel(aba, linha, bloco, lado);
    fim.proxima = escreverFotosExcel(livro, aba, fim.proxima, bloco);
    parciais.push(`H${fim.parcial}`);
    totais.push(`H${fim.total}`);
    linha = fim.proxima + 1;
  });

  // Total geral
  const finais = montarTotaisFinais(dados, lado, fornecedor);
  const somaDosBlocos = totais.join('+');
  if (finais.length === 1) {
    finais[0].valor = { formula: somaDosBlocos, result: finais[0].valor };
  } else {
    finais[0].valor = { formula: somaDosBlocos, result: finais[0].valor };
    finais[1].valor = { formula: `(${parciais.join('+')})*${dados.comissaoAgencia}/100`, result: finais[1].valor };
    finais[2].valor = { formula: `H${linha}+H${linha + 1}`, result: finais[2].valor };
  }
  escreverTotaisExcel(aba, linha, 4, 7, finais);
  await baixarExcel(livro, nomeDoArquivoEstrutura(dados, lado, fornecedor));
}

// Largura de uma coluna em pixels (o Excel guarda em caracteres)
const pixelsDaColuna = (aba, coluna) => Math.round(aba.getColumn(coluna).width * 7 + 5);

/*
  As fotos do bloco: uma linha alta para as fotos e uma para as
  legendas. AREAS_DAS_FOTOS diz as colunas de cada foto, conforme
  quantas estão na linha.
  Devolve o número da próxima linha livre.
*/
const AREAS_DAS_FOTOS = {
  1: [[1, COLUNAS_EXCEL_ESTRUTURA]],
  2: [[1, 4], [5, COLUNAS_EXCEL_ESTRUTURA]],
  3: [[1, 2], [3, 5], [6, COLUNAS_EXCEL_ESTRUTURA]],
};

function escreverFotosExcel(livro, aba, linha, bloco) {
  const largura = ([de, ate]) => {
    let soma = 0;
    for (let c = de; c <= ate; c++) soma += pixelsDaColuna(aba, c);
    return soma;
  };
  const margem = 8;
  // O menor dos espaços, para as fotos da linha saírem iguais
  const larguraDoQuadro = (porLinha) => Math.min(...AREAS_DAS_FOTOS[porLinha].map(largura)) - 2 * margem;
  organizarFotos(bloco, larguraDoQuadro).forEach(({ altura, fotos }) => {
    const areas = AREAS_DAS_FOTOS[fotos.length];
    aba.getRow(linha).height = (altura + 2 * margem) * 0.75;      // o Excel mede em pontos
    fotos.forEach((f, i) => {
      escreverExcel(aba, linha, ...areas[i], null);
      // Em que coluna, e a quantos pixels do começo dela, a foto começa
      let coluna = areas[i][0];
      let deslocamento = Math.round((largura(areas[i]) - f.largura) / 2);
      while (deslocamento >= pixelsDaColuna(aba, coluna)) {
        deslocamento -= pixelsDaColuna(aba, coluna);
        coluna++;
      }
      aba.addImage(livro.addImage({ base64: f.foto, extension: 'jpeg' }), {
        tl: { nativeCol: coluna - 1, nativeColOff: deslocamento * 9525,
          nativeRow: linha - 1, nativeRowOff: margem * 9525 },     // 1 pixel = 9525 EMU
        ext: { width: Math.round(f.largura), height: Math.round(f.altura) },
        editAs: 'oneCell',
      });
    });
    linha++;
    if (fotos.some((f) => f.legenda)) {
      fotos.forEach((f, i) => {
        escreverExcel(aba, linha, ...areas[i], f.legenda, { cor: PDF_CORES.cinza, tamanho: 9, alinhar: 'center' });
      });
      ajustarAltura(aba, linha, fotos.map((f, i) => [f.legenda, larguraExcel(aba, ...areas[i])]));
      linha++;
    }
  });
  return linha;
}

// Escreve um bloco e diz onde ficaram o parcial, o total e a próxima linha livre
function escreverBlocoExcel(aba, linha, bloco, lado) {
  const conteudo = montarConteudoDoBloco(bloco, lado);
  const { titulos } = conteudo;
  const posicoes = posicoesDoBloco(conteudo.larguras);
  const ultima = titulos.length - 1;               // a coluna Total
  const alinhamento = (i) => {
    if (i >= ultima - 1) return 'right';
    return conteudo.larguras[i] === null ? 'left' : 'center';
  };

  // Nome do bloco e títulos das colunas
  escreverExcel(aba, linha, 1, COLUNAS_EXCEL_ESTRUTURA, bloco.titulo,
    { fundo: PDF_CORES.noite, cor: PDF_CORES.linho, negrito: true, tamanho: 12 });
  aba.getRow(linha).height = 22;
  linha++;
  titulos.forEach((titulo, i) => escreverExcel(aba, linha, ...posicoes[i], titulo,
    { fundo: PDF_CORES.linho, cor: PDF_CORES.estrelaEscura, negrito: true, alinhar: 'center' }));
  aba.getRow(linha).height = 18;
  linha++;

  // As linhas
  const primeira = linha;
  conteudo.linhas.forEach(({ grupo, celulas, valores }) => {
    if (grupo) {
      escreverExcel(aba, linha, 1, COLUNAS_EXCEL_ESTRUTURA, grupo,
        { fundo: PDF_CORES.linho, negrito: true, alinhar: 'center' });
      ajustarAltura(aba, linha, [[grupo, larguraExcel(aba, 1, COLUNAS_EXCEL_ESTRUTURA)]]);
      linha++;
      return;
    }
    const endereco = (titulo) => {
      const i = titulos.indexOf(titulo);
      return i < 0 ? null : `${letraDaColuna(posicoes[i][0])}${linha}`;
    };
    titulos.forEach((titulo, i) => {
      const estilo = { alinhar: alinhamento(i) };
      let valor = valores[i];
      if (valor === null || valor === undefined || valor === '') {
        valor = celulas[i];                        // "a definir" ou "—"
        if (valor === 'a definir') estilo.cor = PDF_CORES.alerta;
      } else if (TITULOS_DE_DATA.includes(titulo)) {
        valor = dataExcel(valor);
        estilo.formato = FORMATO_EXCEL.data;
      } else if (titulo === 'Diárias' && bloco.tipo === 'hospedagem' && valor > 0) {
        valor = { formula: `${endereco('Check-out')}-${endereco('Check-in')}`, result: valor };
        estilo.formato = '0';
      } else if (titulo === 'Valor') {
        estilo.formato = FORMATO_EXCEL.moeda;
      } else if (titulo === 'Total') {
        // quantidade × diárias × valor (sem as que o bloco não tem)
        const partes = ['Qtde', 'Diárias', 'Valor'].map(endereco).filter(Boolean);
        valor = { formula: partes.join('*'), result: valor };
        estilo.formato = FORMATO_EXCEL.moeda;
      }
      escreverExcel(aba, linha, ...posicoes[i], valor, estilo);
    });
    ajustarAltura(aba, linha, celulas.map((texto, i) => [texto, larguraExcel(aba, ...posicoes[i])]));
    linha++;
  });

  // Parcial, taxas, total e comissão
  const parcial = linha;
  const total = parcial + conteudo.totais.findIndex((t) => t.destaque);
  const formulas = formulasDosTotais(conteudo.totais, bloco, lado, { primeira, parcial, total });
  linha = escreverTotaisExcel(aba, linha, 1, COLUNAS_EXCEL_ESTRUTURA - 1, conteudo.totais.map((t, i) => (
    { ...t, valor: { formula: formulas[i], result: t.valor } })));

  if (bloco.observacoes.trim()) {
    const texto = bloco.observacoes.trim();
    escreverExcel(aba, linha, 1, COLUNAS_EXCEL_ESTRUTURA, texto, { cor: PDF_CORES.cinza, tamanho: 9 });
    ajustarAltura(aba, linha, [[texto, larguraExcel(aba, 1, COLUNAS_EXCEL_ESTRUTURA)]]);
    linha++;
  }
  return { parcial, total, proxima: linha };
}

// As mesmas contas do calcularBloco(), escritas como fórmulas
function formulasDosTotais(totais, bloco, lado, { primeira, parcial, total }) {
  const taxas = bloco.taxas[lado];
  const linhaDoServico = totais.findIndex((t) => t.chave === 'servico');
  return totais.map(({ chave }) => {
    if (chave === 'parcial') return `SUM(H${primeira}:H${parcial - 1})`;
    if (chave === 'servico') return `H${parcial}*${taxas.servico}/100`;
    if (chave === 'iss') {
      const parteDoServico = linhaDoServico >= 0 && bloco.issSobreServico
        ? `+H${parcial + linhaDoServico}*${bloco.issSobreServico}/100` : '';
      return `(H${parcial}${parteDoServico})*${taxas.iss}/100`;
    }
    if (chave === 'comissao') return `H${parcial}*${taxas.comissao}/100`;
    return `SUM(H${parcial}:H${total - 1})`;       // total = parcial + taxas
  });
}
