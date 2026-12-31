/* ============================================================
   CONSTELA EVENTOS — Calendário (só da Página Inicial)
   ------------------------------------------------------------
   1. Guarda QUAL mês está sendo mostrado
   2. Agrupa os eventos por data
   3. Desenha o mês (dias, hoje, bolinhas de evento, balões
      com links que levam direto para a pasta do evento)
   4. Setas para voltar e avançar o mês

   Depende do dados.js (lista EVENTOS e funções de apoio),
   que é carregado ANTES deste arquivo no painel.html.
   ============================================================ */


/* ------------------------------------------------------------
   1. MÊS EXIBIDO
   Antes o calendário mostrava SEMPRE o mês atual. Agora ele
   precisa "lembrar" qual mês está na tela, porque as setas
   mudam isso. Guardamos o ano e o mês em variáveis "let"
   (que podem mudar de valor).
   ------------------------------------------------------------ */
const hoje = new Date();
let anoExibido = hoje.getFullYear();
let mesExibido = hoje.getMonth();   // ATENÇÃO: janeiro = 0, dezembro = 11

const corpoTabela = document.querySelector('#calendario-dias');
const tituloCalendario = document.querySelector('#titulo-calendario');


/* ------------------------------------------------------------
   2. EVENTOS AGRUPADOS POR DATA
   Transformamos a LISTA de eventos num OBJETO onde cada
   chave é uma data e o valor é a lista de eventos daquele dia:
     {
       '2027-02-24': [ {evento 0190}, ... ],
       '2027-01-04': [ {evento 0193} ],
     }
   Assim, para saber se um dia tem evento, basta perguntar
   eventosPorData['2027-02-24'] — muito mais rápido do que
   percorrer a lista inteira para cada dia do mês.
   ------------------------------------------------------------ */
function agruparEventosPorData() {
  const grupos = {};

  EVENTOS.forEach((evento) => {
    if (!evento.data) return;            // sem data: não entra no calendário

    // Se ainda não existe a "gaveta" desse dia, cria uma lista vazia
    if (!grupos[evento.data]) {
      grupos[evento.data] = [];
    }
    grupos[evento.data].push(evento);
  });

  return grupos;
}

// Preenchido no início (depois que os eventos chegam do banco)
let eventosPorData = {};

