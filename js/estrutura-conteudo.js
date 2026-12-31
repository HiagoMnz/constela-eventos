/* ============================================================
   CONSTELA EVENTOS — O que aparece na prévia, no PDF e no Excel
   ------------------------------------------------------------
   Monta os TEXTOS do documento (linhas, grupos e totais). A
   prévia (estrutura-previa.js) transforma em HTML e o PDF
   (estrutura-pdf.js) desenha na folha. O Excel fica em
   estrutura-excel.js. Como a origem é a mesma,
   o que se vê na prévia é o que sai no arquivo.
   ============================================================ */

// Sala, reunião e montagem numa célula só, uma informação por linha
function textoDaSala(item) {
  const montagem = (item.montagem || '').trim();
  // Não repete a palavra se a pessoa já escreveu "Montagem em U..."
  const rotulo = !montagem || /^montagem/i.test(montagem) ? '' : 'Montagem: ';
  return [item.sala, item.descricao, rotulo + montagem].filter(Boolean).join('\n');
}

/*
  O que vai em cada linha, por tipo de bloco:
    titulos  → cabeçalho da tabela
    celulas  → o que vai em cada coluna (antes de Valor e Total).
               Datas ficam como no banco: viram texto depois
    larguras → no PDF, em mm (null = usa o espaço que sobrar)
*/
const MODELOS_BLOCO = {
  hospedagem: {
    titulos: ['Descrição', 'Qtde', 'Check-in', 'Check-out', 'Diárias'],
    celulas: (i, bloco) => [i.descricao, i.qtde, i.checkin, i.checkout, diariasDoItem(bloco, i)],
    larguras: [null, 12, 21, 21, 15],
  },
  ab: {
    titulos: ['Data', 'Horário / sala', 'Item', 'Qtde'],
    celulas: (i) => [i.data, i.servicoDeSala ? i.sala : formatarHorario(i.horario), i.descricao, i.qtde],
    larguras: [21, 36, null, 12],
  },
  // A&B com alguma linha de mais de uma diária (veja usaDiarias)
  abComDiarias: {
    titulos: ['Data', 'Horário / sala', 'Item', 'Qtde', 'Diárias'],
    celulas: (i) => [i.data, i.servicoDeSala ? i.sala : formatarHorario(i.horario), i.descricao, i.qtde, i.diarias],
    larguras: [21, 32, null, 12, 15],
  },
  salas: {
    titulos: ['Data', 'Sala, reunião e montagem', 'Pax', 'Qtde', 'Diárias'],
    celulas: (i) => [i.data, textoDaSala(i), i.pax, i.qtde, i.diarias],
    larguras: [21, null, 12, 12, 15],
  },
  // Equipamentos e outros serviços: a data e a sala viram título de grupo
  porSala: {
    titulos: ['Descrição', 'Qtde'],
    celulas: (i) => [i.descricao, i.qtde],
    larguras: [null, 14],
  },
  // Os mesmos, quando alguma linha antiga tem várias diárias
  avulso: {
    titulos: ['Descrição', 'Qtde', 'Diárias'],
    celulas: (i) => [i.descricao, i.qtde, i.diarias],
    larguras: [null, 14, 16],
  },
};

/*
  Coloca os itens na ordem do documento e separa em grupos:
  [ { titulo: 'Serviço de sala', itens: [...] }, ... ]
*/
function agruparItens(bloco) {
  const porData = (a, b) =>
    `${a.data || '9'}${a.horario || ''}`.localeCompare(`${b.data || '9'}${b.horario || ''}`);

  if (bloco.tipo === 'hospedagem') return [{ titulo: '', itens: bloco.itens }];
  if (bloco.tipo === 'salas') return [{ titulo: '', itens: [...bloco.itens].sort(porData) }];
  if (bloco.tipo === 'ab') {
    return [
      { titulo: '', itens: bloco.itens.filter((i) => !i.servicoDeSala).sort(porData) },
      { titulo: 'Serviço de sala', itens: bloco.itens.filter((i) => i.servicoDeSala).sort(porData) },
    ].filter((g) => g.itens.length > 0);
  }
  // Equipamentos e outros: um grupo por dia e sala
  // (i.grupo = "Reunião / dia", que só existe em linhas antigas)
  const tituloDoGrupo = (i) => [i.data && formatarData(i.data), i.sala, i.grupo].filter(Boolean).join(' · ');
  const grupos = new Map();
  [...bloco.itens].sort(porData).forEach((i) => {
    const titulo = tituloDoGrupo(i);
    grupos.set(titulo, [...(grupos.get(titulo) || []), i]);
  });
  return [...grupos].map(([titulo, doGrupo]) => ({ titulo, itens: doGrupo }));
}

