/* ============================================================
   CONSTELA EVENTOS — Prévia geral da Estrutura
   ------------------------------------------------------------
   Mostra o documento inteiro na tela, só para leitura, como ele
   sai no PDF. Os textos vêm do estrutura-conteudo.js.
   ============================================================ */
const janelaPrevia = document.querySelector('#janela-previa');
const conteudoPrevia = document.querySelector('#previa-conteudo');

function ladoDaPrevia() {
  return janelaPrevia.querySelector('input[name="previa-lado"]:checked').value;
}

function criarTotaisPrevia(totais) {
  const caixa = criar('dl', 'previa-totais');
  totais.forEach(({ rotulo, valor, destaque }) => {
    const grupo = criar('div', `previa-totais__linha ${destaque ? 'previa-totais__linha--destaque' : ''}`);
    grupo.append(criar('dt', '', rotulo), criar('dd', '', formatarMoeda(valor)));
    caixa.appendChild(grupo);
  });
  return caixa;
}

function criarBlocoPrevia(bloco, lado) {
  const { titulos, linhas, totais } = montarConteudoDoBloco(bloco, lado);
  const secao = criar('section', 'previa-bloco');
  secao.appendChild(criar('h3', 'previa-bloco__titulo', bloco.titulo));

  const tabela = criar('table', 'tabela-previa tabela-previa--estrutura');
  // As duas últimas colunas são dinheiro: alinhadas à direita
  const classe = (i) => (i >= titulos.length - 2 ? 'numero' : '');

  const topo = criar('tr');
  titulos.forEach((texto, i) => {
    const th = criar('th', classe(i), texto);
    th.scope = 'col';
    topo.appendChild(th);
  });
  const thead = criar('thead');
  thead.appendChild(topo);

  const corpo = criar('tbody');
  linhas.forEach(({ grupo, celulas }) => {
    const linha = criar('tr');
    if (grupo) {
      const th = criar('th', 'previa-bloco__grupo', grupo);
      th.colSpan = titulos.length;
      th.scope = 'colgroup';
      linha.appendChild(th);
    } else {
      celulas.forEach((texto, i) => {
        const td = criar('td', classe(i), texto);
        if (texto === 'a definir') td.classList.add('texto-alerta');
        linha.appendChild(td);
      });
    }
    corpo.appendChild(linha);
  });
  tabela.append(thead, corpo);

  const rolagem = criar('div', 'tabela-rolagem');
  rolagem.appendChild(tabela);
  secao.append(rolagem, criarTotaisPrevia(totais));
  if (bloco.observacoes.trim()) secao.appendChild(criar('p', 'previa-bloco__obs', bloco.observacoes.trim()));
  if (imagensDoBloco(bloco).length > 0) secao.appendChild(criarGaleria(bloco));
  return secao;
}

// Os serviços e os totais, só para leitura. Usado na prévia e na consulta de uma fase
function desenharServicos(dados, lado) {
  const blocos = blocosDoDocumento(dados);
  if (blocos.length === 0) return [criar('p', 'aviso-vazio', 'Nenhum serviço cadastrado ainda.')];

  const partes = [...blocos.map((bloco) => criarBlocoPrevia(bloco, lado)),
    criarTotaisPrevia(montarTotaisFinais(dados, lado))];
  const { incompletas } = calcularGeral(dados, lado);
  if (incompletas) {
    partes.push(criar('p', 'texto-alerta previa-aviso', `Linhas incompletas, fora dos totais: ${incompletas}.`));
  }
  return partes;
}

function mostrarPrevia() {
  const lado = ladoDaPrevia();
  const dados = dadosDaVersao(faseVista);        // sem consulta aberta, é a fase atual
  document.querySelector('#janela-previa-titulo').textContent = `Prévia: ${buscarFase(dados.fase).rotulo}`;

  const resumo = criar('div', 'previa-resumo');
  [['Evento', `${formatarCodigo(evento)} · ${evento.nome}`], ['Cliente', evento.cliente],
    ['CNPJ/CPF', estrutura.cnpj], ['Solicitante', estrutura.solicitante], ['Telefone', estrutura.telefone],
    ['E-mail', estrutura.email], ['Período', formatarPeriodo(estrutura)], ['Local', estrutura.local],
    ['Hotel', estrutura.hotel],
  ].filter(([, valor]) => valor).forEach(([rotulo, valor]) => {
    const item = criar('span', 'previa-resumo__item', `${rotulo}: `);
    item.appendChild(criar('strong', '', valor));
    resumo.appendChild(item);
  });
  conteudoPrevia.replaceChildren(resumo, ...desenharServicos(dados, lado));
  preencherFotos();
}

document.querySelector('#botao-previa').addEventListener('click', () => {
  // Abre com o mesmo lado que está na tela
  janelaPrevia.querySelector(`input[value="${ladoDaTela()}"]`).checked = true;
  mostrarPrevia();
  janelaPrevia.showModal();
  janelaPrevia.scrollTop = 0;
});

janelaPrevia.querySelector('.alternador').addEventListener('change', mostrarPrevia);

document.querySelector('#previa-exportar').addEventListener('click', () => {
  const lado = ladoDaPrevia();
  janelaPrevia.close();
  abrirExportar(lado);
});
