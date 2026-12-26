/* ============================================================
   CONSTELA EVENTOS — Rooming List (página rooming.html)
   ------------------------------------------------------------
   1. Qual rooming abrir? (lê o endereço)
   2. Tipos de quarto (Single, Duplo, Triplo, Quádruplo)
   3. Os dados da rooming: carregar e salvar
   4. CÁLCULOS: diárias, idade/CHD, valores e taxas
   5. Topo da página (resumo)
   6. Lista de quartos (cartões)
   7. Janela "Dados do hotel"
   8. Janela "Adicionar/Editar quarto"
   9. Prévia
  10. Exportar (o PDF em si fica em rooming-pdf.js)
  11. Início

   COMO OS DADOS FICAM GUARDADOS (um objeto por rooming):
   {
     hotel: 'Hotel Estrela do Mar',
     quantidade: 40,                 // quartos contratados
     checkin: '2027-02-23',          // datas PADRÃO
     checkout: '2027-02-26',
     idadeChd: 6,                    // menores de 6 = isentos
     taxas: [ { nome: 'ISS', valor: 5, tipo: '%' } ],
     categorias: [
       { id: 'abc', nome: 'Standard',
         precos: { single: { cliente: 400, fornecedor: 350 },
                   duplo:  { cliente: 450, fornecedor: 390 }, ... } }
     ],
     quartos: [
       { id: 'xyz', tipo: 'duplo', categoriaId: 'abc',
         camas: '01 cama de casal',  // disposição das camas
         checkin: '', checkout: '',  // vazio = usa a data PADRÃO
         observacao: '',
         hospedes: [ { nome, cpf, nascimento, email, telefone }, ... ] }
     ]
   }
   ============================================================ */


/* ------------------------------------------------------------
   1. QUAL ROOMING?
   rooming.html?evento=<id do evento>&rooming=<id do serviço>
   Os dados chegam do banco na parte 11 (INÍCIO).
   ------------------------------------------------------------ */
const parametros = new URLSearchParams(window.location.search);
const idEvento = parametros.get('evento');
const idRooming = parametros.get('rooming');

let evento = null;     // { numero, cliente, nome, data... }
let servico = null;    // o cartão desta rooming: { id, tipo, nome }


/* ------------------------------------------------------------
   2. TIPOS DE QUARTO (OCUPAÇÃO)
   "vagas" = quantas pessoas cabem. A posição na lista
   também importa: OCUPACOES[0] tem 1 vaga, [1] tem 2...
   ------------------------------------------------------------ */
const OCUPACOES = [
  { chave: 'single',    rotulo: 'Single',    sigla: 'SGL', vagas: 1 },
  { chave: 'duplo',     rotulo: 'Duplo',     sigla: 'DBL', vagas: 2 },
  { chave: 'triplo',    rotulo: 'Triplo',    sigla: 'TPL', vagas: 3 },
  { chave: 'quadruplo', rotulo: 'Quádruplo', sigla: 'QPL', vagas: 4 },
];

function buscarOcupacao(chave) {
  return OCUPACOES.find((o) => o.chave === chave);
}

/*
  DISPOSIÇÃO DAS CAMAS
  As opções da lista "Disposição das camas" de cada quarto.
  Para incluir ou tirar uma opção, basta mexer aqui: a
  janela, a importação, a prévia e o PDF acompanham.
*/
const DISPOSICOES_CAMAS = [
  '01 cama de casal',
  '02 camas de solteiro',
  '01 cama de casal + 01 cama de solteiro',
  '01 cama de casal + 02 camas de solteiro',
  '02 camas de casal',
  '01 cama de casal + sofá-cama',
];


/* ------------------------------------------------------------
   3. OS DADOS DA ROOMING
   ------------------------------------------------------------ */

/*
  Cria um id curto e único, ex.: "lq3k9x2f7a".
  Date.now() sozinho pode repetir quando criamos muitos
  quartos no mesmo milissegundo (na importação!), por isso
  juntamos um pedaço aleatório (Math.random).
  toString(36) escreve o número usando 0-9 e a-z (fica curto).
*/
function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Precos vazios para as 4 ocupações
function precosVazios() {
  const precos = {};
  OCUPACOES.forEach((o) => {
    precos[o.chave] = { cliente: null, fornecedor: null };
  });
  return precos;
}

// Rooming "zerada", usada na primeira vez que a página abre
function criarRoomingNova() {
  return {
    hotel: '',
    quantidade: null,
    checkin: evento ? evento.data || '' : '',   // sugere a data do evento
    checkout: '',
    idadeChd: null,
    taxas: [],
    categorias: [{ id: novoId(), nome: 'Standard', precos: precosVazios() }],
    quartos: [],
  };
}

let rooming = null;    // os dados da rooming (formato no topo do arquivo)

/*
  DUAS PESSOAS NA MESMA ROOMING
  "roomingLida" = cópia do que está no banco, até onde sabemos.
  "versaoLida"  = o horário dessa gravação (dados.js).
  Comparando com elas, sabemos o que NÓS mudamos e o que a
  OUTRA pessoa mudou, e juntamos as duas coisas (juntar-rooming.js).
*/
let roomingLida = null;
let versaoLida = null;
let salvando = false;
let faltaSalvar = false;    // há mudança na tela que ainda não está no banco?

/*
  Salva a rooming no banco E atualiza o nome do cartão na
  página do evento (o cartão passa a mostrar o nome do hotel).

  A tela já foi atualizada antes de chamar salvar(); aqui só
  mandamos para o banco e mostramos "Salvando..." → "Salvo ✓".
  Se der erro, o aviso vermelho aparece (tratarErro).

  Um salvamento por vez: se salvar() for chamado enquanto outro
  está em andamento, o "while" dá mais uma volta no final.
*/
async function salvar() {
  faltaSalvar = true;
  if (salvando) return;
  salvando = true;
  avisar('salvando');
  try {
    let juntou = false;
    while (faltaSalvar) {
      faltaSalvar = false;
      const enviada = copiar(rooming);
      const versaoNova = await salvarRooming(servico.id, enviada, versaoLida);
      if (versaoNova === null) {
        await juntarComOBanco();       // outra pessoa gravou antes
        juntou = true;
        faltaSalvar = true;            // tenta de novo, agora com tudo junto
      } else {
        roomingLida = enviada;
        versaoLida = versaoNova;
      }
    }
    const nome = rooming.hotel || 'Rooming List';
    if (servico.nome !== nome) {
      await renomearServico(servico.id, nome);
      servico.nome = nome;
    }
    avisar('salvo', juntou ? 'Salvo ✓ Juntamos com as alterações de outra pessoa.' : undefined);
  } catch {
    faltaSalvar = true;       // o aviso de erro já está na tela
  } finally {
    salvando = false;
  }
}

