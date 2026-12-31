/* ============================================================
   CONSTELA EVENTOS — Rooming List: pagamentos de terceiros
   ------------------------------------------------------------
   "Terceiro" = quem paga uma parte do quarto no lugar do
   cliente final do evento: o próprio hóspede ou outro cliente.

   Os casos mais comuns:
     'diarias'   → paga uma ou mais diárias INTEIRAS
     'diferenca' → paga só a diferença entre dois tipos de
                   quarto (ex.: o cliente paga Single e o
                   hóspede completa até o Duplo)

   Cada quarto guarda a sua lista (quartos antigos não têm):
     terceiros: [
       { id: 'k1',
         pagador: 'hospede-0',    // posição do hóspede, ou 'outro'
         nome: '',                // só quando pagador = 'outro'
         tipo: 'diferenca',
         diarias: null,           // null = todas as que sobrarem
         quando: 'ultimas',       // 'primeiras', 'ultimas' ou a data
                                  // da primeira noite: '2027-01-31'
         referencia: 'single',    // até onde o cliente final paga
         observacao: '' }
     ]
   Guardamos O QUE foi combinado, nunca o valor em reais: se a
   tarifa mudar, o valor do terceiro acompanha sozinho.

   1. Cálculos (ficam no rooming-calculos.js)
   2. Janela do quarto
   3. Prévia
   4. PDF para o financeiro
   ============================================================ */


/* ------------------------------------------------------------
   2. JANELA DO QUARTO
   Uma linha para cada pagamento de terceiro.
   ------------------------------------------------------------ */
const listaTerceiros = document.querySelector('#quarto-terceiros');

// Um campo com rótulo em cima. "chave" identifica o campo na leitura
function campoTerceiro(chave, rotulo, campo) {
  const caixa = criar('label', `terceiro__campo terceiro__campo--${chave}`);
  campo.classList.add('janela__campo', 'janela__campo--normal');
  campo.dataset.campo = chave;
  caixa.append(criar('span', 'janela__rotulo janela__rotulo--pequeno', rotulo), campo);
  return caixa;
}

function criarSelecao(opcoes, valor) {
  const selecao = criar('select');
  opcoes.forEach(([chave, texto]) => {
    const opcao = criar('option', '', texto);
    opcao.value = chave;
    selecao.appendChild(opcao);
  });
  selecao.value = valor;
  return selecao;
}

function criarEntrada(tipo, valor, atributos) {
  const entrada = criar('input');
  entrada.type = tipo;
  entrada.value = valor ?? '';
  return Object.assign(entrada, atributos);
}

function criarLinhaTerceiro(terceiro) {
  const linha = criar('li', 'terceiro');
  linha.dataset.id = terceiro.id;

  const remover = criar('button', 'botao-icone botao-icone--perigo terceiro__remover');
  remover.type = 'button';
  remover.innerHTML = ICONE_EXCLUIR;
  remover.setAttribute('aria-label', 'Remover pagamento de terceiro');
  remover.addEventListener('click', () => {
    linha.remove();
    atualizarResumoQuarto();
  });

  linha.append(
    campoTerceiro('pagador', 'Quem paga', criarSelecao(opcoesDePagador(), terceiro.pagador)),
    campoTerceiro('tipo', 'O que paga', criarSelecao([
      ['diarias', 'Diárias inteiras'],
      ['diferenca', 'Diferença de tipo de quarto'],
    ], terceiro.tipo)),
    campoTerceiro('diarias', 'Quantas diárias', criarEntrada('number', terceiro.diarias,
      { min: '1', step: '1', inputMode: 'numeric', placeholder: 'Todas' })),
    remover,
    campoTerceiro('nome', 'Nome do outro cliente', criarEntrada('text', terceiro.nome, { maxLength: 80 })),
    campoTerceiro('quando', 'Quais diárias', criarSelecao(opcoesDeNoites(), terceiro.quando ?? 'ultimas')),
    campoTerceiro('referencia', 'O cliente final paga até', criarSelecao(
      OCUPACOES.slice(0, -1).map((o) => [o.chave, o.rotulo]), terceiro.referencia)),
    campoTerceiro('observacao', 'Observação para o financeiro (opcional)', criarEntrada('text', terceiro.observacao,
      { maxLength: 200, placeholder: 'Ex.: CNPJ, contato, forma de pagamento' })),
    criar('p', 'terceiro__resultado'),
  );
  return linha;
}

