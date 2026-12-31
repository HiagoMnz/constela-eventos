/* ============================================================
   CONSTELA EVENTOS — Prévia da Malha Aérea
   ------------------------------------------------------------
   A prévia, o PDF e o Excel mostram EXATAMENTE a lista da tela: mesmo
   sentido (chegadas, saídas ou geral), busca, filtros, classificação
   e "Separar por". Os textos dos três saem da mesma função,
   montarConteudoDaMalha(), então nunca ficam diferentes.
   O PDF fica em malha-pdf.js e o Excel em malha-excel.js.
   ============================================================ */
const janelaPrevia = document.querySelector('#janela-previa');
const conteudoPrevia = document.querySelector('#previa-conteudo');


/* ------------------------------------------------------------
   1. O QUE VAI SAIR
   ------------------------------------------------------------ */

// O texto de uma célula. alerta = informação que ainda falta
function textoDaCelula(p, chave) {
  if (p.geral && COLUNAS_GERAL.find((c) => c.chave === chave).voo) return textoDoVooGeral(p, chave);
  if (chave === 'hotel') {
    const { nome } = hotelDoPassageiro(p);
    return { texto: nome || 'A confirmar', alerta: !nome };
  }
  if (chave === 'voo') {
    const falta = aConfirmar(p.voo);
    return { texto: falta ? 'A confirmar' : p.voo, alerta: falta };
  }
  if (chave === 'quando') {
    return {
      texto: `${p.data ? formatarData(p.data).slice(0, 5) : 'sem data'} ${p.horario || '--:--'}`,
      alerta: !p.data || !p.horario,
    };
  }
  return { texto: p[chave] || (chave === 'transfer' ? '—' : ''), alerta: false };
}

// Os filtros ligados: [{ rotulo: 'Hotel', valor: 'Hotel Sol' }]
function filtrosLigados() {
  const ligados = [...FILTROS.map((f) => f.campo), campoSituacao]
    .filter((campo) => campo.value)
    .map((campo) => ({
      rotulo: campo.labels[0].textContent.trim(),
      valor: campo.selectedOptions[0].textContent.trim(),
    }));
  const busca = campoBusca.value.trim();
  if (busca) ligados.push({ rotulo: 'Busca', valor: busca });
  return ligados;
}

function montarConteudoDaMalha() {
  const sentido = SENTIDOS[sentidoAtual()];
  const colunas = colunasDoSentido(sentidoAtual());
  const lista = classificar(filtrar());
  const separacao = SEPARACOES[campoSeparar.value];
  const colunaDaOrdem = colunas.find((c) => c.chave === ordem.chave);

  // Sem separação, a lista inteira é um bloco só, sem título
  const grupos = separacao ? separar(lista, separacao) : [lista];
  return {
    rotulo: sentido.rotulo,
    total: lista.length,
    filtros: filtrosLigados(),
    separadoPor: separacao ? campoSeparar.selectedOptions[0].textContent : '',
    ordenadoPor: (ordem.chave === 'quando' ? 'Data e horário' : colunaDaOrdem.titulo(sentido))
      + (ordem.crescente ? '' : ' (do último ao primeiro)'),
    porHotel: totaisPorHotel(lista),
    colunas: colunas.map((c) => ({ chave: c.chave, titulo: c.titulo(sentido) })),
    blocos: grupos.filter((itens) => itens.length > 0).map((itens) => ({
      titulo: separacao ? `${separacao.titulo(itens[0])} · ${plural(itens.length, 'pax', 'pax')}` : '',
      hoteis: separacao && separacao !== SEPARACOES.hotel ? totaisPorHotel(itens) : '',
      passageiros: itens,          // o Excel precisa das datas originais
      linhas: itens.map((p) => colunas.map((c) => textoDaCelula(p, c.chave))),
    })),
  };
}


/* ------------------------------------------------------------
   2. A JANELA
   ------------------------------------------------------------ */
function criarTabelaDaPrevia({ colunas, blocos }) {
  const tabela = criar('table', 'tabela-previa');
  const cabecalho = criar('thead');
  const titulos = criar('tr');
  colunas.forEach(({ titulo }) => {
    const th = criar('th', '', titulo);
    th.scope = 'col';
    titulos.appendChild(th);
  });
  cabecalho.appendChild(titulos);
  tabela.appendChild(cabecalho);

  blocos.forEach((bloco) => {
    const corpo = criar('tbody');
    if (bloco.titulo) {
      const linha = criar('tr');
      const th = criar('th', 'previa-bloco__grupo previa-bloco__grupo--malha', bloco.titulo);
      th.colSpan = colunas.length;
      th.scope = 'rowgroup';
      if (bloco.hoteis) th.appendChild(criar('span', 'tabela-malha__hoteis', bloco.hoteis));
      linha.appendChild(th);
      corpo.appendChild(linha);
    }
    bloco.linhas.forEach((celulas) => {
      const linha = criar('tr');
      celulas.forEach(({ texto, alerta }, i) => {
        // Voo e horário não quebram em duas linhas
        const fixo = /^(voo|quando)/.test(colunas[i].chave) ? 'tabela-malha__fixo' : '';
        linha.appendChild(criar('td', `${fixo} ${alerta ? 'texto-alerta' : ''}`.trim(), texto));
      });
      corpo.appendChild(linha);
    });
    tabela.appendChild(corpo);
  });

  const rolagem = criar('div', 'tabela-rolagem tabela-rolagem--previa-malha');
  rolagem.appendChild(tabela);
  return rolagem;
}

function mostrarPrevia() {
  const conteudo = montarConteudoDaMalha();
  document.querySelector('#janela-previa-titulo').textContent = `Prévia: ${conteudo.rotulo}`;

  const resumo = criar('div', 'previa-resumo');
  [
    ['Passageiros', conteudo.total],
    ...conteudo.filtros.map(({ rotulo, valor }) => [rotulo, valor]),
    ...(conteudo.separadoPor ? [['Separado por', conteudo.separadoPor]] : []),
    ['Em ordem de', conteudo.ordenadoPor],
  ].forEach(([rotulo, valor]) => {
    const item = criar('span', 'previa-resumo__item', `${rotulo}: `);
    item.appendChild(criar('strong', '', String(valor)));
    resumo.appendChild(item);
  });

  conteudoPrevia.replaceChildren(resumo, conteudo.total > 0
    ? criarTabelaDaPrevia(conteudo)
    : criar('p', 'aviso-vazio', 'Nenhum passageiro com esses filtros.'));
  document.querySelector('#previa-exportar').disabled = conteudo.total === 0;
  document.querySelector('#previa-excel').disabled = conteudo.total === 0;
}

document.querySelector('#botao-previa').addEventListener('click', () => {
  mostrarPrevia();
  janelaPrevia.showModal();
});