/*
  Outra pessoa gravou depois que abrimos a página. Busca a
  versão dela e junta com a nossa. Só perguntamos quando as
  duas mexeram NA MESMA coisa (ex.: o mesmo quarto).
*/
async function juntarComOBanco() {
  const atual = await carregarRooming(servico.id);
  if (!atual) {
    throw tratarErro({}, 'Esta rooming list foi excluída por outra pessoa, ou o seu acesso mudou.');
  }

  const { conflitos } = juntarRoomings(roomingLida, rooming, atual.dados, true);
  let ficarComMinha = true;
  if (conflitos.length > 0) {
    ficarComMinha = confirm(
      `Outra pessoa também alterou:\n\n- ${conflitos.join('\n- ')}\n\n` +
      'OK = ficar com a SUA versão desses itens.\n' +
      'Cancelar = ficar com a versão da OUTRA pessoa.\n\n' +
      'As outras alterações das duas são mantidas.');
  }
  rooming = juntarRoomings(roomingLida, rooming, atual.dados, ficarComMinha).dados;
  roomingLida = atual.dados;
  versaoLida = atual.versao;
  mostrarTudo();
}

/*
  Aplica o que foi feito numa janela (hotel ou quarto).
  "aoAbrir" = a rooming quando a janela abriu; "editada" = ela
  com as mudanças da janela. Se chegou algo novo do banco com a
  janela aberta, isto evita apagar o que chegou.
*/
function aplicarEdicao(aoAbrir, editada) {
  rooming = juntarRoomings(aoAbrir, editada, rooming, true).dados;
  salvar();
  mostrarTudo();
}

// Saindo da página antes de terminar de salvar: o navegador pergunta
window.addEventListener('beforeunload', (e) => {
  if (salvando || faltaSalvar) e.preventDefault();
});


/* ------------------------------------------------------------
   4. CÁLCULOS
   Todas as contas ficam aqui, em funções pequenas. A tela,
   a prévia e o PDF usam AS MESMAS funções: assim os valores
   nunca ficam diferentes entre um e outro.
   ------------------------------------------------------------ */
const UM_DIA = 1000 * 60 * 60 * 24;   // milissegundos em um dia

// Transforma '2027-02-23' em uma data (meia-noite, horário local)
function paraData(texto) {
  return new Date(texto + 'T00:00:00');
}

// Quantas diárias (noites) entre check-in e check-out
function contarDiarias(checkin, checkout) {
  if (!checkin || !checkout) return 0;
  const dias = Math.round((paraData(checkout) - paraData(checkin)) / UM_DIA);
  return Math.max(0, dias);   // nunca negativo
}

/*
  Idade de alguém NUMA data (a do check-in).
  Conta os anos e tira 1 se o aniversário daquele ano
  ainda não chegou.
*/
function calcularIdade(nascimento, naData) {
  const nasc = paraData(nascimento);
  const ref = naData ? paraData(naData) : new Date();
  let idade = ref.getFullYear() - nasc.getFullYear();
  const aindaNaoFezAniversario =
    ref.getMonth() < nasc.getMonth() ||
    (ref.getMonth() === nasc.getMonth() && ref.getDate() < nasc.getDate());
  if (aindaNaoFezAniversario) idade--;
  return idade;
}

/*
  O hóspede é CHD isento? Só se:
    - a rooming tem "idade CHD" definida
    - o hóspede tem data de nascimento
    - ele é MAIS NOVO que essa idade no check-in
*/
function ehChdIsento(hospede, checkin) {
  if (rooming.idadeChd === null || rooming.idadeChd === undefined) return false;
  if (!hospede.nascimento) return false;
  return calcularIdade(hospede.nascimento, checkin) < rooming.idadeChd;
}

/*
  Datas que VALEM para o quarto: as dele, ou as padrão.
  O operador || significa "se o da esquerda estiver vazio,
  use o da direita".
*/
function datasDoQuarto(quarto) {
  return {
    checkin: quarto.checkin || rooming.checkin,
    checkout: quarto.checkout || rooming.checkout,
  };
}

/*
  Aplica as taxas sobre um valor sem taxas.
  Taxa em %      → valor × porcentagem ÷ 100
  Taxa em R$     → valor fixo × número de diárias
*/
function calcularTaxas(semTaxas, diarias) {
  return rooming.taxas.map((taxa) => ({
    nome: taxa.nome,
    valor: taxa.tipo === '%' ? semTaxas * taxa.valor / 100 : taxa.valor * diarias,
  }));
}

/*
  O CÁLCULO DE UM QUARTO. Devolve tudo o que a tela precisa.

  Regra do CHD: o hóspede isento NÃO conta na ocupação
  cobrada. Ex.: Triplo com 2 adultos + 1 criança isenta é
  cobrado com a tarifa de Duplo. (Nunca menos que Single.)
*/
function calcularQuarto(quarto) {
  const categoria = rooming.categorias.find((c) => c.id === quarto.categoriaId);
  const ocupacao = buscarOcupacao(quarto.tipo);
  const { checkin, checkout } = datasDoQuarto(quarto);
  const diarias = contarDiarias(checkin, checkout);

  const preenchidos = quarto.hospedes.filter((h) => h.nome.trim() !== '');
  const isentos = preenchidos.filter((h) => ehChdIsento(h, checkin)).length;

  const vagasCobradas = Math.max(1, ocupacao.vagas - isentos);
  const ocupacaoCobrada = OCUPACOES[vagasCobradas - 1];
  const precos = categoria ? categoria.precos[ocupacaoCobrada.chave] : null;

  // Monta os valores de UM lado (cliente ou fornecedor)
  function valores(tarifa) {
    if (tarifa === null || tarifa === undefined) return null;   // sem tarifa cadastrada
    const semTaxas = tarifa * diarias;
    const taxas = calcularTaxas(semTaxas, diarias);
    // reduce soma todos os itens: começa em 0 e vai acumulando
    const comTaxas = semTaxas + taxas.reduce((soma, t) => soma + t.valor, 0);
    return { tarifa, semTaxas, taxas, comTaxas };
  }

  return {
    categoria,
    ocupacao,
    ocupacaoCobrada,
    isentos,
    hospedes: preenchidos.length,
    checkin,
    checkout,
    diarias,
    cliente: valores(precos ? precos.cliente : null),
    fornecedor: valores(precos ? precos.fornecedor : null),
  };
}

