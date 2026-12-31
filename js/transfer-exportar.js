/* ============================================================
   CONSTELA EVENTOS — O que sai na prévia, no PDF e no Excel da
   Lista de transfer
   ------------------------------------------------------------
   Prévia e PDF: um resumo dos veículos e uma tabela para cada um,
   pronta para entregar ao motorista (filtre por um veículo para
   baixar só o dele).
   Excel: duas abas, Pessoas (com o veículo em uma coluna, para
   filtrar) e Veículos.
   Quem desenha é o lista-exportar.js.
   ============================================================ */

// '24/02 14:30' na tela; data e hora de verdade no Excel
function celulaDataHora(linha, falta = 'A definir') {
  const texto = textoDoHorario(linha);
  if (!linha.data || !linha.horario) return { texto: texto || falta, alerta: true, alinhar: 'center' };
  return { texto, valor: dataExcel(linha.data, linha.horario), formato: FORMATO_EXCEL.dataHora, alinhar: 'center' };
}

const veiculoDaPessoa = (p) => veiculos.find((v) => v.id === p.transfer_id);

function colunasDasPessoas() {
  const sentido = SENTIDOS[sentidoAtual()];
  return [
    { titulo: 'Nome', largura: 34, celula: (p) => celulaTexto(p.nome) },
    { titulo: 'Hotel', largura: 26, celula: (p) => celulaObrigatoria(hotelDoPassageiro(p).nome, 'A confirmar') },
    { titulo: sentido.horario, largura: 15, celula: (p) => celulaDataHora(p, 'A confirmar') },
    { titulo: 'Voo', largura: 17, celula: (p) => celulaObrigatoria(aConfirmar(p.voo) ? '' : `${p.companhia} ${p.voo}`.trim(), 'A confirmar') },
    { titulo: sentido.cidade, largura: 13, celula: (p) => celulaTexto(p.cidade) },
    { titulo: 'Aeroporto', largura: 12, celula: (p) => celulaTexto(p.aeroporto) },
    { titulo: 'Grupo', largura: 15, opcional: true, celula: (p) => celulaTexto(p.grupo) },
    { titulo: 'Observação', largura: 26, opcional: true, celula: (p) => celulaTexto(p.observacao) },
  ];
}

const COLUNAS_DO_VEICULO_NA_PESSOA = [
  { titulo: 'Veículo', largura: 18, celula: (p) => celulaObrigatoria(veiculoDaPessoa(p)?.nome, 'Sem veículo') },
  { titulo: 'Saída do veículo', largura: 16, celula: (p) => (veiculoDaPessoa(p) ? celulaDataHora(veiculoDaPessoa(p)) : celulaTexto('')) },
];

const COLUNAS_DOS_VEICULOS = [
  { titulo: 'Veículo', largura: 18, celula: (v) => celulaTexto(v.nome) },
  { titulo: 'Tipo', largura: 16, celula: (v) => celulaTexto(tipoDoVeiculo(v).nome) },
  { titulo: 'Lugares', largura: 10, celula: (v) => celulaNumero(tipoDoVeiculo(v).lugares) },
  { titulo: 'Pessoas', largura: 10, celula: (v) => ({ ...celulaNumero(pessoasDoVeiculo(v).length), alerta: lotacao(v).passou }) },
  { titulo: 'Saída', largura: 15, celula: (v) => celulaDataHora(v) },
  { titulo: 'Ponto de encontro', largura: 26, opcional: true, celula: (v) => celulaTexto(v.ponto_encontro) },
  { titulo: 'Motorista', largura: 22, celula: (v) => celulaObrigatoria(v.motorista) },
  { titulo: 'Telefone', largura: 17, opcional: true, celula: (v) => celulaTexto(v.telefone) },
  { titulo: 'Placa', largura: 11, opcional: true, celula: (v) => celulaTexto(v.placa) },
  { titulo: 'Hotéis', largura: 30, opcional: true, celula: (v) => celulaTexto(totaisPorHotel(pessoasDoVeiculo(v))) },
  { titulo: 'Observação', largura: 24, opcional: true, celula: (v) => celulaTexto(v.observacao) },
];

// O título de cada tabela no PDF. No veículo, tudo o que o motorista precisa
function tituloDoBlocoPdf({ veiculo, titulo, pessoas }) {
  if (!veiculo) return `${titulo} · ${plural(pessoas.length, 'pessoa', 'pessoas')}`;
  return `${veiculo.nome} · ${tipoDoVeiculo(veiculo).nome} · ${lotacao(veiculo).texto}\n${detalhesDoVeiculo(veiculo)}`;
}

function montarConteudo(formato) {
  // Nos arquivos, os veículos vêm primeiro e quem falta fica no fim
  const todos = montarBlocos();
  const blocos = [...todos.filter((b) => b.veiculo), ...todos.filter((b) => !b.veiculo)];
  const pessoas = blocos.flatMap((b) => b.pessoas);
  const comPessoas = blocos.filter((b) => b.pessoas.length > 0);
  const daLista = blocos.filter((b) => b.veiculo).map((b) => b.veiculo);
  const resumo = montarBloco('Veículos', COLUNAS_DOS_VEICULOS, daLista);

  let saida;
  if (formato === 'excel') {
    saida = [
      ...(pessoas.length > 0 ? [montarBloco('Pessoas', [...COLUNAS_DO_VEICULO_NA_PESSOA, ...colunasDasPessoas()], pessoas)] : []),
      ...(daLista.length > 0 ? [resumo] : []),
    ];
  } else {
    saida = [
      // Um veículo só: o título da tabela dele já diz tudo
      ...(daLista.length > 1 || comPessoas.length === 0 ? [resumo] : []),
      ...comPessoas.map((b) => montarBloco(tituloDoBlocoPdf(b), colunasDasPessoas(), b.pessoas)),
    ];
  }
  const { rotulo } = SENTIDOS[sentidoAtual()];
  return {
    titulo: `Transfer · ${rotulo}`,
    tituloCurto: 'Transfer',
    vazio: blocos.length === 0,
    filtros: filtrosLigados(),
    blocos: saida,
    totais: [
      ['Pessoas', pessoas.length],
      ['Com veículo', pessoas.filter((p) => p.transfer_id).length],
      ['Sem veículo', pessoas.filter((p) => !p.transfer_id).length],
      ['Veículos', daLista.length],
    ],
    aviso: '',
  };
}
