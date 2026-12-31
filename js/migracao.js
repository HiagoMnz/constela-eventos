/* ============================================================
   CONSTELA EVENTOS — Levar os dados do navegador para o banco
   ------------------------------------------------------------
   Antes do login, o site guardava tudo no localStorage: só
   naquele navegador. Esses dados NÃO vão sozinhos para o banco.
   Este arquivo procura por eles e, se achar, mostra um quadro
   com a lista e o botão "Enviar para o banco".

   Cuidados:
     - nada é enviado sem a pessoa clicar
     - nada é apagado do navegador (fica como cópia de segurança)
     - se o evento já existe no banco (mesmo número), os dados do
       banco ficam como estão: só entram as pastas e roomings
     - o que já foi enviado fica anotado; se a internet cair no
       meio, clicar de novo continua de onde parou, sem duplicar

   As "gavetas" antigas:
     constela:eventos               → lista de eventos
     constela:servicos:<id evento>  → cartões do evento
     constela:rooming:<id serviço>  → dados de uma rooming
   ============================================================ */

const CHAVE_ENVIADOS = 'constela:enviados';          // { 'id antigo': 'id no banco' }
const CHAVE_DISPENSADO = 'constela:envio-dispensado';

// Os exemplos que o site antigo criava sozinho: [numero, cliente, nome, status, data]
const EXEMPLOS_ANTIGOS = [
  ['0120', 'ASSOCIAÇÃO AURORA', 'JOGOS DA ASSOCIAÇÃO 2026', 'Fechamento', '2026-10-30'],
  ['0185', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS CENTRO-OESTE', 'Orçamento', '2027-04-07'],
  ['0186', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS SUL', 'Orçamento', '2027-04-21'],
  ['0187', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS NORTE', 'Orçamento', null],
  ['0188', 'GRUPO HORIZONTE', 'CONVENÇÃO DE VENDAS 2027', 'Orçamento', null],
  ['0190', 'GRUPO HORIZONTE', 'PRÊMIO TALENTOS 2027', 'Pré-evento', '2027-02-24'],
  ['0191', 'INSTITUTO ÓRION', 'ENCONTRO DOS APOSENTADOS', 'Orçamento', '2027-01-28'],
  ['0193', 'INSTITUTO ÓRION', 'HOSPEDAGEM BRASÍLIA 2027', 'Orçamento', '2027-01-04'],
].map(([numero, cliente, nome, status, data]) => ({ id: `exemplo-${numero}`, numero, cliente, nome, status, data }));

// Lê uma gaveta. Vazia ou com texto estragado → devolve o padrão
function lerGaveta(chave, padrao) {
  try {
    return JSON.parse(localStorage.getItem(chave)) || padrao;
  } catch {
    return padrao;
  }
}


/* ------------------------------------------------------------
   1. O QUE HÁ PARA ENVIAR?
   Devolve [ { evento, servicos } ], sem os exemplos intocados e
   sem o que já foi enviado.
   ------------------------------------------------------------ */
function procurarDadosAntigos() {
  const enviados = lerGaveta(CHAVE_ENVIADOS, {});
  return lerGaveta('constela:eventos', EXEMPLOS_ANTIGOS)
    .map((evento) => ({ evento, servicos: lerGaveta(`constela:servicos:${evento.id}`, []) }))
    .filter(({ evento, servicos }) => {
      const exemplo = EXEMPLOS_ANTIGOS.find((e) => e.id === evento.id);
      const intocado = exemplo && servicos.length === 0
        && Object.keys(exemplo).every((campo) => exemplo[campo] === evento[campo]);
      const completo = enviados[evento.id] && servicos.every((s) => enviados[s.id]);
      return !intocado && !completo;
    });
}


/* ------------------------------------------------------------
   2. ENVIAR UM EVENTO (com pastas e roomings)
   Devolve true se o evento já existia no banco.
   ------------------------------------------------------------ */
async function enviarEventoAntigo({ evento, servicos }) {
  const enviados = lerGaveta(CHAVE_ENVIADOS, {});
  function anotar(idAntigo, idNovo) {
    enviados[idAntigo] = idNovo;
    localStorage.setItem(CHAVE_ENVIADOS, JSON.stringify(enviados));
  }

  // Procura pelo número (é único no banco). Não achou → cria
  const { data: existente, error } = await banco.from('eventos')
    .select('id').eq('numero', evento.numero).maybeSingle();
  if (error) throw tratarErro(error, 'Não foi possível consultar os eventos.');
  const jaExistia = Boolean(existente) && !enviados[evento.id];

  const { numero, cliente, nome, status, data } = evento;
  const noBanco = existente || await inserirEvento({ numero, cliente, nome, status, data: data || null });
  anotar(evento.id, noBanco.id);

  const jaNoBanco = await carregarServicosDoEvento(noBanco.id);
  for (const servico of servicos) {
    if (enviados[servico.id]) continue;

    // Rooming sempre entra (um evento pode ter várias). Os outros
    // tipos só entram se ainda não houver um igual no banco.
    const igual = servico.tipo !== 'rooming'
      && jaNoBanco.find((s) => s.tipo === servico.tipo && s.nome === servico.nome);
    if (igual) {
      anotar(servico.id, igual.id);
      continue;
    }

    const novo = await inserirServico(noBanco.id, servico.tipo, servico.nome);
    const rooming = servico.tipo === 'rooming' && lerGaveta(`constela:rooming:${servico.id}`, null);
    if (rooming) {
      try {
        await salvarRooming(novo.id, rooming, null);
      } catch (falha) {
        // Não deixa um cartão vazio para trás: a próxima tentativa refaz
        await banco.from('servicos').delete().eq('id', novo.id);
        throw falha;
      }
    }
    anotar(servico.id, novo.id);
  }
  return jaExistia;
}


/* ------------------------------------------------------------
   3. O QUADRO NA TELA
   ------------------------------------------------------------ */
function resumoDoEventoAntigo({ evento, servicos }) {
  const roomings = servicos.filter((s) => s.tipo === 'rooming').length;
  const outros = servicos.length - roomings;
  const partes = [];
  if (roomings) partes.push(`${roomings} rooming list${roomings > 1 ? 's' : ''}`);
  if (outros) partes.push(`${outros} ${outros > 1 ? 'pastas ou serviços' : 'pasta ou serviço'}`);
  const detalhe = partes.length ? ` (${partes.join(', ')})` : '';
  return `${formatarCodigo(evento)} · ${evento.cliente} - ${evento.nome}${detalhe}`;
}

function mostrarQuadroDeEnvio() {
  const antigos = procurarDadosAntigos();
  if (antigos.length === 0 || localStorage.getItem(CHAVE_DISPENSADO)) return;

  const quadro = document.createElement('section');
  quadro.className = 'envio';
  quadro.setAttribute('aria-labelledby', 'envio-titulo');
  // Só textos NOSSOS no innerHTML; os nomes digitados entram com textContent
  quadro.innerHTML = `
    <h2 class="envio__titulo" id="envio-titulo">Há dados salvos só neste navegador</h2>
    <p>Eles são de antes do login e a equipe ainda não os vê. Desmarque o que for teste e envie o resto.</p>
    <ul class="envio__lista"></ul>
    <p class="envio__resultado" role="status"></p>
    <div class="envio__acoes">
      <button type="button" class="botao" id="envio-enviar">Enviar para o banco</button>
      <button type="button" class="botao-texto" id="envio-dispensar">Não mostrar mais</button>
    </div>`;

  const lista = quadro.querySelector('.envio__lista');
  antigos.forEach((antigo) => {
    const item = document.createElement('li');
    const rotulo = document.createElement('label');
    const caixa = document.createElement('input');
    caixa.type = 'checkbox';
    caixa.checked = true;
    antigo.caixa = caixa;
    rotulo.append(caixa, ` ${resumoDoEventoAntigo(antigo)}`);
    item.appendChild(rotulo);
    lista.appendChild(item);
  });

  const resultado = quadro.querySelector('.envio__resultado');
  const botaoEnviar = quadro.querySelector('#envio-enviar');
  const botaoDispensar = quadro.querySelector('#envio-dispensar');

  botaoEnviar.addEventListener('click', async () => {
    const escolhidos = antigos.filter((a) => a.caixa.checked);
    if (escolhidos.length === 0) {
      resultado.textContent = 'Marque pelo menos um evento.';
      return;
    }

    botaoEnviar.disabled = true;
    botaoDispensar.disabled = true;
    const repetidos = [];
    try {
      for (const antigo of escolhidos) {
        resultado.textContent = `Enviando ${formatarCodigo(antigo.evento)}...`;
        if (await enviarEventoAntigo(antigo)) repetidos.push(formatarCodigo(antigo.evento));
        antigo.caixa.checked = false;
        antigo.caixa.disabled = true;
      }
    } catch (falha) {
      resultado.textContent = `${falha.message} O que já foi enviado está salvo: clique em Enviar para continuar.`;
      botaoEnviar.disabled = false;
      botaoDispensar.disabled = false;
      return;
    }

    resultado.textContent = `Pronto: ${escolhidos.length} ${escolhidos.length === 1 ? 'evento enviado' : 'eventos enviados'}.`
      + (repetidos.length ? ` ${repetidos.join(', ')} já existia no banco: mantivemos os dados de lá e juntamos as pastas e roomings.` : '');
    // O botão agora recarrega a página, já com os dados do banco
    const botaoVer = document.createElement('button');
    botaoVer.type = 'button';
    botaoVer.className = 'botao';
    botaoVer.textContent = 'Atualizar a página';
    botaoVer.addEventListener('click', () => window.location.reload());
    quadro.querySelector('.envio__acoes').replaceChildren(botaoVer);
  });

  botaoDispensar.addEventListener('click', () => {
    if (!confirm('Não mostrar mais este aviso neste navegador?\n\nOs dados antigos continuam guardados aqui, mas não vão para o banco.')) return;
    localStorage.setItem(CHAVE_DISPENSADO, 'sim');
    quadro.remove();
  });

  document.querySelector('.principal').prepend(quadro);
}

/*
  Os dados antigos são de antes das várias agências, então só o
  dono do sistema os envia: na conta de outra agência, eles iriam
  parar no lugar errado. Por isso esperamos saber quem entrou.
*/
function oferecerEnvio() {
  if (SIMULANDO || (USUARIO.agencia_id && !USUARIO.dono)) return;
  mostrarQuadroDeEnvio();
}
if (USUARIO) oferecerEnvio();
else document.addEventListener('sessao-pronta', oferecerEnvio);