/*
  Totais da rooming inteira para um lado ('cliente' ou
  'fornecedor'). As taxas são somadas uma a uma (pela
  posição), para o rodapé mostrar "ISS: R$ X".
*/
function calcularTotais(lado) {
  const totais = {
    semTaxas: 0,
    comTaxas: 0,
    taxas: rooming.taxas.map((t) => ({ nome: t.nome, rotulo: rotuloDaTaxa(t), valor: 0 })),
    semTarifa: 0,    // quantos quartos estão sem tarifa
  };

  rooming.quartos.forEach((quarto) => {
    const valores = calcularQuarto(quarto)[lado];
    if (!valores) {
      totais.semTarifa++;
      return;      // "return" dentro do forEach = pula para o próximo
    }
    totais.semTaxas += valores.semTaxas;
    totais.comTaxas += valores.comTaxas;
    valores.taxas.forEach((t, i) => { totais.taxas[i].valor += t.valor; });
  });

  return totais;
}

// "ISS (5%)" ou "Taxa turismo (R$ 8,00/diária)"
function rotuloDaTaxa(taxa) {
  const valor = taxa.tipo === '%'
    ? `${String(taxa.valor).replace('.', ',')}%`
    : `${formatarMoeda(taxa.valor)}/diária`;
  return `${taxa.nome} (${valor})`;
}

// Contagens para os resumos: quartos por tipo, hóspedes, CHD
function contarResumo() {
  const porTipo = {};
  OCUPACOES.forEach((o) => { porTipo[o.chave] = 0; });

  let hospedes = 0;
  let isentos = 0;
  rooming.quartos.forEach((quarto) => {
    porTipo[quarto.tipo]++;
    const calculo = calcularQuarto(quarto);
    hospedes += calculo.hospedes;
    isentos += calculo.isentos;
  });

  return { quartos: rooming.quartos.length, porTipo, hospedes, isentos };
}

// "3 Single · 5 Duplo" (só os tipos que existem)
function textoPorTipo(porTipo) {
  return OCUPACOES
    .filter((o) => porTipo[o.chave] > 0)
    .map((o) => `${porTipo[o.chave]} ${o.rotulo}`)
    .join(' · ');
}

// Número do quarto com 2 dígitos: 1 → "01"
function numeroDoQuarto(indice) {
  return String(indice + 1).padStart(2, '0');
}

/*
  CPF: deixa só os números e coloca a máscara 000.000.000-00
  aos poucos, conforme a pessoa digita.
  slice(início, fim) recorta um pedaço do texto.
*/
function formatarCpf(texto) {
  const n = String(texto ?? '').replace(/\D/g, '').slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
  if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
}


/* ------------------------------------------------------------
   5. TOPO DA PÁGINA
   ------------------------------------------------------------ */
function mostrarTopo() {
  const codigo = formatarCodigo(evento);
  const hotel = rooming.hotel || 'Hotel não definido';
  const resumo = contarResumo();

  document.title = `Rooming ${hotel} - ${codigo} | Constela Eventos`;

  const trilhaEvento = document.querySelector('#trilha-evento');
  trilhaEvento.textContent = codigo;
  trilhaEvento.href = `evento.html?id=${encodeURIComponent(idEvento)}`;
  // O botão "Voltar" leva ao mesmo lugar: os serviços do evento
  document.querySelector('#botao-voltar').href = trilhaEvento.href;
  document.querySelector('#trilha-rooming').textContent = rooming.hotel || 'Rooming List';

  document.querySelector('#rl-evento').textContent = `${codigo} · ${evento.cliente} · ${evento.nome}`;
  document.querySelector('#rl-hotel').textContent = hotel;
  document.querySelector('#rl-checkin').textContent = formatarData(rooming.checkin);
  document.querySelector('#rl-checkout').textContent = formatarData(rooming.checkout);

  // "12 de 40" e um alerta se passar do contratado
  const campoQuartos = document.querySelector('#rl-quartos');
  campoQuartos.textContent = rooming.quantidade
    ? `${resumo.quartos} de ${rooming.quantidade}`
    : String(resumo.quartos);
  campoQuartos.classList.toggle('texto-alerta', Boolean(rooming.quantidade) && resumo.quartos > rooming.quantidade);
  campoQuartos.title = campoQuartos.classList.contains('texto-alerta') ? 'Mais quartos do que o contratado' : '';

  document.querySelector('#rl-hospedes').textContent = resumo.hospedes;
  document.querySelector('#rl-chd').textContent = rooming.idadeChd !== null
    ? `Isento abaixo de ${rooming.idadeChd} anos${resumo.isentos ? ` · ${resumo.isentos} isento(s)` : ''}`
    : 'Não definido';

  document.querySelector('#rl-resumo-tipos').textContent = textoPorTipo(resumo.porTipo);
}


/* ------------------------------------------------------------
   6. LISTA DE QUARTOS
   ------------------------------------------------------------ */
const listaQuartos = document.querySelector('#lista-quartos');

// Ícones (SVG do nosso código: seguro usar innerHTML)
const ICONE_EDITAR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const ICONE_CAMA = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z"/></svg>';
const ICONE_EXCLUIR = '<svg class="botao-icone__svg" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';

// Atalho: cria um elemento com classe e texto (texto = seguro!)
function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function mostrarQuartos() {
  listaQuartos.innerHTML = '';
  rooming.quartos.forEach((quarto, indice) => {
    listaQuartos.appendChild(criarCartaoQuarto(quarto, indice));
  });
  document.querySelector('#quartos-vazio').hidden = rooming.quartos.length > 0;
}

