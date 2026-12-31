/* ============================================================
   CONSTELA EVENTOS — Atendimento, itens e estoque
   ------------------------------------------------------------
   1. Janela da pessoa: chegada e o que ela pegou
   2. Janela "Itens e estoque"
   ============================================================ */


/* ------------------------------------------------------------
   1. ATENDER UMA PESSOA
   Cada toque é gravado na hora, sem botão de salvar.
   ------------------------------------------------------------ */
const janelaAtender = document.querySelector('#janela-atender');
const erroAtender = document.querySelector('#erro-atender');
let atendendo = null;        // o id da pessoa na janela

const pessoaAtendida = () => pessoas.find((p) => p.id === atendendo);

function abrirAtendimento(id) {
  atendendo = id;
  erroAtender.textContent = '';
  mostrarAtendimento();
  if (!janelaAtender.open) janelaAtender.showModal();
}

const quantosPegaram = (item) => pessoas.filter((p) => p.pegou.includes(item.id)).length;

// Quantos restam de um item (null = sem controle de estoque)
function restamDoItem(item) {
  return item.quantidade === null ? null : item.quantidade - quantosPegaram(item);
}

function textoDoEstoque(item) {
  const restam = restamDoItem(item);
  if (restam === null) return '';
  return restam > 0 ? `restam ${restam}` : 'estoque zerado';
}

function mostrarAtendimento() {
  const p = pessoaAtendida();
  if (!p) {                                // outra pessoa excluiu
    janelaAtender.close();
    return;
  }
  document.querySelector('#atender-nome').textContent = p.nome;
  document.querySelector('#atender-dados').textContent = [
    p.cpf ? `CPF ${p.cpf}` : 'Sem CPF',
    p.nascimento ? `Nascimento ${formatarData(p.nascimento)}` : '',
    p.tipo, p.grupo,
  ].filter(Boolean).join(' · ');
  const observacao = document.querySelector('#atender-observacao');
  observacao.textContent = p.observacao;
  observacao.hidden = !p.observacao;

  const chegada = document.querySelector('#atender-chegada');
  if (p.chegou_em) {
    const desfazer = criar('button', 'botao-texto', 'Desfazer');
    desfazer.type = 'button';
    desfazer.setAttribute('aria-label', 'Desfazer a chegada');
    desfazer.addEventListener('click', () => gravarAtendimento(() => desfazerChegada(p.id)));
    chegada.replaceChildren(criar('span', 'situacao situacao--chegou', textoDaChegada(p)), desfazer);
  } else {
    const chegou = criar('button', 'botao', 'Marcar chegada');
    chegou.type = 'button';
    chegou.addEventListener('click', () => gravarAtendimento(() => marcarChegada(p.id)));
    chegada.replaceChildren(chegou);
  }

  document.querySelector('#atender-falta-confirmar').hidden = Boolean(p.confirmado_em);
  document.querySelector('#atender-confirmado').hidden = !p.confirmado_em;
  document.querySelector('#atender-confirmou').textContent = `✓ ${textoDaConfirmacao(p)}`;
  const motivo = document.querySelector('#atender-motivo');
  motivo.textContent = `Motivo: ${p.confirmado_motivo}`;
  motivo.hidden = !p.confirmado_motivo;

  const area = document.querySelector('#atender-itens');
  const pegou = itensDaPessoa(p);
  area.replaceChildren(...nomesDosItens().map((nome) => {
    const grupo = criar('div', 'atender__item');
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', nome);
    grupo.append(criar('span', 'atender__nome', nome), ...opcoesDoItem(nome).map((item) => criarBotaoDoItem(p, item, pegou)));
    return grupo;
  }));
  if (itens.length === 0) return;
  area.prepend(criar('h3', 'faixa', 'O que a pessoa pegou'));

  const faltam = itensQueFaltam(p);
  if (faltam.length > 1) {
    const tudo = criar('button', 'botao botao--secundario atender__tudo', `Entregar tudo (${faltam.map(nomeDoItem).join(', ')})`);
    tudo.type = 'button';
    tudo.addEventListener('click', () => gravarAtendimento(async () => {
      await entregarItens(servico.id, p.id, faltam.map((item) => item.id));
      if (!p.chegou_em) await marcarChegada(p.id);
    }));
    area.appendChild(tudo);
  }
}

