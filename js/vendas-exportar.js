/* ============================================================
   CONSTELA EVENTOS — O que sai na prévia, no PDF e no Excel da
   Lista de vendas
   ------------------------------------------------------------
   São até quatro blocos: Vendas, Pax, Por produto e Por grupo.
   Quem desenha a prévia e os arquivos é o lista-exportar.js.
   ============================================================ */

// opcional: a coluna só sai se alguém tiver esse dado
const COLUNAS_VENDAS = [
  { titulo: 'Comprador', largura: 32, celula: (p) => celulaTexto(p.nome) },
  { titulo: 'Telefone', largura: 17, opcional: true, celula: (p) => celulaTexto(p.telefone) },
  // Endereços de e-mail são compridos demais para a folha
  { titulo: 'E-mail', largura: 30, opcional: true, soExcel: true, celula: (p) => celulaTexto(p.email) },
  { titulo: 'Venda em', largura: 13, celula: (p) => celulaData(p.data_venda) },
  { titulo: 'Produto', largura: 26, celula: (p) => celulaObrigatoria(nomeDoProduto(p)) },
  { titulo: 'Qtde.', largura: 8, celula: (p) => celulaNumero(quantidadeDaVenda(p)) },
  { titulo: 'Valor', largura: 15, celula: (p) => (p.valor === null ? celulaObrigatoria('') : { ...celulaMoeda(p.valor), texto: textoDoValor(p) }) },
  { titulo: 'Pagamento', largura: 24, celula: (p) => celulaTexto(textoDosPagamentos(p) || '—') },
  { titulo: 'Situação', largura: 14, celula: (p) => celulaTexto(SITUACOES_VENDA[p.situacao]) },
  { titulo: 'Grupo', largura: 14, opcional: true, celula: (p) => celulaTexto(p.grupo) },
  { titulo: 'Observação', largura: 28, opcional: true, celula: (p) => celulaTexto(p.observacao) },
];

// Aqui cada linha é { venda, pessoa }
const COLUNAS_PARTICIPANTES = [
  { titulo: 'Pax', largura: 32, celula: ({ pessoa }) => celulaObrigatoria(pessoa.nome, 'Nome a definir') },
  { titulo: 'Tipo', largura: 16, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.tipo) },
  { titulo: 'Comprador', largura: 28, celula: ({ venda }) => celulaTexto(venda.nome) },
  { titulo: 'Produto', largura: 24, celula: ({ venda }) => celulaObrigatoria(nomeDoProduto(venda)) },
  { titulo: 'Preço', largura: 18, celula: ({ pessoa }) => celulaTexto(pessoa.faixa) },
  { titulo: 'Situação', largura: 14, celula: ({ venda }) => celulaTexto(SITUACOES_VENDA[venda.situacao]) },
  { titulo: 'CPF', largura: 17, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.cpf) },
  { titulo: 'RG', largura: 15, opcional: true, celula: ({ pessoa }) => celulaTexto(pessoa.rg) },
  { titulo: 'Nascimento', largura: 14, opcional: true, celula: ({ pessoa }) => celulaData(pessoa.nascimento) },
];

/*
  Uma coluna para cada item adicional respondido (tamanho da
  camiseta...). Dois produtos que pedem um item com o mesmo nome
  usam a mesma coluna.
*/
function colunasDosItens(linhas) {
  const nomes = new Map();
  linhas.forEach(({ pessoa }) => itensGuardados(pessoa).forEach(({ nome }) => {
    if (!nomes.has(normalizarTexto(nome))) nomes.set(normalizarTexto(nome), nome);
  }));
  return [...nomes].map(([chave, titulo]) => ({
    titulo,
    largura: 18,
    celula: ({ pessoa }) => celulaTexto(itensGuardados(pessoa)
      .filter(({ nome }) => normalizarTexto(nome) === chave).map(({ valor }) => valor).join(', ')),
  }));
}

const colunasDoResumo = (titulo) => [
  { titulo, largura: 40, celula: (grupo) => celulaTexto(grupo.nome) },
  { titulo: 'Qtde.', largura: 10, celula: (grupo) => celulaNumero(grupo.quantidade) },
  { titulo: 'Recebido', largura: 18, celula: (grupo) => celulaMoeda(grupo.pago) },
  { titulo: 'A receber', largura: 18, celula: (grupo) => celulaMoeda(grupo.receber) },
];

function montarConteudo() {
  const vendas = classificar(filtrar());
  const validas = vendas.filter(vendaValida);
  const total = contarVendas(validas);
  const participantes = vendas.flatMap((venda) => venda.participantes.map((pessoa) => ({ venda, pessoa })));
  const filtros = filtrosLigados();

  const blocos = [montarBloco('Vendas', COLUNAS_VENDAS, vendas)];
  if (participantes.length > 0) {
    blocos.push(montarBloco('Pax', [...COLUNAS_PARTICIPANTES, ...colunasDosItens(participantes)], participantes));
  }
  if (validas.length > 0) {
    blocos.push(montarBloco('Por produto', colunasDoResumo('Produto'), resumirPor(validas, nomeDoProduto, 'Produto a definir')));
  }
  if (validas.some((p) => p.grupo)) {
    blocos.push(montarBloco('Por grupo', colunasDoResumo('Grupo'), resumirPor(validas, (p) => p.grupo, 'Sem grupo')));
  }
  const foraDoTotal = vendas.length - validas.length;
  return {
    titulo: 'Lista de vendas',
    tituloCurto: 'Vendas',
    vazio: vendas.length === 0,
    filtros,
    blocos,
    totais: [
      ['Vendas', total.vendas],
      ['Pax', total.quantidade],
      ['Recebido', formatarMoeda(total.pago)],
      ['A receber', formatarMoeda(total.receber)],
    ],
    aviso: foraDoTotal > 0
      ? `${plural(foraDoTotal, 'venda cancelada ou reembolsada aparece', 'vendas canceladas ou reembolsadas aparecem')} na lista, mas fora dos totais.` : '',
  };
}