function criarCartaoQuarto(quarto, indice) {
  const calculo = calcularQuarto(quarto);
  const item = criar('li', 'quarto');

  // --- Cabeçalho: número, categoria + tipo, botões ---
  const cabecalho = criar('div', 'quarto__cabecalho');
  cabecalho.appendChild(criar('span', 'quarto__numero', numeroDoQuarto(indice)));

  const titulos = criar('div', 'quarto__titulos');
  titulos.appendChild(criar('strong', 'quarto__categoria',
    calculo.categoria ? calculo.categoria.nome : 'Categoria removida'));
  titulos.appendChild(criar('span', 'quarto__tipo', calculo.ocupacao.rotulo));
  if (calculo.isentos > 0) {
    titulos.appendChild(criar('span', 'etiqueta',
      `Cobrado como ${calculo.ocupacaoCobrada.rotulo} · ${calculo.isentos} CHD isento`));
  }
  cabecalho.appendChild(titulos);

  const acoes = criar('div', 'quarto__acoes');
  const editar = criar('button', 'botao-icone');
  editar.type = 'button';
  editar.innerHTML = ICONE_EDITAR;
  editar.setAttribute('aria-label', `Editar quarto ${numeroDoQuarto(indice)}`);
  editar.title = 'Editar quarto';
  editar.addEventListener('click', () => abrirJanelaQuarto(quarto));

  const excluir = criar('button', 'botao-icone botao-icone--perigo');
  excluir.type = 'button';
  excluir.innerHTML = ICONE_EXCLUIR;
  excluir.setAttribute('aria-label', `Excluir quarto ${numeroDoQuarto(indice)}`);
  excluir.title = 'Excluir quarto';
  excluir.addEventListener('click', () => excluirQuarto(quarto, indice));

  acoes.append(editar, excluir);
  cabecalho.appendChild(acoes);
  item.appendChild(cabecalho);

  // --- Datas ---
  const datasProprias = Boolean(quarto.checkin || quarto.checkout);
  const datas = criar('p', 'quarto__datas',
    `${formatarData(calculo.checkin)} → ${formatarData(calculo.checkout)} · ` +
    `${calculo.diarias} ${calculo.diarias === 1 ? 'diária' : 'diárias'}`);
  if (datasProprias) datas.appendChild(criar('span', 'etiqueta etiqueta--suave', 'datas próprias'));
  item.appendChild(datas);

  // --- Camas (só aparece se foi escolhida) ---
  if (quarto.camas) {
    const camas = criar('p', 'quarto__camas');
    camas.innerHTML = ICONE_CAMA;                 // ícone do nosso código
    camas.appendChild(criar('span', '', quarto.camas));   // texto: textContent
    item.appendChild(camas);
  }

  // --- Hóspedes (uma linha por vaga) ---
  const hospedes = criar('ul', 'quarto__hospedes');
  for (let i = 0; i < calculo.ocupacao.vagas; i++) {
    const hospede = quarto.hospedes[i];
    const linha = criar('li');
    if (hospede && hospede.nome.trim()) {
      linha.textContent = hospede.nome;
      if (ehChdIsento(hospede, calculo.checkin)) {
        linha.appendChild(criar('span', 'etiqueta', 'CHD isento'));
      }
    } else {
      linha.appendChild(criar('em', 'quarto__vaga-livre', 'Vaga livre'));
    }
    hospedes.appendChild(linha);
  }
  item.appendChild(hospedes);

  if (quarto.observacao) item.appendChild(criar('p', 'quarto__obs', quarto.observacao));

  // --- Valores ---
  const valores = criar('div', 'quarto__valores');
  if (!calculo.cliente && !calculo.fornecedor) {
    valores.appendChild(criar('span', 'texto-alerta',
      `Sem tarifa para ${calculo.categoria ? calculo.categoria.nome : '?'} ${calculo.ocupacaoCobrada.rotulo}`));
  } else {
    [['cliente', 'Cliente'], ['fornecedor', 'Fornecedor']].forEach(([lado, rotulo]) => {
      const v = calculo[lado];
      const linha = criar('span', 'quarto__valor');
      linha.appendChild(criar('span', 'quarto__valor-rotulo', rotulo));
      linha.appendChild(criar('strong', '', v ? formatarMoeda(v.comTaxas) : '—'));
      valores.appendChild(linha);
    });
  }
  item.appendChild(valores);

  return item;
}

function excluirQuarto(quarto, indice) {
  if (!confirm(`Excluir o quarto ${numeroDoQuarto(indice)}?`)) return;
  rooming.quartos = rooming.quartos.filter((q) => q.id !== quarto.id);
  salvar();
  mostrarTudo();
}

// Redesenha a página inteira (topo + quartos)
function mostrarTudo() {
  mostrarTopo();
  mostrarQuartos();
}


/* ------------------------------------------------------------
   7. JANELA "DADOS DO HOTEL"
   ------------------------------------------------------------ */
const janelaConfig = document.querySelector('#janela-config');
const formConfig = document.querySelector('#form-config');
const listaTaxas = document.querySelector('#cfg-taxas');
const blocoCategorias = document.querySelector('#cfg-categorias');
const erroConfig = document.querySelector('#erro-config');

// Cópia da rooming no momento em que uma janela abriu (aplicarEdicao)
let roomingAoAbrir = null;

// Valor de um campo numérico: número, ou null se vazio
function lerNumero(campo) {
  return campo.value.trim() === '' ? null : Number(campo.value);
}

function abrirConfig() {
  document.querySelector('#cfg-hotel').value = rooming.hotel;
  document.querySelector('#cfg-quantidade').value = rooming.quantidade ?? '';
  document.querySelector('#cfg-checkin').value = rooming.checkin;
  document.querySelector('#cfg-checkout').value = rooming.checkout;
  document.querySelector('#cfg-chd').value = rooming.idadeChd ?? '';

  listaTaxas.innerHTML = '';
  rooming.taxas.forEach((taxa) => listaTaxas.appendChild(criarLinhaTaxa(taxa)));

  blocoCategorias.innerHTML = '';
  rooming.categorias.forEach((cat) => blocoCategorias.appendChild(criarBlocoCategoria(cat)));

  erroConfig.textContent = '';
  roomingAoAbrir = copiar(rooming);
  janelaConfig.showModal();
}

// Uma linha de taxa: [nome] [valor] [% ou R$] [×]
function criarLinhaTaxa(taxa = { nome: '', valor: null, tipo: '%' }) {
  const linha = criar('li', 'taxa');

  const nome = criar('input', 'janela__campo janela__campo--normal taxa__nome');
  nome.type = 'text';
  nome.value = taxa.nome;
  nome.placeholder = 'Ex.: ISS';
  nome.maxLength = 40;
  nome.setAttribute('aria-label', 'Nome da taxa');

  const valor = criar('input', 'janela__campo janela__campo--normal taxa__valor');
  valor.type = 'number';
  valor.min = '0';
  valor.step = '0.01';
  valor.value = taxa.valor ?? '';
  valor.placeholder = '5';
  valor.setAttribute('aria-label', 'Valor da taxa');

  const tipo = criar('select', 'janela__campo janela__campo--normal taxa__tipo');
  tipo.setAttribute('aria-label', 'Tipo da taxa');
  tipo.innerHTML = '<option value="%">%</option><option value="R$">R$ por diária</option>';
  tipo.value = taxa.tipo;

  const remover = criar('button', 'botao-icone botao-icone--perigo');
  remover.type = 'button';
  remover.innerHTML = ICONE_EXCLUIR;
  remover.setAttribute('aria-label', 'Remover taxa');
  remover.addEventListener('click', () => linha.remove());   // tira a linha da tela

  linha.append(nome, valor, tipo, remover);
  return linha;
}

