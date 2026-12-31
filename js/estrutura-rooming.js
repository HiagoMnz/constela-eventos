/* ============================================================
   CONSTELA EVENTOS — Hospedagem da Estrutura × Rooming List
   ------------------------------------------------------------
   Um bloco Hospedagem pode ser LIGADO a uma Rooming List do
   evento. Quartos iguais (categoria, tipo, camas, datas) viram
   UMA linha com a quantidade:
     12 × Luxo, Duplo, 01 cama de casal

   Os dois têm que bater. Por isso vêm da rooming, além das
   linhas: as taxas, a comissão e as tarifas. E a cada mudança
   conferimos se o bloco continua igual (veja conferirBloco).

   PAGAMENTO DE TERCEIROS: o que o hóspede ou outro cliente paga
   não entra no total do cliente. O hotel recebe o valor cheio,
   então as noites pagas por terceiros ficam numa linha separada,
   com o valor do cliente menor (ou zero).

   TAXA EM R$ POR DIÁRIA (ex.: turismo): a Hospedagem só tem taxas
   em %, então ela vai para um bloco próprio, "Taxas da hospedagem".

   O que fica guardado na estrutura:
     bloco.roomingId  → a rooming ligada (id do cartão)
     bloco.taxasDe    → no bloco de taxas: id da Hospedagem dele
     item.daRooming   → a descrição como veio da rooming (linhas
                        digitadas à mão não têm este campo)

   1. Transformar quartos em linhas
   2. Aplicar no bloco e conferir
   3. Tela
   ============================================================ */

// As roomings do evento: { idDoServico: dados } (null = não deu para ler)
let roomingsDoEvento = null;


/* ------------------------------------------------------------
   1. TRANSFORMAR QUARTOS EM LINHAS
   ------------------------------------------------------------ */
/*
  Divide as noites de UM quarto conforme quem paga. Sem terceiros,
  é um trecho só. Com eles, cada sequência de noites do mesmo
  pagador vira um trecho, nas datas escolhidas na rooming.
*/
function trechosDoQuarto(quarto) {
  const conta = calcularQuarto(quarto);
  const cliente = conta.cliente ? conta.cliente.tarifa : null;
  const pagos = conta.terceiros.filter((t) => t.valores);
  const donoDaNoite = (noite) => pagos.find((t) => t.noites.includes(noite)) || null;

  const trechos = [];
  for (let noite = 0; noite < Math.max(1, conta.diarias); noite++) {
    const dono = donoDaNoite(noite);
    const ultimo = trechos.at(-1);
    if (ultimo && ultimo.dono === dono) ultimo.noites += 1;
    else trechos.push({ dono, inicio: noite, noites: conta.diarias ? 1 : 0 });
  }

  return trechos.map(({ dono, inicio, noites }) => {
    const ehDiaria = Boolean(dono) && dono.terceiro.tipo === 'diarias';
    let nota = '';
    if (ehDiaria) nota = ' (diária paga por terceiro)';
    else if (dono) nota = ` (diferença de ${buscarOcupacao(dono.terceiro.referencia).rotulo} para ${conta.ocupacaoCobrada.rotulo} paga por terceiro)`;
    return {
      conta,
      noites,
      nota,
      diariaDeTerceiro: ehDiaria,
      cliente: dono ? cliente - dono.valores.tarifa : cliente,
      fornecedor: conta.fornecedor ? conta.fornecedor.tarifa : null,
      checkin: noites ? somarDias(conta.checkin, inicio) : conta.checkin,
      checkout: noites ? somarDias(conta.checkin, inicio + noites) : conta.checkout,
    };
  });
}

