/* ============================================================
   CONSTELA EVENTOS — Excel da Malha Aérea
   ------------------------------------------------------------
   Sai a mesma lista da tela, com os mesmos filtros, ordem e
   separação do PDF: tudo vem do montarConteudoDaMalha()
   (malha-previa.js). As peças comuns ficam no excel-comum.js.
   ============================================================ */

// Largura de cada coluna, em caracteres
const LARGURAS_EXCEL_MALHA = {
  nome: 38, grupo: 14, tipo: 16, hotel: 28, companhia: 11, voo: 13,
  cidade: 18, aeroporto: 12, quando: 14, transfer: 11, observacao: 36,
  // Só na aba Geral
  trechoIn: 17, vooIn: 18, quandoIn: 14, trechoOut: 17, vooOut: 18, quandoOut: 14,
};

/*
  O valor de uma célula: data e horário viram data de verdade,
  para ordenar e filtrar no Excel. Faltando um dos dois, fica o
  texto da tela ("sem data 10:30").
*/
function valorDaMalhaExcel(p, chave, texto) {
  const centro = { alinhar: 'center' };
  // Aba Geral: a célula fala da chegada (In) ou da saída (Out)
  if (p.geral && /(In|Out)$|^transfer$/.test(chave)) {
    const voo = chave.endsWith('In') ? p.in : p.out;
    if (!voo) return [texto, centro];
    const [valor, estilo] = valorDaMalhaExcel(voo, chave.replace(/(In|Out)$/, ''), texto);
    return [valor, { ...centro, ...estilo }];
  }
  if (chave === 'quando' && p.data && p.horario) {
    return [dataExcel(p.data, p.horario), { ...centro, formato: FORMATO_EXCEL.dataHora }];
  }
  if (chave === 'transfer' && p.transfer) {
    return [horaExcel(p.transfer), { ...centro, formato: FORMATO_EXCEL.hora }];
  }
  return [texto, ['companhia', 'voo', 'aeroporto', 'quando', 'transfer'].includes(chave) ? centro : {}];
}

async function gerarExcelMalha() {
  const conteudo = montarConteudoDaMalha();
  if (conteudo.total === 0) return;

  const colunas = conteudo.colunas.length;
  const larguras = conteudo.colunas.map(({ chave }) => LARGURAS_EXCEL_MALHA[chave]);
  const { livro, aba } = await criarExcel(conteudo.rotulo, larguras);
  await escreverCabecalhoExcel(livro, aba, colunas,
    `Malha Aérea · ${conteudo.rotulo}`, `Evento ${formatarCodigo(evento)}`);

  const titulos = escreverInformacoesExcel(aba, colunas, informacoesDaMalha(conteudo).flat(), [
    ['Filtros', textoDosFiltros(conteudo)],
    ['Por hotel', conteudo.porHotel],
  ]);
  escreverTitulosExcel(aba, titulos, conteudo.colunas.map(({ titulo }) => titulo));
  fixarTitulosExcel(aba, titulos);

  let linha = titulos + 1;
  conteudo.blocos.forEach((bloco) => {
    if (bloco.titulo) {
      const texto = [bloco.titulo, bloco.hoteis].filter(Boolean).join('\n');
      escreverExcel(aba, linha, 1, colunas, texto, { fundo: PDF_CORES.linho, negrito: true });
      ajustarAltura(aba, linha, [[texto, larguraExcel(aba, 1, colunas)]], 20);
      linha++;
    }
    bloco.linhas.forEach((celulas, indice) => {
      const p = bloco.passageiros[indice];
      const fundo = indice % 2 === 0 ? [255, 255, 255] : PDF_CORES.zebra;
      celulas.forEach(({ texto, alerta }, c) => {
        const [valor, estilo] = valorDaMalhaExcel(p, conteudo.colunas[c].chave, texto);
        escreverExcel(aba, linha, c + 1, c + 1, valor,
          { fundo, ...estilo, ...(alerta ? { cor: PDF_CORES.alerta } : {}) });
      });
      ajustarAltura(aba, linha, celulas.map(({ texto }, c) => [texto, larguras[c]]));
      linha++;
    });
  });

  // Setinhas de filtro nos títulos. Com blocos não dá: as linhas
  // de título dos blocos se misturariam com os passageiros
  if (!conteudo.separadoPor) {
    aba.autoFilter = { from: { row: titulos, column: 1 }, to: { row: linha - 1, column: colunas } };
  }
  await baixarExcel(livro, nomeDoArquivoMalha(conteudo));
}

document.querySelectorAll('#botao-excel, #previa-excel').forEach((botao) => {
  botao.addEventListener('click', async () => {
    botao.disabled = true;                 // evita baixar duas vezes
    try {
      await gerarExcelMalha();
    } catch (falha) {
      console.error(falha);
      avisar('erro', 'Não foi possível gerar o Excel. Confira a internet e tente de novo. (clique para fechar)');
    } finally {
      botao.disabled = false;
    }
  });
});