// Os hóspedes digitados na janela + "Outro cliente"
function opcoesDePagador() {
  const ocupacao = ocupacaoEscolhida();
  const vagas = ocupacao ? ocupacao.vagas : 0;
  const hospedes = Array.from({ length: vagas }, (_, i) => {
    const nome = rascunhoHospedes[i] && rascunhoHospedes[i].nome;
    return [`hospede-${i}`, nome ? `${nome} (hóspede)` : `Hóspede ${i + 1}`];
  });
  return [...hospedes, ['outro', 'Outro cliente']];
}

// Primeiras, últimas, ou uma noite certa da estadia
function opcoesDeNoites() {
  const [checkin, checkout] = [campoCheckin.value, campoCheckout.value];
  const noites = Array.from({ length: contarDiarias(checkin, checkout) }, (_, i) => somarDias(checkin, i));
  return [
    ['', 'Escolha...'],
    ['primeiras', 'Primeiras da estadia'],
    ['ultimas', 'Últimas da estadia'],
    ...noites.map((data) => [data, `A partir de ${formatarData(data)}`]),
  ];
}

function mostrarTerceirosNaJanela(terceiros) {
  listaTerceiros.innerHTML = '';
  terceiros.forEach((t) => listaTerceiros.appendChild(criarLinhaTerceiro(t)));
}

function lerTerceiros() {
  return [...listaTerceiros.children].map((linha) => {
    const ler = (chave) => linha.querySelector(`[data-campo="${chave}"]`).value.trim();
    return {
      id: linha.dataset.id,
      pagador: ler('pagador'),
      nome: ler('pagador') === 'outro' ? ler('nome') : '',
      tipo: ler('tipo'),
      diarias: ler('diarias') === '' ? null : Number(ler('diarias')),
      quando: ler('quando'),
      referencia: ler('referencia'),
      observacao: ler('observacao'),
    };
  });
}

/*
  Os nomes, o tipo do quarto e as datas mudam enquanto a janela
  está aberta. Aqui as listas "Quem paga" e "Quais diárias"
  acompanham. Se a vaga do
  pagador deixou de existir (Triplo → Duplo), o campo fica
  vazio e o quarto só salva depois de escolher de novo.
*/
function atualizarPagadores() {
  atualizarSelecoes('pagador', opcoesDePagador());
  atualizarSelecoes('quando', opcoesDeNoites());
}

function atualizarSelecoes(chaveDoCampo, opcoes) {
  listaTerceiros.querySelectorAll(`[data-campo="${chaveDoCampo}"]`).forEach((selecao) => {
    const atual = selecao.value;
    const iguais = selecao.options.length === opcoes.length
      && opcoes.every(([chave, texto], i) => selecao.options[i].value === chave && selecao.options[i].text === texto);
    if (!iguais) selecao.replaceChildren(...criarSelecao(opcoes, atual).children);
    selecao.value = atual;      // sem a opção na lista, fica vazio
    if (selecao.selectedIndex < 0 && opcoes[0][0] === '') selecao.value = '';
  });
}

// Mostra em cada linha o valor calculado (ou o problema)
function atualizarLinhasDeTerceiros(itens) {
  [...listaTerceiros.children].forEach((linha, i) => {
    const item = itens[i];
    const campo = (chave) => linha.querySelector(`[data-campo="${chave}"]`);
    linha.querySelector('.terceiro__campo--nome').hidden = campo('pagador').value !== 'outro';
    linha.querySelector('.terceiro__campo--referencia').hidden = campo('tipo').value !== 'diferenca';

    // Todas as diárias, ou estadia inteira: não há o que escolher
    const quantas = Number(campo('diarias').value);
    linha.querySelector('.terceiro__campo--quando').hidden = !quantas
      || quantas >= contarDiarias(campoCheckin.value, campoCheckout.value);

    const resultado = linha.querySelector('.terceiro__resultado');
    resultado.classList.toggle('texto-alerta', Boolean(item && item.problema));
    if (!item) resultado.textContent = '';
    else resultado.textContent = item.problema
      || `${item.descricao}: ${formatarMoeda(item.valores.comTaxas)} com taxas`;
  });
}