/*
  Um bloco de categoria: nome + tabela de tarifas
  (4 ocupações × cliente/fornecedor).
  O id fica guardado em data-id, para sabermos qual
  categoria é qual na hora de salvar (o nome pode mudar).
*/
function criarBlocoCategoria(categoria = { id: novoId(), nome: '', precos: precosVazios() }) {
  const bloco = criar('div', 'categoria');
  bloco.dataset.id = categoria.id;

  const topo = criar('div', 'categoria__topo');
  const nome = criar('input', 'janela__campo janela__campo--normal categoria__nome');
  nome.type = 'text';
  nome.value = categoria.nome;
  nome.placeholder = 'Nome da categoria (ex.: Luxo)';
  nome.maxLength = 50;
  nome.setAttribute('aria-label', 'Nome da categoria');
  topo.appendChild(nome);

  // Não deixa remover uma categoria que algum quarto usa
  const emUso = rooming.quartos.filter((q) => q.categoriaId === categoria.id).length;
  const remover = criar('button', 'botao-icone botao-icone--perigo');
  remover.type = 'button';
  remover.innerHTML = ICONE_EXCLUIR;
  remover.setAttribute('aria-label', 'Remover categoria');
  if (emUso > 0) {
    remover.disabled = true;
    remover.title = `Em uso por ${emUso} quarto(s)`;
  }
  remover.addEventListener('click', () => bloco.remove());
  topo.appendChild(remover);
  bloco.appendChild(topo);

  // Tabela de tarifas
  const tabela = criar('table', 'tarifas');
  tabela.innerHTML = `
    <thead>
      <tr><th scope="col">Ocupação</th><th scope="col">Diária cliente (R$)</th><th scope="col">Diária fornecedor (R$)</th></tr>
    </thead>`;
  const corpo = criar('tbody');

  OCUPACOES.forEach((ocupacao) => {
    const linha = criar('tr');
    const titulo = criar('th', '', ocupacao.rotulo);
    titulo.scope = 'row';      // "este título vale para a LINHA"
    linha.appendChild(titulo);

    ['cliente', 'fornecedor'].forEach((lado) => {
      const celula = criar('td');
      const campo = criar('input', 'janela__campo janela__campo--normal tarifas__campo');
      campo.type = 'number';
      campo.min = '0';
      campo.step = '0.01';
      campo.inputMode = 'decimal';
      campo.dataset.ocupacao = ocupacao.chave;
      campo.dataset.lado = lado;
      campo.value = categoria.precos[ocupacao.chave][lado] ?? '';
      campo.placeholder = '—';
      campo.setAttribute('aria-label', `${ocupacao.rotulo}: diária ${lado}`);
      celula.appendChild(campo);
      linha.appendChild(celula);
    });
    corpo.appendChild(linha);
  });

  tabela.appendChild(corpo);
  bloco.appendChild(tabela);
  return bloco;
}

document.querySelector('#cfg-add-taxa').addEventListener('click', () => {
  const linha = criarLinhaTaxa();
  listaTaxas.appendChild(linha);
  linha.querySelector('input').focus();
});

document.querySelector('#cfg-add-categoria').addEventListener('click', () => {
  const bloco = criarBlocoCategoria();
  blocoCategorias.appendChild(bloco);
  bloco.querySelector('input').focus();
});

/*
  Ao salvar: LÊ tudo o que está na janela, CONFERE, e só
  então troca os dados da rooming. Se algo estiver errado,
  mostra a mensagem e a janela continua aberta.
*/
formConfig.addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;

  // Função de erro: mostra a mensagem e impede o fechamento
  function erro(mensagem) {
    e.preventDefault();
    erroConfig.textContent = mensagem;
  }

  const hotel = document.querySelector('#cfg-hotel').value.trim();
  const quantidade = lerNumero(document.querySelector('#cfg-quantidade'));
  const checkin = document.querySelector('#cfg-checkin').value;
  const checkout = document.querySelector('#cfg-checkout').value;
  const idadeChd = lerNumero(document.querySelector('#cfg-chd'));

  if (!hotel) return erro('Digite o nome do hotel.');
  if (quantidade !== null && (quantidade < 0 || !Number.isInteger(quantidade))) {
    return erro('A quantidade de quartos deve ser um número inteiro.');
  }
  if (checkin && checkout && checkout <= checkin) {
    // Datas no formato aaaa-mm-dd podem ser comparadas como texto!
    return erro('O check-out precisa ser depois do check-in.');
  }
  if (idadeChd !== null && (idadeChd < 0 || idadeChd > 17 || !Number.isInteger(idadeChd))) {
    return erro('A idade CHD deve ser um número inteiro entre 0 e 17.');
  }

  // --- Taxas ---
  const taxas = [];
  for (const linha of listaTaxas.querySelectorAll('.taxa')) {
    const nome = linha.querySelector('.taxa__nome').value.trim();
    const valor = lerNumero(linha.querySelector('.taxa__valor'));
    const tipo = linha.querySelector('.taxa__tipo').value;
    if (!nome && valor === null) continue;          // linha vazia: ignora
    if (!nome || valor === null) return erro('Preencha o nome e o valor de cada taxa.');
    if (valor < 0) return erro('O valor de uma taxa não pode ser negativo.');
    taxas.push({ nome, valor, tipo });
  }

  // --- Categorias ---
  const categorias = [];
  const nomesUsados = new Set();
  for (const bloco of blocoCategorias.querySelectorAll('.categoria')) {
    const nome = bloco.querySelector('.categoria__nome').value.trim();
    if (!nome) return erro('Toda categoria precisa de um nome.');
    if (nomesUsados.has(normalizarTexto(nome))) return erro(`A categoria "${nome}" está repetida.`);
    nomesUsados.add(normalizarTexto(nome));

    const precos = precosVazios();
    for (const campo of bloco.querySelectorAll('.tarifas__campo')) {
      const valor = lerNumero(campo);
      if (valor !== null && valor < 0) return erro('As tarifas não podem ser negativas.');
      precos[campo.dataset.ocupacao][campo.dataset.lado] = valor;
    }
    categorias.push({ id: bloco.dataset.id, nome, precos });
  }
  if (categorias.length === 0) return erro('Cadastre pelo menos uma categoria.');

  // Tudo certo: guarda ("..." copia os campos; os novos entram por cima)
  aplicarEdicao(roomingAoAbrir,
    { ...roomingAoAbrir, hotel, quantidade, checkin, checkout, idadeChd, taxas, categorias });
});

document.querySelector('#botao-configurar').addEventListener('click', abrirConfig);


/* ------------------------------------------------------------
   8. JANELA "ADICIONAR / EDITAR QUARTO"
   ------------------------------------------------------------ */
const janelaQuarto = document.querySelector('#janela-quarto');
const formQuarto = document.querySelector('#form-quarto');
const campoCategoria = document.querySelector('#quarto-categoria');
const campoCamas = document.querySelector('#quarto-camas');
const campoCheckin = document.querySelector('#quarto-checkin');
const campoCheckout = document.querySelector('#quarto-checkout');
const areaVagas = document.querySelector('#quarto-hospedes');
const erroQuarto = document.querySelector('#erro-quarto');

