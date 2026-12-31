/* ============================================================
   CONSTELA EVENTOS — Agências (página só do dono do sistema)
   ------------------------------------------------------------
   Tudo aqui passa por FUNÇÕES do banco (banco.rpc), criadas no
   supabase/agencias.sql, parte 7. Cada uma confere se quem pediu
   é o dono, então esconder esta página é só um conforto.
   ============================================================ */

const formAgencia = document.querySelector('#form-agencia');
const erroAgencia = document.querySelector('#erro-agencia');
const listaAgencias = document.querySelector('#lista-agencias');

function criarElemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function criarBotao(texto, classe, aoClicar) {
  const botao = criarElemento('button', classe, texto);
  botao.type = 'button';
  botao.addEventListener('click', aoClicar);
  return botao;
}

// Chama uma função do banco. As mensagens com código P0001 são as
// que nós escrevemos no SQL, já em português.
async function pedirAoBanco(funcao, dados, mensagem) {
  const { data, error } = await banco.rpc(funcao, dados);
  if (error) throw tratarErro(error, error.code === 'P0001' ? error.message : mensagem);
  return data;
}

const ROTULOS = { pendente: 'Pendente', ativo: 'Ativo', bloqueado: 'Bloqueado' };

async function mostrarAgencias() {
  const agencias = await pedirAoBanco('listar_agencias', {}, 'Não foi possível carregar as agências.');
  listaAgencias.replaceChildren(...agencias.map(criarQuadroDaAgencia));
}

// Faz a ação e redesenha a lista. O erro já aparece no aviso.
async function agir(acao) {
  try {
    await acao();
    await mostrarAgencias();
    avisar('salvo');
  } catch {
    // aviso de erro já na tela
  }
}

function criarQuadroDaAgencia(agencia) {
  const quadro = criarElemento('section', 'quadro');
  const ativa = agencia.status === 'ativa';

  const titulo = criarElemento('h3', 'quadro__titulo', `${agencia.nome} `);
  titulo.appendChild(criarElemento('span', `situacao situacao--${ativa ? 'ativo' : 'bloqueado'}`, ativa ? 'Ativa' : 'Suspensa'));
  if (agencia.minha) titulo.appendChild(criarElemento('span', 'etiqueta etiqueta--suave', 'a sua'));
  quadro.appendChild(titulo);
  quadro.appendChild(criarElemento('p', 'quadro__ajuda',
    `${agencia.usuarios} ${agencia.usuarios === 1 ? 'usuário' : 'usuários'} · desde ${new Date(agencia.criado_em).toLocaleDateString('pt-BR')}`));

  const lista = criarElemento('ul', 'convites__lista');
  lista.setAttribute('aria-label', `Administradores de ${agencia.nome}`);
  agencia.administradores.forEach((admin) => {
    const item = criarElemento('li');
    item.appendChild(criarElemento('span', '', `${admin.nome || 'Sem nome'} · ${admin.email} · ${ROTULOS[admin.status]}`));
    if (admin.status === 'pendente') {
      item.appendChild(criarBotao('Aprovar', 'botao botao--pequeno', () => aprovar(agencia, admin)));
    }
    lista.appendChild(item);
  });
  agencia.convites.forEach((email) => {
    lista.appendChild(criarElemento('li', '', `${email} · ainda sem conta`));
  });
  quadro.appendChild(lista);

  const acoes = criarElemento('div', 'quadro__linha');
  acoes.appendChild(criarBotao('Definir outro administrador', 'botao-texto', () => {
    const email = prompt(`E-mail do novo administrador de ${agencia.nome}:`);
    if (email && email.trim()) {
      agir(() => pedirAoBanco('definir_administrador', { agencia: agencia.id, email_admin: email },
        'Não foi possível definir o administrador.'));
    }
  }));
  if (!agencia.minha) {
    acoes.appendChild(criarBotao(ativa ? 'Suspender acesso' : 'Reativar acesso', 'botao-texto', () => {
      if (ativa && !confirm(`Suspender ${agencia.nome}?\n\nNinguém dessa agência conseguirá entrar. Nenhum dado é apagado.`)) return;
      agir(() => pedirAoBanco('mudar_situacao_agencia', { agencia: agencia.id, situacao: ativa ? 'suspensa' : 'ativa' },
        'Não foi possível mudar a situação.'));
    }));
  }
  quadro.appendChild(acoes);
  return quadro;
}

function aprovar(agencia, admin) {
  if (!confirm(`Aprovar ${admin.nome || admin.email} (${admin.email}) como administrador de ${agencia.nome}?`)) return;
  agir(() => pedirAoBanco('definir_administrador', { agencia: agencia.id, email_admin: admin.email }, 'Não foi possível aprovar.'));
}

formAgencia.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.querySelector('#agencia-nome').value.trim();
  const campoEmail = document.querySelector('#agencia-email');
  erroAgencia.textContent = '';
  if (!nome) { erroAgencia.textContent = 'Digite o nome da agência.'; return; }
  if (!campoEmail.value.trim() || !campoEmail.checkValidity()) { erroAgencia.textContent = 'Digite um e-mail válido.'; return; }

  const botao = formAgencia.querySelector('button');
  botao.disabled = true;                 // evita cadastrar duas vezes
  await agir(async () => {
    await pedirAoBanco('criar_agencia', { nome_agencia: nome, email_admin: campoEmail.value },
      'Não foi possível cadastrar. Confira se o e-mail já não foi cadastrado em outra agência.');
    formAgencia.reset();
  });
  botao.disabled = false;
});

async function iniciar() {
  await exigirLogin({ somenteDono: true });
  await mostrarAgencias();

  // Na simulação, o exemplo já vem escrito
  if (SIMULANDO && listaAgencias.children.length === 1) {
    document.querySelector('#agencia-nome').value = 'Horizonte Viagens';
    document.querySelector('#agencia-email').value = 'ana@horizonte.exemplo';
  }
}

iniciar();
