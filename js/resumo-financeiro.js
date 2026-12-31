/* ============================================================
   CONSTELA EVENTOS — Resumo financeiro (só para a equipe)
   ------------------------------------------------------------
   Mostra quanto o evento custa, quanto é cobrado e quanto sobra:
     markup = total do cliente + terceiros − total do fornecedor
     lucro  = markup + comissões a receber
   Os totais já incluem as taxas (serviço, ISS...).

   Duas páginas usam este arquivo:
     evento.html  → todos os serviços das estruturas do evento
     rooming.html → só a hospedagem daquele hotel
   Cada uma monta as suas LINHAS, sempre neste formato:
     { nome, cliente, terceiros, fornecedor, comissao }
   terceiros = o que hóspedes e outros clientes pagam à agência.
   Não é cobrado do cliente final, por isso tem coluna própria.
   ============================================================ */

// Uma linha por serviço da estrutura (contas do estrutura-calculos.js)
function linhasDaEstrutura(dados, roomings) {
  const linhas = salasAntesDeAB(dados, dados.blocos)
    .filter((bloco) => bloco.itens.length > 0)
    .map((bloco) => {
      const custo = calcularBloco(bloco, 'fornecedor');
      return {
        nome: bloco.titulo,
        cliente: calcularBloco(bloco, 'cliente').total,
        terceiros: terceirosDoBloco(bloco, roomings),
        fornecedor: custo.total,
        comissao: custo.comissao,
      };
    });
  // A % que a agência cobra do cliente no fim da proposta
  const { comissaoAgencia } = calcularGeral(dados, 'cliente');
  if (comissaoAgencia) {
    linhas.push({ nome: 'Comissão da agência (cobrada do cliente)', cliente: comissaoAgencia, terceiros: 0, fornecedor: 0, comissao: 0 });
  }
  return linhas;
}

function somarLinhas(nome, linhas) {
  const total = { nome, cliente: 0, terceiros: 0, fornecedor: 0, comissao: 0 };
  linhas.forEach((linha) => {
    total.cliente += linha.cliente;
    total.terceiros += linha.terceiros;
    total.fornecedor += linha.fornecedor;
    total.comissao += linha.comissao;
  });
  return total;
}

function calcularMarkup({ cliente, terceiros, fornecedor }) {
  const valor = cliente + terceiros - fornecedor;
  // Sem custo não existe porcentagem (seria dividir por zero)
  const porcentagem = fornecedor
    ? `${(valor / fornecedor * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
    : '—';
  return { valor, porcentagem };
}

function criarLinhaFinanceira(linha, comTerceiros) {
  const markup = calcularMarkup(linha);
  const tr = criar('tr');
  const nome = criar('th', '', linha.nome);
  nome.scope = 'row';
  tr.appendChild(nome);
  [linha.fornecedor, linha.cliente, ...(comTerceiros ? [linha.terceiros] : []), markup.valor, markup.porcentagem, linha.comissao, markup.valor + linha.comissao]
    .forEach((valor) => {
      const texto = typeof valor === 'number' ? formatarMoeda(valor) : valor;
      tr.appendChild(criar('td', valor < 0 ? 'numero texto-alerta' : 'numero', texto));
    });
  return tr;
}

/*
  Desenha o resumo inteiro. "grupos" = [ { titulo, linhas } ].
  Com mais de um grupo (várias estruturas), cada um ganha um
  título e um subtotal.
*/
function criarResumoFinanceiro(grupos) {
  const total = somarLinhas('Total geral', grupos.flatMap((g) => g.linhas));
  const markup = calcularMarkup(total);
  const comTerceiros = total.terceiros > 0;        // a coluna só aparece quando existe
  const partes = document.createDocumentFragment();

  // --- Os números principais, em destaque ---
  const cartoes = criar('dl', 'financeiro');
  [
    ['Total do fornecedor', formatarMoeda(total.fornecedor)],
    ['Total do cliente', formatarMoeda(total.cliente)],
    ...(comTerceiros ? [['Pago por terceiros', formatarMoeda(total.terceiros), 'fora do total do cliente']] : []),
    ['Markup', formatarMoeda(markup.valor), markup.porcentagem === '—' ? '' : `${markup.porcentagem} sobre o fornecedor`],
    ['Comissões a receber', formatarMoeda(total.comissao)],
    ['Lucro com comissão', formatarMoeda(markup.valor + total.comissao), 'markup + comissões'],
  ].forEach(([rotulo, valor, detalhe], i, lista) => {
    const cartao = criar('div', i === lista.length - 1 ? 'financeiro__item financeiro__item--lucro' : 'financeiro__item');
    cartao.append(criar('dt', '', rotulo), criar('dd', 'financeiro__valor', valor));
    if (detalhe) cartao.appendChild(criar('dd', 'financeiro__detalhe', detalhe));
    cartoes.appendChild(cartao);
  });

  // --- Serviço por serviço ---
  const tabela = criar('table', 'tabela-resumo');
  const topo = criar('tr');
  const titulos = ['Serviço', 'Fornecedor', 'Cliente', ...(comTerceiros ? ['Terceiros'] : []), 'Markup', 'Markup %', 'Comissão', 'Lucro'];
  titulos.forEach((texto, i) => {
    const th = criar('th', i ? 'numero' : '', texto);
    th.scope = 'col';
    topo.appendChild(th);
  });
  const thead = criar('thead');
  thead.appendChild(topo);
  const corpo = criar('tbody');
  grupos.forEach(({ titulo, linhas }) => {
    if (grupos.length > 1) {
      const linha = criar('tr', 'financeiro__grupo');
      const th = criar('th', '', titulo);
      th.colSpan = titulos.length;
      th.scope = 'colgroup';
      linha.appendChild(th);
      corpo.appendChild(linha);
    }
    corpo.append(...linhas.map((linha) => criarLinhaFinanceira(linha, comTerceiros)));
    if (grupos.length > 1) {
      const subtotal = criarLinhaFinanceira(somarLinhas(`Total de ${titulo}`, linhas), comTerceiros);
      subtotal.className = 'financeiro__subtotal';
      corpo.appendChild(subtotal);
    }
  });
  const rodape = criar('tfoot');
  rodape.appendChild(criarLinhaFinanceira(total, comTerceiros));
  tabela.append(thead, corpo, rodape);
  const rolagem = criar('div', 'bloco__rolagem');
  rolagem.appendChild(tabela);

  partes.append(cartoes, rolagem);
  return partes;
}

// Valor que falta deixa o lucro errado: melhor avisar do que esconder
function criarAvisoFinanceiro(semFornecedor, semCliente, oQue) {
  const partes = [];
  if (semFornecedor) partes.push(`${semFornecedor} sem valor do fornecedor`);
  if (semCliente) partes.push(`${semCliente} sem valor do cliente`);
  if (partes.length === 0) return null;
  return criar('p', 'texto-alerta previa-aviso',
    `Atenção: há ${oQue} fora da conta (${partes.join(' e ')}). O markup e o lucro só ficam certos com tudo preenchido.`);
}