let quartoEditando = null;    // null = adicionando um quarto NOVO
let rascunhoHospedes = [];    // o que já foi digitado nas vagas

// Preenche a lista "Disposição das camas" (uma vez, no início)
function montarCamas() {
  const vazia = criar('option', '', 'Não definida');
  vazia.value = '';
  campoCamas.appendChild(vazia);
  DISPOSICOES_CAMAS.forEach((texto) => {
    const opcao = criar('option', '', texto);
    opcao.value = texto;
    campoCamas.appendChild(opcao);
  });
}

// Cria os 4 botões de rádio (Single, Duplo, Triplo, Quádruplo)
function montarOcupacoes() {
  const area = document.querySelector('#quarto-ocupacoes');
  OCUPACOES.forEach((ocupacao) => {
    const rotulo = criar('label', 'ocupacao');
    const radio = criar('input');
    radio.type = 'radio';
    radio.name = 'ocupacao';
    radio.value = ocupacao.chave;

    const pessoas = criar('span', 'ocupacao__pessoas', '●'.repeat(ocupacao.vagas));
    pessoas.setAttribute('aria-hidden', 'true');

    rotulo.append(radio, pessoas, criar('span', 'ocupacao__nome', ocupacao.rotulo));
    area.appendChild(rotulo);
  });

  // Ao escolher um tipo, as vagas aparecem/somem
  area.addEventListener('change', () => {
    mostrarVagas();
    atualizarResumoQuarto();
  });
}

function ocupacaoEscolhida() {
  const marcado = formQuarto.querySelector('input[name="ocupacao"]:checked');
  return marcado ? buscarOcupacao(marcado.value) : null;
}

function abrirJanelaQuarto(quarto = null) {
  if (rooming.categorias.length === 0 || !rooming.hotel) {
    alert('Antes de adicionar quartos, preencha os dados do hotel.');
    abrirConfig();
    return;
  }

  quartoEditando = quarto;
  document.querySelector('#janela-quarto-titulo').textContent = quarto ? 'Editar quarto' : 'Adicionar quarto';

  // Categorias cadastradas viram as opções do <select>
  campoCategoria.innerHTML = '';
  rooming.categorias.forEach((cat) => {
    const opcao = criar('option', '', cat.nome);
    opcao.value = cat.id;
    campoCategoria.appendChild(opcao);
  });
  campoCategoria.value = quarto ? quarto.categoriaId : rooming.categorias[0].id;
  // quarto.camas pode não existir em quartos antigos → ''
  campoCamas.value = quarto ? quarto.camas || '' : '';

  // Marca o tipo (ou nenhum, num quarto novo)
  formQuarto.querySelectorAll('input[name="ocupacao"]').forEach((radio) => {
    radio.checked = quarto ? radio.value === quarto.tipo : false;
  });

  // Datas: as do quarto, ou as padrão
  campoCheckin.value = (quarto && quarto.checkin) || rooming.checkin;
  campoCheckout.value = (quarto && quarto.checkout) || rooming.checkout;

  // Copia os hóspedes para o rascunho ({ ...h } = cópia de cada um)
  rascunhoHospedes = quarto ? quarto.hospedes.map((h) => ({ ...h })) : [];
  document.querySelector('#quarto-obs').value = quarto ? quarto.observacao : '';

  areaVagas.innerHTML = '';
  mostrarVagas();
  atualizarResumoQuarto();
  erroQuarto.textContent = '';
  roomingAoAbrir = copiar(rooming);
  janelaQuarto.showModal();
}

// Guarda no rascunho o que está digitado nas vagas da tela
function guardarRascunho() {
  areaVagas.querySelectorAll('.vaga').forEach((vaga, i) => {
    rascunhoHospedes[i] = lerVaga(vaga);
  });
}

function lerVaga(vaga) {
  return {
    nome: vaga.querySelector('[data-campo="nome"]').value.trim().toUpperCase(),
    cpf: vaga.querySelector('[data-campo="cpf"]').value.trim(),
    nascimento: vaga.querySelector('[data-campo="nascimento"]').value,
    email: vaga.querySelector('[data-campo="email"]').value.trim(),
    telefone: vaga.querySelector('[data-campo="telefone"]').value.trim(),
  };
}

/*
  Desenha UMA vaga (fieldset) para cada pessoa do tipo
  escolhido. O que já estava digitado é mantido: trocar de
  Duplo para Triplo NÃO apaga os 2 primeiros hóspedes.
*/
function mostrarVagas() {
  guardarRascunho();
  areaVagas.innerHTML = '';

  const ocupacao = ocupacaoEscolhida();
  if (!ocupacao) {
    areaVagas.appendChild(criar('p', 'janela__dica', 'Escolha o tipo de quarto para ver as vagas.'));
    return;
  }

  for (let i = 0; i < ocupacao.vagas; i++) {
    areaVagas.appendChild(criarVaga(i, rascunhoHospedes[i] || {}));
  }

  // Avisa se há hóspedes que "sobraram" (ex.: Triplo → Duplo)
  const sobrando = rascunhoHospedes.slice(ocupacao.vagas).filter((h) => h && h.nome);
  if (sobrando.length > 0) {
    areaVagas.appendChild(criar('p', 'janela__dica texto-alerta',
      `${sobrando.length} hóspede(s) não cabem neste tipo e serão removidos ao salvar.`));
  }
}

function criarVaga(indice, hospede) {
  const vaga = criar('fieldset', 'vaga');
  const legenda = criar('legend', 'vaga__titulo', `Hóspede ${indice + 1}`);
  legenda.appendChild(criar('span', 'etiqueta vaga__chd', 'CHD isento'));
  vaga.appendChild(legenda);

  // [chave, rótulo, tipo do input, atributos extras]
  const campos = [
    ['nome', 'Nome completo', 'text', { maxLength: 80, className: 'vaga__nome' }],
    ['cpf', 'CPF', 'text', { inputMode: 'numeric', maxLength: 14, placeholder: '000.000.000-00' }],
    ['nascimento', 'Nascimento', 'date', {}],
    ['email', 'E-mail', 'email', { maxLength: 80 }],
    ['telefone', 'Telefone', 'tel', { maxLength: 20, placeholder: '(00) 00000-0000' }],
  ];

  const grade = criar('div', 'vaga__grade');
  campos.forEach(([chave, rotulo, tipo, extras]) => {
    const id = `vaga-${indice}-${chave}`;
    const caixa = criar('div', chave === 'nome' ? 'vaga__campo-nome' : '');
    const label = criar('label', 'janela__rotulo janela__rotulo--pequeno', rotulo);
    label.htmlFor = id;

    const campo = criar('input', `janela__campo janela__campo--normal ${extras.className || ''}`);
    campo.type = tipo;
    campo.id = id;
    campo.dataset.campo = chave;
    campo.value = hospede[chave] || '';
    if (extras.maxLength) campo.maxLength = extras.maxLength;
    if (extras.inputMode) campo.inputMode = extras.inputMode;
    if (extras.placeholder) campo.placeholder = extras.placeholder;

    caixa.append(label, campo);
    grade.appendChild(caixa);
  });

  // Máscara do CPF enquanto digita
  const cpf = grade.querySelector('[data-campo="cpf"]');
  cpf.addEventListener('input', () => { cpf.value = formatarCpf(cpf.value); });

  vaga.appendChild(grade);
  return vaga;
}