// Tudo o que o bloco precisa ter para ficar igual à rooming
function lerRoomingParaBloco(dados, idBloco) {
  return comRooming(dados, () => {
    const linhas = new Map();      // chave → linha pronta
    const fixas = new Map();
    // O id sai da própria chave: duas pessoas puxando ao mesmo
    // tempo criam as MESMAS linhas, e nada fica em dobro
    const idDaLinha = (chave) => `${idBloco}-${chave}`.replace(/[^a-z0-9]+/gi, '-');

    const ordenados = [...rooming.quartos].sort((a, b) => {
      const posicao = (q) => rooming.categorias.findIndex((c) => c.id === q.categoriaId) * 10
        + buscarOcupacao(q.tipo).vagas;
      return posicao(a) - posicao(b);
    });
    ordenados.forEach((quarto) => {
      trechosDoQuarto(quarto).forEach((trecho) => {
        const { conta, checkin, checkout, cliente, fornecedor, nota, noites } = trecho;
        const camas = quarto.camas || '';
        // Criança isenta muda a tarifa: esse quarto não é igual aos outros
        const cobrado = conta.isentos ? ` (cobrado como ${conta.ocupacaoCobrada.rotulo}, criança isenta)` : '';
        const descricao = [conta.categoria ? conta.categoria.nome : 'Sem categoria',
          conta.ocupacao.rotulo, camas].filter(Boolean).join(', ') + cobrado + nota;
        const chave = [quarto.categoriaId, conta.ocupacao.chave, conta.ocupacaoCobrada.chave,
          camas, checkin, checkout, nota].join('|');
        if (!linhas.has(chave)) {
          linhas.set(chave, {
            id: idDaLinha(chave), descricao, daRooming: descricao, qtde: 0,
            checkin, checkout, valor: { cliente, fornecedor },
          });
        }
        linhas.get(chave).qtde += 1;

        rooming.taxas.forEach((taxa, i) => {
          if (taxa.tipo === '%' || !noites) return;
          const valor = {
            cliente: conta.cliente && !trecho.diariaDeTerceiro ? taxa.valor : 0,
            fornecedor: conta.fornecedor ? taxa.valor : 0,
          };
          if (!valor.cliente && !valor.fornecedor) return;
          const nome = taxa.nome + (trecho.diariaDeTerceiro ? ' (diárias pagas por terceiros)' : '');
          const chaveTaxa = `taxa|${i}|${taxa.nome}|${valor.cliente ? 'c' : ''}${valor.fornecedor ? 'f' : ''}|${trecho.diariaDeTerceiro ? 't' : ''}`;
          if (!fixas.has(chaveTaxa)) {
            fixas.set(chaveTaxa, {
              id: idDaLinha(chaveTaxa), descricao: nome, daRooming: nome,
              qtde: 0, diarias: 1, data: '', sala: '', valor,
            });
          }
          fixas.get(chaveTaxa).qtde += noites;       // uma taxa por noite de cada quarto
        });
      });
    });

    // Taxas em %: o que tem "ISS" no nome vai para o ISS; o resto, para a de serviço
    const taxas = { servico: 0, iss: 0 };
    rooming.taxas.filter((t) => t.tipo === '%').forEach((t) => {
      taxas[/\biss\b/i.test(t.nome) ? 'iss' : 'servico'] += t.valor;
    });
    const totais = { cliente: calcularTotais('cliente'), fornecedor: calcularTotais('fornecedor') };
    return {
      itens: [...linhas.values()],
      fixas: [...fixas.values()],
      taxas,
      comissao: rooming.comissao ?? null,
      cliente: totais.cliente.comTaxas,
      fornecedor: totais.fornecedor.comTaxas,
      semTarifa: Math.max(totais.cliente.semTarifa, totais.fornecedor.semTarifa),
    };
  });
}


/* ------------------------------------------------------------
   2. APLICAR NO BLOCO E CONFERIR
   ------------------------------------------------------------ */
const veioDaRooming = (item) => item.daRooming !== undefined;

// Linha sem nada digitado: pode sair sem perguntar
const linhaVazia = (item) => !item.descricao.trim() && item.qtde === null
  && item.valor.cliente === null && item.valor.fornecedor === null;