// Confere antes de salvar. Devolve a mensagem de erro, ou ''
function erroNosTerceiros(quarto) {
  for (const t of quarto.terceiros) {
    if (!t.pagador) return 'Escolha quem paga em cada pagamento de terceiro.';
    if (t.pagador === 'outro' && !t.nome) return 'Digite o nome do outro cliente que vai pagar.';
    if (t.diarias !== null && (!Number.isInteger(t.diarias) || t.diarias < 1)) {
      return 'A quantidade de diárias do terceiro deve ser um número inteiro, a partir de 1.';
    }
  }
  const item = calcularQuarto(quarto).terceiros.find((i) => i.impede);
  return item ? item.problema : '';
}

document.querySelector('#quarto-add-terceiro').addEventListener('click', () => {
  const ocupacao = ocupacaoEscolhida();
  const linha = criarLinhaTerceiro({
    id: novoId(),
    pagador: ocupacao ? `hospede-${ocupacao.vagas - 1}` : 'outro',
    nome: '',
    tipo: 'diarias',
    diarias: 1,
    quando: '',          // quem cadastra escolhe
    referencia: 'single',
    observacao: '',
  });
  listaTerceiros.appendChild(linha);
  atualizarResumoQuarto();
  linha.querySelector('select').focus();
});


/* ------------------------------------------------------------
   3. PRÉVIA (opção "Terceiros")
   ------------------------------------------------------------ */
const COLUNAS_TERCEIROS = ['Quarto', 'Quem paga', 'CPF / contato', 'O que paga',
  'Diária', 'Total s/ taxas', 'Total c/ taxas', 'Observação'];

// As células de uma linha, iguais na prévia e no PDF
function celulasDoTerceiro(linha) {
  const { valores, pagador } = linha;
  return [
    linha.numero,
    `${pagador.nome}\n${pagador.quem}`,
    [pagador.documento, pagador.contato].filter(Boolean).join('\n') || '—',
    linha.problema ? `${linha.descricao}\n${linha.problema}` : linha.descricao,
    valores ? formatarMoeda(valores.tarifa) : '—',
    valores ? formatarMoeda(valores.semTaxas) : '—',
    valores ? formatarMoeda(valores.comTaxas) : 'Sem valor',
    linha.terceiro.observacao || '',
  ];
}

// Do valor cheio dos quartos até o que é cobrado do cliente final
function resumoDeTerceiros(totais) {
  const cliente = calcularTotais('cliente');
  return [
    ['Total dos quartos', cliente.comTaxas + totais.comTaxas],
    ['Cobrado do cliente final', cliente.comTaxas],
    ['TOTAL DE TERCEIROS', totais.comTaxas],
  ];
}