// Monta um quarto com o que está na janela (sem salvar)
function lerQuartoDoFormulario() {
  guardarRascunho();
  const ocupacao = ocupacaoEscolhida();
  const vagas = ocupacao ? ocupacao.vagas : 0;
  // Data igual à padrão é guardada VAZIA: assim, se a data
  // padrão mudar depois, este quarto acompanha.
  return {
    tipo: ocupacao ? ocupacao.chave : null,
    categoriaId: campoCategoria.value,
    camas: campoCamas.value,
    checkin: campoCheckin.value === rooming.checkin ? '' : campoCheckin.value,
    checkout: campoCheckout.value === rooming.checkout ? '' : campoCheckout.value,
    observacao: document.querySelector('#quarto-obs').value.trim(),
    hospedes: Array.from({ length: vagas }, (_, i) => rascunhoHospedes[i] || {
      nome: '', cpf: '', nascimento: '', email: '', telefone: '',
    }),
  };
}

/*
  Atualiza, enquanto o agente digita: número de diárias,
  tarifa da combinação escolhida e etiqueta "CHD isento".
*/
function atualizarResumoQuarto() {
  const resumo = document.querySelector('#quarto-tarifa');
  const textoDiarias = document.querySelector('#quarto-diarias');
  const quarto = lerQuartoDoFormulario();

  // Etiqueta CHD em cada vaga
  areaVagas.querySelectorAll('.vaga').forEach((vaga, i) => {
    const hospede = quarto.hospedes[i];
    const isento = hospede.nome !== '' && ehChdIsento(hospede, campoCheckin.value);
    vaga.querySelector('.vaga__chd').hidden = !isento;
  });

  const diarias = contarDiarias(campoCheckin.value, campoCheckout.value);
  textoDiarias.textContent = campoCheckin.value && campoCheckout.value
    ? `${diarias} ${diarias === 1 ? 'diária' : 'diárias'}`
    : 'Preencha check-in e check-out para calcular as diárias.';

  resumo.innerHTML = '';
  if (!quarto.tipo) return;

  const calculo = calcularQuarto(quarto);
  resumo.appendChild(criar('span', 'quarto-tarifa__titulo',
    `Diária ${calculo.categoria.nome} ${calculo.ocupacaoCobrada.rotulo}`));

  if (!calculo.cliente && !calculo.fornecedor) {
    resumo.appendChild(criar('span', 'texto-alerta', 'Tarifa não cadastrada nos dados do hotel.'));
    return;
  }
  resumo.appendChild(criar('span', '',
    `Cliente: ${calculo.cliente ? formatarMoeda(calculo.cliente.tarifa) : '—'} · ` +
    `Fornecedor: ${calculo.fornecedor ? formatarMoeda(calculo.fornecedor.tarifa) : '—'}`));
  if (calculo.isentos > 0) {
    resumo.appendChild(criar('span', 'etiqueta', `Cobrado como ${calculo.ocupacaoCobrada.rotulo}`));
  }
}

// Qualquer digitação na janela atualiza o resumo
formQuarto.addEventListener('input', atualizarResumoQuarto);
formQuarto.addEventListener('change', atualizarResumoQuarto);

formQuarto.addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;

  function erro(mensagem) {
    e.preventDefault();
    erroQuarto.textContent = mensagem;
  }

  const dados = lerQuartoDoFormulario();
  if (!dados.tipo) return erro('Escolha o tipo de quarto.');
  if (!campoCheckin.value || !campoCheckout.value) return erro('Preencha check-in e check-out.');
  if (campoCheckout.value <= campoCheckin.value) return erro('O check-out precisa ser depois do check-in.');

  // CPF preenchido precisa ter 11 números
  const cpfInvalido = dados.hospedes.find((h) => h.cpf && h.cpf.replace(/\D/g, '').length !== 11);
  if (cpfInvalido) return erro(`CPF incompleto${cpfInvalido.nome ? ` de ${cpfInvalido.nome}` : ''}.`);

  const semNome = dados.hospedes.find((h) => !h.nome && (h.cpf || h.nascimento || h.email || h.telefone));
  if (semNome) return erro('Há uma vaga com dados preenchidos mas sem nome.');

  const editada = copiar(roomingAoAbrir);
  if (quartoEditando) {
    // altera o quarto existente (achado pelo id)
    Object.assign(editada.quartos.find((q) => q.id === quartoEditando.id), dados);
  } else {
    editada.quartos.push({ id: novoId(), ...dados });   // novo quarto no fim
  }
  aplicarEdicao(roomingAoAbrir, editada);
});

document.querySelector('#botao-adicionar-quarto').addEventListener('click', () => abrirJanelaQuarto());


/* ------------------------------------------------------------
   9. PRÉVIA
   Uma tabela com todos os quartos e os totais no fim.
   ------------------------------------------------------------ */
const janelaPrevia = document.querySelector('#janela-previa');
const conteudoPrevia = document.querySelector('#previa-conteudo');

function ladoDaPrevia() {
  return janelaPrevia.querySelector('input[name="previa-valores"]:checked').value;
}