function blocoDeTaxas(bloco) {
  return estrutura.blocos.find((b) => b.taxasDe === bloco.id);
}

/*
  Troca as linhas puxadas pelas novas e mantém as digitadas à mão.
  Se a pessoa reescreveu a descrição, a dela fica. Se falta a
  tarifa na rooming, fica o valor que já estava aqui.
*/
function trocarLinhas(itens, novas) {
  const atualizadas = novas.map((nova) => {
    const antiga = itens.find((i) => i.id === nova.id);
    if (!antiga) return nova;
    return {
      ...antiga,
      ...nova,
      descricao: antiga.descricao === antiga.daRooming ? nova.descricao : antiga.descricao,
      valor: {
        cliente: nova.valor.cliente ?? antiga.valor.cliente,
        fornecedor: nova.valor.fornecedor ?? antiga.valor.fornecedor,
      },
    };
  });
  return [...atualizadas, ...itens.filter((i) => !veioDaRooming(i) && !linhaVazia(i))];
}

function aplicarRooming(bloco, idRooming) {
  const dados = roomingsDoEvento[idRooming];
  const nova = lerRoomingParaBloco(dados, bloco.id);

  bloco.roomingId = idRooming;
  bloco.itens = trocarLinhas(bloco.itens, nova.itens);
  Object.assign(bloco.taxas.cliente, nova.taxas);
  Object.assign(bloco.taxas.fornecedor, nova.taxas);
  if (nova.comissao !== null) bloco.taxas.fornecedor.comissao = nova.comissao;
  bloco.issSobreServico = 0;        // na rooming, cada taxa incide só sobre a diária
  if (!estrutura.hotel.trim()) estrutura.hotel = dados.hotel;      // Dados gerais ainda sem hotel
  if (!bloco.fornecedor.trim() && normalizarTexto(dados.hotel) !== normalizarTexto(estrutura.hotel)) {
    bloco.fornecedor = dados.hotel;
  }

  let extra = blocoDeTaxas(bloco);
  if (!extra && nova.fixas.length > 0) {
    extra = { ...criarBloco('outros'), id: `${bloco.id}-taxas`, titulo: 'Taxas da hospedagem', taxasDe: bloco.id };
    estrutura.blocos.splice(estrutura.blocos.indexOf(bloco) + 1, 0, extra);
  }
  if (extra) {
    extra.fornecedor = bloco.fornecedor;
    extra.itens = trocarLinhas(extra.itens, nova.fixas);
    if (extra.itens.length === 0) estrutura.blocos = estrutura.blocos.filter((b) => b !== extra);
  }
}

// As linhas puxadas continuam iguais? (a descrição pode ser reescrita)
function linhasBatem(itens, novas) {
  const puxadas = itens.filter(veioDaRooming);
  return puxadas.length === novas.length && novas.every((nova) => {
    const item = puxadas.find((i) => i.id === nova.id);
    return item && ['qtde', 'checkin', 'checkout', 'diarias'].every((c) => item[c] === nova[c])
      && ['cliente', 'fornecedor'].every((lado) => nova.valor[lado] === null || item.valor[lado] === nova.valor[lado]);
  });
}

/*
  Compara o bloco com a rooming. Além das linhas, olha as taxas, a
  comissão e as linhas digitadas à mão, que também mudam o total.
*/
function conferirBloco(bloco) {
  const nova = lerRoomingParaBloco(roomingsDoEvento[bloco.roomingId], bloco.id);
  const extra = blocoDeTaxas(bloco);
  const blocos = extra ? [bloco, extra] : [bloco];
  const total = (lado) => blocos.reduce((soma, b) => soma + calcularBloco(b, lado).total, 0);

  const mesmasTaxas = bloco.issSobreServico === 0 && ['cliente', 'fornecedor'].every((lado) =>
    bloco.taxas[lado].servico === nova.taxas.servico && bloco.taxas[lado].iss === nova.taxas.iss)
    && (!extra || ['cliente', 'fornecedor'].every((lado) =>
      extra.taxas[lado].servico === 0 && extra.taxas[lado].iss === 0));
  return {
    nova,
    cliente: total('cliente'),
    fornecedor: total('fornecedor'),
    digitadas: blocos.flatMap((b) => b.itens).filter((i) => !veioDaRooming(i) && !linhaVazia(i)).length,
    mesmasTaxas,
    igual: mesmasTaxas
      && linhasBatem(bloco.itens, nova.itens)
      && linhasBatem(extra ? extra.itens : [], nova.fixas)
      && (nova.comissao === null || bloco.taxas.fornecedor.comissao === nova.comissao),
  };
}