/*
  Monta a data no formato 'ANO-MÊS-DIA' (o mesmo dos eventos).
  padStart(2, '0') garante 2 dígitos: 3 → '03'.
  Somamos 1 ao mês porque no JavaScript janeiro é 0.
*/
function chaveDaData(ano, mes, dia) {
  const mm = String(mes + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  return `${ano}-${mm}-${dd}`;
}


/* ------------------------------------------------------------
   3. DESENHAR O MÊS
   ------------------------------------------------------------ */
function montarCalendario() {
  // Limpa as semanas do mês anterior antes de desenhar o novo
  corpoTabela.innerHTML = '';

  // Título: "dezembro 2026" (o CSS deixa a 1ª letra maiúscula)
  const primeiroDia = new Date(anoExibido, mesExibido, 1);
  const nomeMes = primeiroDia.toLocaleDateString('pt-BR', { month: 'long' });
  tituloCalendario.textContent = `${nomeMes} ${anoExibido}`;

  // Em qual dia da semana cai o dia 1? (0 = domingo ... 6 = sábado)
  const primeiroDiaSemana = primeiroDia.getDay();

  // Truque: o "dia 0" do mês SEGUINTE é o último dia deste mês
  const totalDias = new Date(anoExibido, mesExibido + 1, 0).getDate();

  // O mês exibido é o mês de hoje? (para marcar o dia de hoje)
  const ehMesAtual = anoExibido === hoje.getFullYear() && mesExibido === hoje.getMonth();

  let linha = document.createElement('tr');

  // Células vazias antes do dia 1 (para alinhar com o dia da semana)
  for (let i = 0; i < primeiroDiaSemana; i++) {
    linha.appendChild(document.createElement('td'));
  }

  // Cria uma célula para cada dia do mês
  for (let dia = 1; dia <= totalDias; dia++) {
    const celula = criarCelulaDoDia(dia, ehMesAtual && dia === hoje.getDate());
    linha.appendChild(celula);

    // A cada 7 células (sábado), fecha a linha e começa outra
    if (linha.children.length === 7) {
      corpoTabela.appendChild(linha);
      linha = document.createElement('tr');
    }
  }

  // Completa a última semana com células vazias, se precisar
  if (linha.children.length > 0) {
    while (linha.children.length < 7) {
      linha.appendChild(document.createElement('td'));
    }
    corpoTabela.appendChild(linha);
  }
}

/*
  Cria a célula (<td>) de UM dia.
  Se o dia tiver evento(s), ganha:
    - a classe "tem-evento" (o CSS desenha a bolinha)
    - um BALÃO com os eventos daquele dia. Cada evento é um
      LINK para a página (pasta) do evento.
*/
function criarCelulaDoDia(dia, ehHoje) {
  const celula = document.createElement('td');

  const numero = document.createElement('span');
  numero.className = 'calendario__dia';
  numero.textContent = dia;
  celula.appendChild(numero);

  if (ehHoje) {
    celula.classList.add('hoje');
    celula.setAttribute('aria-current', 'date');
  }

  const eventosDoDia = eventosPorData[chaveDaData(anoExibido, mesExibido, dia)];

  if (eventosDoDia) {
    celula.classList.add('tem-evento');

    /*
      ACESSIBILIDADE DO BALÃO
      - tabindex="0": o número do dia passa a receber foco pela
        tecla Tab (normalmente um <span> não recebe). Assim,
        quem navega pelo teclado também consegue abrir o balão
        e, apertando Tab de novo, chegar aos links dos eventos.
      - aria-label: o leitor de tela anuncia, por exemplo,
        "4 de janeiro: 2 eventos".
    */
    numero.tabIndex = 0;
    const qtd = eventosDoDia.length;
    const nomeMes = new Date(anoExibido, mesExibido, 1).toLocaleDateString('pt-BR', { month: 'long' });
    numero.setAttribute('aria-label', `${dia} de ${nomeMes}: ${qtd} ${qtd === 1 ? 'evento' : 'eventos'}`);

    const balao = document.createElement('div');
    balao.className = 'calendario__balao';

    eventosDoDia.forEach((evento) => {
      /*
        Cada evento é um <a> (link), porque LEVA para outra
        página: a página do evento, com as pastas e serviços.
        É o mesmo endereço usado na lista de "Pastas dos eventos".
      */
      const item = document.createElement('a');
      item.className = 'calendario__balao-item';
      item.href = `evento.html?id=${encodeURIComponent(evento.id)}`;

      // Linha 1: "0190E · GRUPO HORIZONTE"
      const topo = document.createElement('strong');
      topo.textContent = `${formatarCodigo(evento)} · ${evento.cliente}`;

      // Linha 2: nome do evento por extenso
      const nome = document.createElement('span');
      nome.textContent = evento.nome;

      // Linha 3: o "convite" para clicar
      const acao = document.createElement('span');
      acao.className = 'calendario__balao-acao';
      acao.textContent = 'Abrir pasta ›';

      // textContent (e não innerHTML): os nomes são digitados
      // pelos agentes, então tratamos sempre como texto puro.
      item.append(topo, nome, acao);
      balao.appendChild(item);
    });

    celula.appendChild(balao);
  }

  return celula;
}


/* ------------------------------------------------------------
   4. SETAS: MÊS ANTERIOR / PRÓXIMO MÊS
   Truque do Date: new Date(2026, 12, 1) vira 1º de janeiro de
   2027 sozinho (e o mês -1 vira dezembro do ano anterior).
   Então é só somar ou subtrair 1 do mês e deixar o Date
   resolver a virada de ano para nós!
   ------------------------------------------------------------ */
function mudarMes(quantidade) {
  const novaData = new Date(anoExibido, mesExibido + quantidade, 1);
  anoExibido = novaData.getFullYear();
  mesExibido = novaData.getMonth();
  montarCalendario();
}

document.querySelector('#mes-anterior').addEventListener('click', () => mudarMes(-1));
document.querySelector('#mes-seguinte').addEventListener('click', () => mudarMes(1));


/* ------------------------------------------------------------
   5. INÍCIO
   Primeiro confere o login, depois busca os eventos no banco
   e só então desenha o mês atual.
   ------------------------------------------------------------ */
async function iniciar() {
  await exigirLogin();
  montarCalendario();                 // mostra o mês já (vazio)
  await carregarEventos();
  eventosPorData = agruparEventosPorData();
  montarCalendario();                 // redesenha com as bolinhas
}

iniciar();
