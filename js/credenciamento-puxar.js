/* ============================================================
   CONSTELA EVENTOS — Puxar pessoas da hospedagem e da malha
   ------------------------------------------------------------
   Quem já está nas Rooming Lists e na Malha Aérea do evento entra
   no Credenciamento sem digitar de novo. Quem está nas duas vira
   UMA pessoa: a hospedagem traz o CPF e o nascimento, e a malha
   traz o grupo e o tipo.

   1. Juntar as pessoas
   2. A janela

   É uma cópia feita na hora: mudar a Rooming List depois não muda
   o Credenciamento. Puxar de novo traz só quem falta.
   ============================================================ */


/* ------------------------------------------------------------
   1. JUNTAR AS PESSOAS
   Cada candidato tem o que vai para o banco (dados) e o que serve
   só para filtrar: origens, hoteis e lugares.
   ------------------------------------------------------------ */
const chaveParaPuxar = (nome) => normalizarTexto(nome).replace(/\s+/g, ' ');

function juntarCandidatos(roomings, passageiros) {
  const candidatos = [];
  const porNome = new Map();
  const porCpf = new Map();

  const criarCandidato = (nome, cpf) => {
    const novo = {
      dados: { nome: nome.trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 80), cpf, nascimento: null, grupo: '', tipo: '' },
      origens: new Set(), hoteis: new Set(), lugares: new Set(),
    };
    candidatos.push(novo);
    const chave = chaveParaPuxar(nome);
    porNome.set(chave, [...(porNome.get(chave) || []), novo]);
    return novo;
  };

  roomings.forEach(({ hotel, quartos }) => {
    quartos.flatMap((quarto) => quarto.hospedes).filter((h) => h && (h.nome || '').trim()).forEach((h) => {
      const cpf = converterCpf(h.cpf || '') || '';
      // Mesmo nome com outro CPF é outra pessoa
      const c = porCpf.get(cpf)
        || (porNome.get(chaveParaPuxar(h.nome)) || []).find(({ dados }) => !dados.cpf || !cpf)
        || criarCandidato(h.nome, cpf);
      if (cpf) {
        c.dados.cpf = cpf;
        porCpf.set(cpf, c);
      }
      c.dados.nascimento = c.dados.nascimento || h.nascimento || null;
      c.origens.add('hospedagem');
      c.hoteis.add(hotel);
    });
  });

  passageiros.filter((p) => p.nome.trim()).forEach((p) => {
    const iguais = porNome.get(chaveParaPuxar(p.nome)) || [criarCandidato(p.nome, '')];
    iguais.forEach((c) => {
      c.origens.add('malha');
      // O hotel da Rooming List vence o digitado na malha
      if (p.hotel && !c.origens.has('hospedagem')) c.hoteis.add(p.hotel);
      if (p.aeroporto) c.lugares.add(`${p.sentido}|aeroporto|${p.aeroporto}`);
      if (p.cidade) c.lugares.add(`${p.sentido}|cidade|${p.cidade}`);
      // Dois com o mesmo nome: não dá para saber de qual é o grupo
      if (iguais.length === 1) {
        c.dados.grupo = c.dados.grupo || p.grupo.toUpperCase().slice(0, 40);
        c.dados.tipo = c.dados.tipo || tipoOficial(p.tipo);
      }
    });
  });
  return candidatos.sort((a, b) => a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'));
}

async function carregarCandidatos() {
  servicos = await carregarServicosDoEvento(idEvento);      // pode ter mudado em outra aba
  const deTipo = (tipo) => servicos.filter((s) => s.tipo === tipo);
  const [roomings, ...malhas] = await Promise.all([
    carregarRoomings(deTipo('rooming').map((s) => s.id)),
    ...deTipo('malha').map((s) => carregarMalha(s.id)),
  ]);
  return juntarCandidatos(
    deTipo('rooming').filter((s) => roomings[s.id])
      .map((s) => ({ hotel: roomings[s.id].hotel || s.nome, quartos: roomings[s.id].quartos || [] })),
    malhas.flat());
}


/* ------------------------------------------------------------
   2. A JANELA
   Os três filtros se somam. Quem aparece já vem marcado: para
   trazer um hotel inteiro, é escolher o hotel e adicionar.
   ------------------------------------------------------------ */
const janelaPuxar = document.querySelector('#janela-puxar');
const origemPuxar = document.querySelector('#puxar-origem');
const hotelPuxar = document.querySelector('#puxar-hotel');
const lugarPuxar = document.querySelector('#puxar-lugar');
const listaPuxar = document.querySelector('#puxar-lista');
const situacaoPuxar = document.querySelector('#puxar-situacao');
const todosPuxar = document.querySelector('#puxar-todos');
const erroPuxar = document.querySelector('#erro-puxar');
const botaoPuxar = document.querySelector('#salvar-puxar');

const LUGARES_DA_MALHA = {
  'in|aeroporto': 'Chega no aeroporto',
  'in|cidade': 'Vem de',
  'out|aeroporto': 'Sai pelo aeroporto',
  'out|cidade': 'Vai para',
};

let candidatos = [];
let mostradosParaPuxar = [];