/* ------------------------------------------------------------
   3. TELA
   ------------------------------------------------------------ */
// Busca as roomings no banco. Devolve true se alguma mudou
async function buscarRoomings() {
  const cartoes = servicos.filter((s) => s.tipo === 'rooming');
  const novas = await carregarRoomings(cartoes.map((s) => s.id));
  const mudou = !saoIguais(novas, roomingsDoEvento);
  roomingsDoEvento = novas;
  return mudou;
}

const nomeDaRooming = (id) => roomingsDoEvento?.[id]?.hotel
  || servicos.find((s) => s.id === id)?.nome || 'Rooming List';

// Roomings com quartos que ainda não estão em outro bloco desta estrutura
function roomingsLivres() {
  return Object.keys(roomingsDoEvento || {}).filter((id) =>
    roomingsDoEvento[id].quartos.length > 0 && !estrutura.blocos.some((b) => b.roomingId === id));
}

async function puxarDaRooming(bloco, idRooming, botao) {
  botao.disabled = true;
  try {
    await buscarRoomings();              // sempre a versão mais nova
  } catch {
    botao.disabled = false;
    return;                              // o aviso de erro já está na tela
  }
  // Enquanto esperávamos, o bloco pode ter sido trocado (juntarComOBanco)
  const atual = estrutura.blocos.find((b) => b.id === bloco.id);
  if (!atual || !roomingsDoEvento[idRooming]?.quartos.length) {
    mostrarTudo();
    alert('Esta Rooming List não tem quartos cadastrados.');
    return;
  }
  if (!atual.roomingId) {
    const digitadas = atual.itens.filter((i) => !linhaVazia(i));
    if (digitadas.length > 0) {
      const certeza = confirm(
        `Este bloco já tem ${digitadas.length} ${digitadas.length === 1 ? 'linha' : 'linhas'}.\n\n` +
        `OK = trocar pelos quartos da Rooming List (${nomeDaRooming(idRooming)}).\n` +
        'Cancelar = deixar como está.');
      if (!certeza) {
        botao.disabled = false;
        return;
      }
    }
    atual.itens = [];
  }
  aplicarRooming(atual, idRooming);
  mudouForma();
}

function desligarDaRooming(bloco) {
  if (!confirm('Desligar este bloco da Rooming List?\n\n'
    + 'As linhas ficam como estão, mas deixam de ser conferidas.')) return;
  const extra = blocoDeTaxas(bloco);
  [bloco, extra].filter(Boolean).forEach((b) => b.itens.forEach((i) => { delete i.daRooming; }));
  delete bloco.roomingId;
  if (extra) delete extra.taxasDe;
  mudouForma();
}