/*
  O que dá para entregar de uma vez: os itens que ela ainda não
  pegou. Nos que têm tamanho, só se o dela já estiver previsto.
*/
function itensQueFaltam(p) {
  const pegou = itensDaPessoa(p).map((item) => item.nome);
  return nomesDosItens().filter((nome) => !pegou.includes(nome))
    .map((nome) => previstoDaPessoa(p, nome) || opcoesDoItem(nome).find((item) => !item.opcao))
    .filter(Boolean);
}

function criarBotaoDoItem(p, item, pegou) {
  const entregue = pegou.includes(item);
  const botao = criar('button', 'atender__opcao', `${entregue ? '✓ ' : ''}${item.opcao || (entregue ? 'Entregue' : 'Entregar')}`);
  botao.type = 'button';
  // aria-pressed = botão que fica "ligado" ou "desligado"
  botao.setAttribute('aria-pressed', entregue);
  if (item.opcao && p.previstos.includes(item.id)) {
    botao.classList.add('atender__opcao--prevista');
    botao.appendChild(criar('small', '', 'previsto'));
  }
  const estoque = textoDoEstoque(item);
  if (estoque) botao.appendChild(criar('small', restamDoItem(item) > 0 ? '' : 'texto-alerta', estoque));
  botao.addEventListener('click', () => gravarAtendimento(async () => {
    if (entregue) {
      await desfazerEntrega(p.id, item.id);
      return;
    }
    await entregarItens(servico.id, p.id, [item.id]);
    // Trocou de tamanho: o anterior volta para o estoque
    for (const outro of pegou.filter((o) => o.nome === item.nome)) await desfazerEntrega(p.id, outro.id);
    // Se está pegando um item, é porque chegou
    if (!p.chegou_em) await marcarChegada(p.id);
  }));
  return botao;
}

async function gravarAtendimento(gravacao) {
  erroAtender.textContent = '';
  const botoes = [...janelaAtender.querySelectorAll('#atender-chegada button, #atender-itens button, #atender-recebimento button')];
  botoes.forEach((botao) => { botao.disabled = true; });      // evita toque duplo
  try {
    avisar('salvando');
    await gravacao();
    avisar('salvo');
  } catch (falha) {
    erroAtender.textContent = falha.message;
  }
  // Mesmo com erro, mostra o que ficou gravado de verdade
  try {
    await atualizarTudo();
  } catch (falha) {
    erroAtender.textContent = falha.message;
  }
  document.querySelectorAll('#atender-recebimento button').forEach((botao) => { botao.disabled = false; });
  mostrarAtendimento();
}

document.querySelector('#atender-confirmar').addEventListener('click', () => {
  janelaAtender.close();
  abrirConfirmacao(atendendo);
});
document.querySelector('#atender-manual').addEventListener('click', () => {
  abrirConfirmacaoManual(atendendo, mostrarAtendimento);
});
document.querySelector('#atender-desfazer-ok').addEventListener('click', () => {
  gravarAtendimento(() => desfazerConfirmacao(atendendo));
});
document.querySelector('#atender-pronto').addEventListener('click', () => {
  janelaAtender.close();
  campoBusca.select();
});


/* ------------------------------------------------------------
   2. ITENS E ESTOQUE
   Cada tamanho é uma linha, com a própria quantidade.
   ------------------------------------------------------------ */
const janelaItens = document.querySelector('#janela-itens');
const itemNome = document.querySelector('#item-nome');
const itemOpcao = document.querySelector('#item-opcao');
const itemQuantidade = document.querySelector('#item-quantidade');
const erroItem = document.querySelector('#erro-item');
let itemEditando = null;