function mostrarPreviaTerceiros(area) {
  const linhas = listarTerceiros();
  if (linhas.length === 0) {
    area.appendChild(criar('p', 'aviso-vazio',
      'Nenhum pagamento de terceiro. Para registrar, edite o quarto e use "Adicionar pagamento de terceiro".'));
    return;
  }

  const rolagem = criar('div', 'tabela-rolagem');
  const tabela = criar('table', 'tabela-previa');
  const topo = criar('tr');
  COLUNAS_TERCEIROS.forEach((titulo, i) => {
    const celula = criar('th', i >= 4 && i <= 6 ? 'numero' : '', titulo);
    celula.scope = 'col';
    topo.appendChild(celula);
  });
  const cabecalho = criar('thead');
  cabecalho.appendChild(topo);

  const corpo = criar('tbody');
  linhas.forEach((linha) => {
    const tr = criar('tr', linha.problema ? 'linha-alerta' : '');
    celulasDoTerceiro(linha).forEach((texto, i) => {
      tr.appendChild(criar('td', i >= 4 && i <= 6 ? 'numero' : 'tabela-previa__linhas', texto));
    });
    corpo.appendChild(tr);
  });
  tabela.append(cabecalho, corpo);
  rolagem.appendChild(tabela);
  area.appendChild(rolagem);

  const totais = totaisDeTerceiros(linhas);
  const caixa = criar('dl', 'previa-totais');
  function linhaTotal(rotulo, valor, classe) {
    const grupo = criar('div', `previa-totais__linha ${classe}`);
    grupo.append(criar('dt', '', rotulo), criar('dd', '', formatarMoeda(valor)));
    caixa.appendChild(grupo);
  }
  totais.porPagador.forEach((p) => linhaTotal(p.nome, p.total, 'previa-totais__linha--taxa'));
  resumoDeTerceiros(totais).forEach(([rotulo, valor], i) =>
    linhaTotal(rotulo, valor, i === 2 ? 'previa-totais__linha--destaque' : ''));
  area.appendChild(caixa);

  if (totais.pendentes > 0) {
    area.appendChild(criar('p', 'texto-alerta previa-aviso',
      `${totais.pendentes} pagamento(s) precisam de correção. Veja o motivo na coluna "O que paga".`));
  }
}


/* ------------------------------------------------------------
   4. PDF PARA O FINANCEIRO
   Mesmo cabeçalho e rodapé dos outros PDFs (pdf-comum.js).
   ------------------------------------------------------------ */
function gerarPdfTerceiros() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const desenharTopo = () => desenharCabecalhoPdf(doc, 'ROOMING LIST', PDF_MODOS.terceiros);
  const linhas = listarTerceiros();
  const totais = totaisDeTerceiros(linhas);

  desenharInformacoesPdf(doc);

  const direita = { halign: 'right' };
  window.autoTable(doc, {
    head: [COLUNAS_TERCEIROS],
    body: linhas.map(celulasDoTerceiro),
    startY: 58,
    margin: { left: MARGEM, right: MARGEM, top: 28, bottom: 14 },
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: PDF_CORES.noite,
      lineColor: PDF_CORES.borda, lineWidth: 0.2, valign: 'middle', overflow: 'linebreak',
    },
    headStyles: { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold', halign: 'center' },
    alternateRowStyles: { fillColor: PDF_CORES.zebra },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 56 },
      2: { cellWidth: 48 },
      4: { cellWidth: 23, ...direita },
      5: { cellWidth: 25, ...direita },
      6: { cellWidth: 25, ...direita, fontStyle: 'bold' },
    },
    didParseCell: (dado) => {
      if (dado.section === 'body' && dado.column.index === 3 && linhas[dado.row.index].problema) {
        dado.cell.styles.textColor = PDF_CORES.alerta;
      }
    },
    didDrawPage: desenharTopo,
  });

  const resumo = [
    ...totais.porPagador.map((p) => [p.nome, formatarMoeda(p.total)]),
    ...resumoDeTerceiros(totais).map(([rotulo, valor]) => [rotulo, formatarMoeda(valor)]),
  ];
  if (totais.pendentes > 0) resumo.push([`${totais.pendentes} pagamento(s) com pendência`, '']);
  const linhaDoTotal = totais.porPagador.length + 2;
  window.autoTable(doc, {
    body: resumo,
    startY: doc.lastAutoTable.finalY + 5,
    margin: { left: LARGURA - MARGEM - 110, right: MARGEM, top: 28, bottom: 14 },
    tableWidth: 110,
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.8, textColor: PDF_CORES.noite },
    columnStyles: { 1: { ...direita, cellWidth: 34 } },
    didParseCell: ({ row, cell }) => {
      if (row.index === linhaDoTotal) {
        Object.assign(cell.styles, { fillColor: PDF_CORES.noite, textColor: PDF_CORES.linho, fontStyle: 'bold' });
      } else if (row.index > linhaDoTotal) {
        cell.styles.textColor = PDF_CORES.alerta;
      }
    },
    didDrawPage: desenharTopo,
  });

  desenharRodapesPdf(doc);
  return doc;
}