const TITULOS_DE_DATA = ['Data', 'Check-in', 'Check-out'];

function textoDoConteudo(dado, titulo) {
  if (TITULOS_DE_DATA.includes(titulo)) return formatarData(dado);
  return String(dado ?? '—') || '—';
}

// Todos os textos de um bloco, prontos para mostrar
function montarConteudoDoBloco(bloco, lado) {
  const comDiarias = TIPOS_SEM_DIARIAS.includes(bloco.tipo) && usaDiarias(bloco.itens);
  let chave = bloco.tipo;
  if (TIPOS_POR_SALA.includes(bloco.tipo)) chave = comDiarias ? 'avulso' : 'porSala';
  else if (comDiarias) chave = 'abComDiarias';
  const modelo = MODELOS_BLOCO[chave];
  const contas = calcularBloco(bloco, lado);
  const taxas = bloco.taxas[lado];

  // Cada linha é um título de grupo { grupo } ou um item { celulas }
  const linhas = [];
  agruparItens(bloco).forEach(({ titulo, itens }) => {
    if (titulo) linhas.push({ grupo: titulo });
    itens.forEach((item) => {
      const valor = item.valor[lado];
      const total = totalDoItem(bloco, item, lado);
      const originais = modelo.celulas(item, bloco);
      linhas.push({
        // valores = números e datas originais, para o Excel
        valores: [...originais, valor, total],
        celulas: [
          ...originais.map((dado, i) => textoDoConteudo(dado, modelo.titulos[i])),
          valor === null ? 'a definir' : formatarMoeda(valor),
          total === null ? 'a definir' : formatarMoeda(total),
        ],
      });
    });
  });

  // Parcial, taxas (só as que existem) e total. "chave" diz ao Excel qual é a conta
  const totais = [{ chave: 'parcial', rotulo: 'Total parcial', valor: contas.parcial }];
  if (taxas.servico) totais.push({ chave: 'servico', rotulo: `Taxa de serviço (${formatarPorcentagem(taxas.servico)})`, valor: contas.servico });
  if (taxas.iss) totais.push({ chave: 'iss', rotulo: `ISS (${formatarPorcentagem(taxas.iss)})`, valor: contas.iss });
  totais.push({ chave: 'total', rotulo: `TOTAL ${bloco.titulo.toUpperCase()}`, valor: contas.total, destaque: true });
  if (taxas.comissao) {
    totais.push({ chave: 'comissao', rotulo: `Comissão da agência (${formatarPorcentagem(taxas.comissao)}), não somada ao total`, valor: contas.comissao });
  }

  return {
    titulos: [...modelo.titulos, 'Valor', 'Total'],
    larguras: [...modelo.larguras, 24, 26],
    linhas,
    totais,
  };
}

// Blocos que entram no documento: só os que têm itens
function blocosDoDocumento(dados, fornecedor = null) {
  return dados.blocos.filter((b) =>
    b.itens.length > 0 && (!fornecedor || fornecedorDoBloco(dados, b) === fornecedor));
}

// As linhas do fim do documento, com o total geral por último
function montarTotaisFinais(dados, lado, fornecedor = null) {
  const geral = calcularGeral(dados, lado, fornecedor);
  const finais = [];
  if (geral.comissaoAgencia) {
    finais.push({ rotulo: 'Total dos serviços', valor: geral.blocos },
      { rotulo: `Comissão da agência (${formatarPorcentagem(dados.comissaoAgencia)})`, valor: geral.comissaoAgencia });
  }
  finais.push({ rotulo: 'TOTAL GERAL', valor: geral.total, destaque: true });
  return finais;
}