// A faixa do bloco Hospedagem: puxar, ou o resultado da conferência
function criarFaixaDaRooming(bloco) {
  const faixa = criar('div', 'elo-rooming');

  if (!bloco.roomingId) {
    const livres = roomingsLivres();
    if (livres.length === 0) return faixa;           // vazia: o CSS esconde
    const escolha = criar('select', 'celula');
    escolha.setAttribute('aria-label', 'Qual Rooming List puxar?');
    escolha.append(...livres.map((id) => criarOpcao(id, nomeDaRooming(id))));
    const botao = criar('button', 'botao botao--secundario botao--pequeno', livres.length === 1
      ? `Puxar quartos da Rooming List (${nomeDaRooming(livres[0])})` : 'Puxar quartos da Rooming List');
    botao.type = 'button';
    botao.addEventListener('click', () => puxarDaRooming(bloco, escolha.value, botao));
    if (livres.length > 1) faixa.appendChild(escolha);
    faixa.appendChild(botao);
    return faixa;
  }

  const texto = criar('p', 'elo-rooming__texto');
  faixa.appendChild(texto);
  const desligar = criarBotaoTexto('Desligar', () => desligarDaRooming(bloco));
  if (!roomingsDoEvento || !roomingsDoEvento[bloco.roomingId]) {
    faixa.classList.add('elo-rooming--diferente');
    texto.textContent = roomingsDoEvento
      ? 'A Rooming List ligada a este bloco não existe mais. As linhas continuam aqui.'
      : 'Não deu para conferir com a Rooming List. Recarregue a página para tentar de novo.';
    faixa.appendChild(desligar);
    return faixa;
  }

  const { nova, igual, cliente, fornecedor, digitadas, mesmasTaxas } = conferirBloco(bloco);
  const nome = nomeDaRooming(bloco.roomingId);
  const avisos = [];
  const totalBate = Math.abs(nova.cliente - cliente) < 0.005 && Math.abs(nova.fornecedor - fornecedor) < 0.005;
  if (igual) {
    texto.textContent = totalBate
      ? `✓ Igual à Rooming List (${nome})`
      : `Os quartos são iguais aos da Rooming List (${nome}), mas o total é outro`;
  } else {
    faixa.classList.add('elo-rooming--diferente');
    texto.textContent = `Diferente da Rooming List (${nome})`;
    [['Cliente', nova.cliente, cliente], ['Fornecedor', nova.fornecedor, fornecedor]].forEach(([lado, la, aqui]) => {
      if (Math.abs(la - aqui) >= 0.005) avisos.push(`${lado}: ${formatarMoeda(la)} na Rooming List e ${formatarMoeda(aqui)} aqui.`);
    });
    if (!mesmasTaxas) avisos.push('As taxas são diferentes.');
    if (avisos.length === 0) avisos.push('Os totais são iguais, mas os quartos ou a comissão mudaram.');
  }
  if (digitadas > 0) {
    faixa.classList.add('elo-rooming--diferente');
    avisos.push(`${digitadas === 1 ? 'Há 1 linha digitada' : `Há ${digitadas} linhas digitadas`} à mão, fora da Rooming List.`);
  }
  if (nova.semTarifa > 0) {
    faixa.classList.add('elo-rooming--diferente');
    avisos.push(`${nova.semTarifa} ${nova.semTarifa === 1 ? 'quarto está' : 'quartos estão'} sem tarifa na Rooming List.`);
  }
  avisos.forEach((aviso) => texto.append(criar('span', 'elo-rooming__detalhe', aviso)));

  if (!igual) {
    const botao = criar('button', 'botao botao--pequeno', 'Atualizar pela Rooming List');
    botao.type = 'button';
    botao.addEventListener('click', () => puxarDaRooming(bloco, bloco.roomingId, botao));
    faixa.appendChild(botao);
  }
  faixa.appendChild(desligar);
  return faixa;
}

// Chamada a cada mudança de valor: a conferência acompanha a digitação
function atualizarFaixas() {
  estrutura.blocos.filter((b) => b.tipo === 'hospedagem').forEach((bloco) => {
    const lugar = listaBlocos.querySelector(`[data-elo="${bloco.id}"]`);
    if (lugar) lugar.replaceChildren(criarFaixaDaRooming(bloco));
  });
}

// Voltou para esta aba (talvez vindo da rooming)? Confere de novo
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !estrutura) return;
  try {
    if (await buscarRoomings()) atualizarTotais();
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
});
