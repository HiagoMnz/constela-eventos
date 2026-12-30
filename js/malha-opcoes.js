/* ============================================================
   CONSTELA EVENTOS — Tipos e grupos da Malha Aérea
   ------------------------------------------------------------
   Cada evento tem os próprios tipos (Palestrante, Convidado...)
   e grupos (empresa, delegação...). A lista do evento junta:
     - as opções criadas aqui, na janela "Tipos e grupos"
     - o que os passageiros já usam (digitado ou da planilha)
   Por isso nada se perde: o que está em uso sempre aparece.

   Usa funções e variáveis do malha.js, carregado antes dele.
   ============================================================ */
const janelaOpcoes = document.querySelector('#janela-opcoes');
const erroOpcoes = document.querySelector('#erro-opcoes');

const TEXTOS_DAS_OPCOES = {
  tipo: { vazio: 'Nenhum tipo neste evento.', excluir: 'Excluir o tipo' },
  grupo: { vazio: 'Nenhum grupo neste evento.', excluir: 'Excluir o grupo' },
};

function mostrarOpcoes() {
  ['tipo', 'grupo'].forEach((campo) => {
    const lista = document.querySelector(`#opcoes-${campo}`);
    const opcoes = listarOpcoes(campo);
    lista.replaceChildren(...opcoes.map((opcao) => criarLinhaDaOpcao(campo, opcao)));
    if (opcoes.length === 0) {
      lista.appendChild(criar('li', 'janela__dica', TEXTOS_DAS_OPCOES[campo].vazio));
    }
  });
}

// Uma opção: o nome (dá para corrigir ali mesmo), quantos usam e a lixeira
function criarLinhaDaOpcao(campo, opcao) {
  const linha = criar('li', 'opcoes__linha');
  const nome = criar('input', `janela__campo ${campo === 'tipo' ? 'janela__campo--normal' : ''}`.trim());
  nome.value = opcao.nome;
  nome.maxLength = 30;
  nome.autocomplete = 'off';
  nome.setAttribute('aria-label', `Renomear ${opcao.nome}`);
  // "change" = terminou de editar (Enter ou clicou fora)
  nome.addEventListener('change', () => renomear(campo, opcao, nome));

  const lixeira = criarBotaoIcone(ICONE_EXCLUIR, `${TEXTOS_DAS_OPCOES[campo].excluir} ${opcao.nome}`,
    'botao-icone--perigo', () => gravarOpcoes(() => excluirOpcaoDoEvento(opcao.id)));
  if (opcao.pessoas > 0) {
    lixeira.disabled = true;
    lixeira.title = 'Em uso: troque o nome ou mude os passageiros antes de excluir.';
  }
  linha.append(nome, criar('span', 'opcoes__uso', plural(opcao.pessoas, 'pessoa', 'pessoas')), lixeira);
  return linha;
}

/*
  Roda uma gravação e recarrega tudo, para a janela mostrar o
  que ficou no banco. Enquanto grava, a janela fica travada.
*/
async function gravarOpcoes(gravacao) {
  const travar = janelaOpcoes.querySelector('#opcoes-campos');
  erroOpcoes.textContent = '';
  travar.disabled = true;
  avisar('salvando');
  let certo = false;
  try {
    await gravacao();
    avisar('salvo');
    certo = true;
  } catch (falha) {
    erroOpcoes.textContent = falha.message;
  }
  try {
    opcoesDoEvento = await carregarOpcoesDoEvento(idEvento);
    await recarregar();
  } catch {
    // o aviso de erro já apareceu (tratarErro, no sessao.js)
  }
  travar.disabled = false;
  mostrarOpcoes();
  montarSugestoes();           // a janela de adicionar pode estar aberta atrás
  return certo;
}

async function adicionarOpcao(campo) {
  const entrada = document.querySelector(`#nova-opcao-${campo}`);
  const nome = arrumarOpcao(campo, entrada.value);
  if (!nome) return;
  const existente = listarOpcoes(campo).find((o) => normalizarTexto(o.nome) === normalizarTexto(nome));
  if (existente && existente.id) {
    erroOpcoes.textContent = `"${existente.nome}" já está na lista.`;
    return;
  }
  // Em uso, mas não criada: criamos com o nome que os passageiros já têm
  if (await gravarOpcoes(() => criarOpcaoDoEvento(idEvento, campo, existente ? existente.nome : nome))) {
    entrada.value = '';
  }
  entrada.focus();
}

/*
  Renomear vale para a opção E para os passageiros que a usam.
  Dar o nome de outra opção junta as duas numa só.
*/
async function renomear(campo, opcao, entrada) {
  const nome = arrumarOpcao(campo, entrada.value);
  const outra = listarOpcoes(campo)
    .find((o) => o.chave !== opcao.chave && o.chave === normalizarTexto(nome));
  const juntar = outra && `"${outra.nome}" já existe. Juntar "${opcao.nome}" com ela?`;
  if (!nome || nome === opcao.nome || (juntar && !confirm(juntar))) {
    entrada.value = opcao.nome;
    return;
  }
  const novo = outra ? outra.nome : nome;

  await gravarOpcoes(async () => {
    // Primeiro os passageiros: se cair no meio, a opção antiga
    // continua na lista e é só repetir
    for (const escrito of opcao.escritos.filter((texto) => texto !== novo)) {
      await trocarNaMalha(servico.id, campo, escrito, novo);
    }
    if (!opcao.id) return;
    if (outra) {
      if (!outra.id) await criarOpcaoDoEvento(idEvento, campo, novo);
      await excluirOpcaoDoEvento(opcao.id);
    } else {
      await renomearOpcaoDoEvento(opcao.id, novo);
    }
  });
}

['tipo', 'grupo'].forEach((campo) => {
  document.querySelector(`#adicionar-${campo}`).addEventListener('click', () => adicionarOpcao(campo));
});

// Enter grava o campo, em vez de fechar a janela
janelaOpcoes.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
  e.preventDefault();
  if (e.target.dataset.nova) adicionarOpcao(e.target.dataset.nova);
  else e.target.blur();
});

document.querySelectorAll('[data-abrir-opcoes]').forEach((botao) => {
  botao.addEventListener('click', () => {
    erroOpcoes.textContent = opcoesDoEvento === null
      ? 'Para criar opções, falta rodar o arquivo supabase/tipos-e-grupos.sql no Supabase.' : '';
    mostrarOpcoes();
    janelaOpcoes.showModal();
  });
});