function mostrarItens() {
  const area = document.querySelector('#itens-lista');
  preencherSugestoes('#itens-nomes', nomesDosItens());
  if (itens.length === 0) {
    area.replaceChildren(criar('p', 'janela__dica', 'Nenhum item ainda. Crie o primeiro abaixo.'));
    return;
  }
  const tabela = criar('table', 'itens__tabela');
  const titulos = criar('tr');
  const temPrevistos = pessoas.some((p) => p.previstos.length > 0);
  ['Item', ...(temPrevistos ? ['Previstos'] : []), 'Total', 'Saíram', 'Restam', ''].forEach((titulo) => {
    const celula = criar('th', '', titulo);
    celula.scope = 'col';
    if (!titulo) celula.appendChild(criar('span', 'visualmente-oculto', 'Ações'));
    titulos.appendChild(celula);
  });
  const cabecalho = criar('thead');
  cabecalho.appendChild(titulos);
  const corpo = criar('tbody');
  // Os tamanhos do mesmo item ficam juntos
  nomesDosItens().flatMap((nome) => itens.filter((item) => item.nome === nome)).forEach((item) => {
    const restam = restamDoItem(item);
    const linha = criar('tr');
    const nome = criar('th', '', nomeDoItem(item));
    nome.scope = 'row';
    const acoes = criar('td', 'itens__acoes');
    acoes.append(
      criarBotaoIcone(ICONE_EDITAR, `Editar ${nomeDoItem(item)}`, '', () => editarItem(item)),
      criarBotaoIcone(ICONE_EXCLUIR, `Excluir ${nomeDoItem(item)}`, 'botao-icone--perigo', () => apagarItem(item)),
    );
    const previstos = pessoas.filter((p) => p.previstos.includes(item.id)).length;
    linha.append(nome, ...(temPrevistos ? [criar('td', '', item.opcao ? previstos : '—')] : []),
      criar('td', '', item.quantidade ?? '—'), criar('td', '', quantosPegaram(item)),
      criar('td', restam !== null && restam <= 0 ? 'texto-alerta' : '', restam ?? '—'), acoes);
    corpo.appendChild(linha);
  });
  tabela.append(cabecalho, corpo);
  area.replaceChildren(tabela);
}

function editarItem(item) {
  itemEditando = item;
  itemNome.value = item ? item.nome : '';
  itemOpcao.value = item ? item.opcao : '';
  itemQuantidade.value = item ? item.quantidade ?? '' : '';
  document.querySelector('#item-titulo').textContent = item ? `Editar ${nomeDoItem(item)}` : 'Novo item';
  document.querySelector('#salvar-item').textContent = item ? 'Salvar item' : 'Adicionar item';
  document.querySelector('#cancelar-item').hidden = !item;
  erroItem.textContent = '';
  itemNome.focus();
}

async function apagarItem(item) {
  if (!confirm(`Excluir o item "${nomeDoItem(item)}"?`)) return;
  erroItem.textContent = '';
  try {
    avisar('salvando');
    await excluirItem(item.id);
    avisar('salvo');
    await atualizarTudo();
    mostrarItens();
    if (itemEditando && itemEditando.id === item.id) editarItem(null);
  } catch (falha) {
    erroItem.textContent = falha.message;
  }
}

document.querySelector('#form-item').addEventListener('submit', async (e) => {
  e.preventDefault();
  const arrumar = (campo) => campo.value.trim().replace(/\s+/g, ' ');
  const dados = {
    nome: arrumar(itemNome),
    opcao: arrumar(itemOpcao),
    quantidade: itemQuantidade.value === '' ? null : Number(itemQuantidade.value),
  };
  // "camiseta" entra no grupo da "Camiseta" que já existe
  const parecido = itens.find((outro) => outro !== itemEditando && normalizarTexto(outro.nome) === normalizarTexto(dados.nome));
  if (parecido) dados.nome = parecido.nome;
  const outros = itens.filter((outro) => outro !== itemEditando && outro.nome === dados.nome);
  if (!dados.nome) erroItem.textContent = 'Digite o nome do item.';
  else if (!e.target.checkValidity()) erroItem.textContent = 'A quantidade precisa ser um número inteiro, de 0 para cima.';
  else if (outros.some((outro) => normalizarTexto(outro.opcao) === normalizarTexto(dados.opcao))) {
    erroItem.textContent = `"${nomeDoItem(dados)}" já está na lista.`;
  } else if (outros.some((outro) => !outro.opcao) || (outros.length > 0 && !dados.opcao)) {
    erroItem.textContent = `Para ter mais de um "${dados.nome}", todos precisam de um tamanho.`;
  } else erroItem.textContent = '';
  if (erroItem.textContent) return;

  const botao = document.querySelector('#salvar-item');
  botao.disabled = true;
  try {
    avisar('salvando');
    await salvarItem(servico.id, itemEditando && itemEditando.id, dados);
    avisar('salvo');
    await atualizarTudo();
    mostrarItens();
    editarItem(null);
  } catch (falha) {
    erroItem.textContent = falha.message;
  } finally {
    botao.disabled = false;
  }
});

document.querySelector('#cancelar-item').addEventListener('click', () => editarItem(null));
document.querySelector('#fechar-itens').addEventListener('click', () => janelaItens.close());
document.querySelector('#botao-itens').addEventListener('click', () => {
  mostrarItens();
  janelaItens.showModal();
  editarItem(null);
});