const emOrdem = (valores) => [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function montarFiltrosDePuxar() {
  origemPuxar.value = '';
  hotelPuxar.replaceChildren(new Option('Todos', ''),
    ...emOrdem(candidatos.flatMap((c) => [...c.hoteis])).map((hotel) => new Option(hotel, hotel)));
  const lugares = emOrdem(candidatos.flatMap((c) => [...c.lugares]));
  lugarPuxar.replaceChildren(new Option('Todos', ''), ...Object.entries(LUGARES_DA_MALHA).map(([tipo, titulo]) => {
    // optgroup = um título dentro da lista de opções
    const grupo = criar('optgroup');
    grupo.label = titulo;
    grupo.append(...lugares.filter((lugar) => lugar.startsWith(`${tipo}|`))
      .map((lugar) => new Option(`${titulo} ${lugar.slice(tipo.length + 1)}`, lugar)));
    return grupo;
  }).filter((grupo) => grupo.children.length > 0));
  [[hotelPuxar, 2], [lugarPuxar, 2]].forEach(([campo, minimo]) => { campo.disabled = campo.options.length < minimo; });
}

function mostrarCandidatos() {
  const { guardar, repetida } = criarProcuraDeRepetidos(pessoas);
  const filtrados = candidatos.filter((c) => (!origemPuxar.value || c.origens.has(origemPuxar.value))
    && (!hotelPuxar.value || c.hoteis.has(hotelPuxar.value))
    && (!lugarPuxar.value || c.lugares.has(lugarPuxar.value)));
  mostradosParaPuxar = filtrados.filter(({ dados }) => {
    if (repetida(dados)) return false;
    guardar(dados);
    return true;
  });
  listaPuxar.replaceChildren(...mostradosParaPuxar.map((c, i) => {
    const item = criar('li');
    const rotulo = criar('label');
    const caixa = criar('input');
    caixa.type = 'checkbox';
    caixa.value = i;
    caixa.checked = true;
    rotulo.append(caixa, ` ${c.dados.nome}`);
    if (c.hoteis.size > 0) rotulo.appendChild(criar('small', 'puxar__hotel', [...c.hoteis].join(', ')));
    item.appendChild(rotulo);
    return item;
  }));
  const jaEstao = filtrados.length - mostradosParaPuxar.length;
  if (candidatos.length === 0) {
    situacaoPuxar.textContent = 'Ainda não há ninguém na Rooming List nem na Malha Aérea deste evento.';
  } else {
    situacaoPuxar.textContent = [
      mostradosParaPuxar.length > 0 ? `${plural(mostradosParaPuxar.length, 'pessoa', 'pessoas')} para adicionar.` : 'Ninguém para adicionar com estes filtros.',
      jaEstao > 0 ? `${plural(jaEstao, 'já está', 'já estão')} no credenciamento.` : '',
    ].filter(Boolean).join(' ');
  }
  contarMarcados();
}

function contarMarcados() {
  const total = listaPuxar.querySelectorAll('input:checked').length;
  botaoPuxar.disabled = total === 0;
  botaoPuxar.textContent = total > 0 ? `Adicionar ${plural(total, 'pessoa', 'pessoas')}` : 'Adicionar';
  todosPuxar.hidden = mostradosParaPuxar.length === 0;
  todosPuxar.textContent = total === mostradosParaPuxar.length ? 'Desmarcar todos' : 'Marcar todos';
}

[origemPuxar, hotelPuxar, lugarPuxar].forEach((campo) => campo.addEventListener('change', mostrarCandidatos));
listaPuxar.addEventListener('change', contarMarcados);
todosPuxar.addEventListener('click', () => {
  const caixas = [...listaPuxar.querySelectorAll('input')];
  const marcar = caixas.some((caixa) => !caixa.checked);
  caixas.forEach((caixa) => { caixa.checked = marcar; });
  contarMarcados();
});

document.querySelector('#botao-puxar').addEventListener('click', async () => {
  candidatos = [];
  erroPuxar.textContent = '';
  montarFiltrosDePuxar();
  mostrarCandidatos();
  situacaoPuxar.textContent = 'Carregando...';
  janelaPuxar.showModal();
  try {
    [candidatos] = await Promise.all([carregarCandidatos(), atualizarTudo()]);
    montarFiltrosDePuxar();
    mostrarCandidatos();
  } catch (falha) {
    situacaoPuxar.textContent = '';
    erroPuxar.textContent = falha.message;
  }
});

document.querySelector('#form-puxar').addEventListener('submit', async (e) => {
  e.preventDefault();                        // fecha só depois que o banco confirmar
  const escolhidos = [...listaPuxar.querySelectorAll('input:checked')].map((caixa) => mostradosParaPuxar[caixa.value].dados);
  if (escolhidos.length === 0) return;
  botaoPuxar.disabled = true;
  erroPuxar.textContent = '';
  try {
    avisar('salvando');
    await inserirCredenciados(servico.id, escolhidos);
    await atualizarTudo();
    avisar('salvo', `${plural(escolhidos.length, 'pessoa adicionada', 'pessoas adicionadas')} ✓`);
    janelaPuxar.close();
  } catch (falha) {
    // Parte pode ter entrado: refaz a conta com o que está no banco
    await atualizarTudo().catch(() => {});
    mostrarCandidatos();
    erroPuxar.textContent = `${falha.message} Confira a lista e tente de novo.`;
  }
});
document.querySelector('#cancelar-puxar').addEventListener('click', () => janelaPuxar.close());