function mostrarPrevia() {
  const lado = ladoDaPrevia();
  const resumo = contarResumo();
  conteudoPrevia.innerHTML = '';

  if (rooming.quartos.length === 0) {
    conteudoPrevia.appendChild(criar('p', 'aviso-vazio', 'Nenhum quarto cadastrado ainda.'));
    return;
  }

  // --- Resumo em "pílulas" ---
  const pilulas = criar('ul', 'previa-resumo');
  [
    [`${resumo.quartos}`, resumo.quartos === 1 ? 'quarto' : 'quartos'],
    ...OCUPACOES.map((o) => [`${resumo.porTipo[o.chave]}`, o.rotulo]),
    [`${resumo.hospedes}`, 'hóspedes'],
    [`${resumo.isentos}`, 'CHD isentos'],
  ].forEach(([numero, texto]) => {
    const pilula = criar('li', 'previa-resumo__item');
    pilula.append(criar('strong', '', numero), ` ${texto}`);
    pilulas.appendChild(pilula);
  });
  conteudoPrevia.appendChild(pilulas);

  // --- Tabela ---
  const rolagem = criar('div', 'tabela-rolagem');
  const tabela = criar('table', 'tabela-previa');
  tabela.innerHTML = `
    <thead><tr>
      <th scope="col">Quarto</th><th scope="col">Categoria</th><th scope="col">Tipo</th>
      <th scope="col">Camas</th><th scope="col">Hóspedes</th><th scope="col">Check-in</th><th scope="col">Check-out</th>
      <th scope="col" class="numero">Diárias</th><th scope="col" class="numero">Diária</th>
      <th scope="col" class="numero">Total s/ taxas</th><th scope="col" class="numero">Total c/ taxas</th>
    </tr></thead>`;
  const corpo = criar('tbody');

  rooming.quartos.forEach((quarto, indice) => {
    const calculo = calcularQuarto(quarto);
    const valores = calculo[lado];
    const linha = criar('tr');

    const nomes = criar('td', 'tabela-previa__nomes');
    quarto.hospedes.forEach((h) => {
      const nome = criar('span', '', h.nome || 'Vaga livre');
      if (!h.nome) nome.className = 'quarto__vaga-livre';
      if (h.nome && ehChdIsento(h, calculo.checkin)) nome.appendChild(criar('span', 'etiqueta', 'CHD'));
      nomes.appendChild(nome);
    });

    let tipo = calculo.ocupacao.rotulo;
    if (calculo.isentos) tipo += ` (cobra ${calculo.ocupacaoCobrada.rotulo})`;

    linha.append(
      criar('td', '', numeroDoQuarto(indice)),
      criar('td', '', calculo.categoria ? calculo.categoria.nome : '—'),
      criar('td', '', tipo),
      criar('td', 'tabela-previa__camas', quarto.camas || '—'),
      nomes,
      criar('td', '', formatarData(calculo.checkin)),
      criar('td', '', formatarData(calculo.checkout)),
      criar('td', 'numero', calculo.diarias),
      criar('td', 'numero', valores ? formatarMoeda(valores.tarifa) : '—'),
      criar('td', 'numero', valores ? formatarMoeda(valores.semTaxas) : '—'),
      criar('td', 'numero', valores ? formatarMoeda(valores.comTaxas) : 'Sem tarifa'),
    );
    if (!valores) linha.classList.add('linha-alerta');
    corpo.appendChild(linha);
  });

  tabela.appendChild(corpo);
  rolagem.appendChild(tabela);
  conteudoPrevia.appendChild(rolagem);

  // --- Totais ---
  const totais = calcularTotais(lado);
  const caixa = criar('dl', 'previa-totais');
  function linhaTotal(rotulo, valor, classe = '') {
    const grupo = criar('div', `previa-totais__linha ${classe}`);
    grupo.append(criar('dt', '', rotulo), criar('dd', '', formatarMoeda(valor)));
    caixa.appendChild(grupo);
  }
  linhaTotal('Total sem taxas', totais.semTaxas);
  totais.taxas.forEach((t) => linhaTotal(t.rotulo, t.valor, 'previa-totais__linha--taxa'));
  linhaTotal('Total com taxas', totais.comTaxas, 'previa-totais__linha--destaque');
  conteudoPrevia.appendChild(caixa);

  if (totais.semTarifa > 0) {
    conteudoPrevia.appendChild(criar('p', 'texto-alerta previa-aviso',
      `${totais.semTarifa} quarto(s) sem tarifa de ${lado} não entraram nos totais.`));
  }
}

document.querySelector('#botao-previa').addEventListener('click', () => {
  mostrarPrevia();
  janelaPrevia.showModal();
});

// Trocar Cliente ↔ Fornecedor redesenha a prévia
janelaPrevia.querySelector('.alternador').addEventListener('change', mostrarPrevia);

// "Exportar" dentro da prévia: já abre com o mesmo lado escolhido
document.querySelector('#previa-exportar').addEventListener('click', () => {
  const lado = ladoDaPrevia();
  janelaPrevia.close();
  abrirExportar(lado);
});


/* ------------------------------------------------------------
   10. EXPORTAR
   A janela só pergunta QUAL versão. Quem desenha o PDF é a
   função gerarPdfRooming(), do arquivo rooming-pdf.js.
   ------------------------------------------------------------ */
const janelaExportar = document.querySelector('#janela-exportar');
const formExportar = document.querySelector('#form-exportar');
const erroExportar = document.querySelector('#erro-exportar');

function abrirExportar(modo = 'cliente') {
  formExportar.querySelector(`input[name="modo-pdf"][value="${modo}"]`).checked = true;
  erroExportar.textContent = '';
  janelaExportar.showModal();
}

formExportar.addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'cancelar') return;

  if (rooming.quartos.length === 0) {
    e.preventDefault();
    erroExportar.textContent = 'Adicione pelo menos um quarto antes de exportar.';
    return;
  }

  const modo = formExportar.querySelector('input[name="modo-pdf"]:checked').value;
  /*
    try/catch: "tente fazer; se der erro, em vez de travar,
    faça o que está no catch". Útil com bibliotecas externas.
  */
  try {
    gerarPdfRooming(modo);
  } catch (falha) {
    e.preventDefault();
    console.error(falha);
    erroExportar.textContent = 'Não foi possível gerar o PDF. Veja o Console (F12) para detalhes.';
  }
});

document.querySelector('#botao-exportar').addEventListener('click', () => abrirExportar());


/* ------------------------------------------------------------
   11. INÍCIO
   ------------------------------------------------------------ */
async function iniciar() {
  await exigirLogin();

  // Busca o evento e confere se esta rooming é mesmo dele
  evento = await carregarEvento(idEvento);
  if (evento) {
    const servicos = await carregarServicosDoEvento(idEvento);
    servico = servicos.find((s) => s.id === idRooming && s.tipo === 'rooming') || null;
  }

  if (!servico) {
    document.querySelector('#rooming-nao-encontrada').hidden = false;
    document.querySelector('.rooming-topo').hidden = true;
    document.querySelector('#secao-quartos').hidden = true;
    document.querySelector('#trilha-rooming').textContent = 'Não encontrada';
    return;
  }

  // Rooming ainda nunca salva → começa "zerada"
  const salva = await carregarRooming(servico.id);
  rooming = salva ? salva.dados : criarRoomingNova();
  roomingLida = copiar(rooming);
  versaoLida = salva ? salva.versao : null;

  montarOcupacoes();
  montarCamas();
  mostrarTudo();
  // Rooming recém-criada (sem hotel): já abre "Dados do hotel"
  if (!rooming.hotel) abrirConfig();
}

iniciar();
