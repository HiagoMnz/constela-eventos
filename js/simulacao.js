/* ============================================================
   CONSTELA EVENTOS — Simulação com dados inventados
   ------------------------------------------------------------
   Deixa testar o sistema inteiro (cadastrar uma agência, entrar
   como o administrador dela...) SEM tocar no banco de verdade.
   Começa em simulacao.html.

   Como funciona: o site conversa com o banco pelo objeto
   "banco". Na simulação, o sessao.js usa o objeto criado AQUI,
   que responde do mesmo jeito mas guarda tudo no sessionStorage:
   uma gaveta do navegador que some ao fechar a aba.
   A conexão com o Supabase nem chega a ser criada.

   1. A simulação está ligada?
   2. Os dados inventados
   3. As regras (imitam o supabase/agencias.sql)
   4. O "banco" de mentira
   5. A faixa na tela, para trocar de pessoa

   Carregado antes do sessao.js, em todas as páginas do sistema.
   ============================================================ */


/* ------------------------------------------------------------
   1. ESTÁ LIGADA?
   ------------------------------------------------------------ */
const CHAVE_SIMULACAO = 'constela:simulacao';
const SIMULANDO = sessionStorage.getItem(CHAVE_SIMULACAO) !== null;

function lerSimulacao() {
  return JSON.parse(sessionStorage.getItem(CHAVE_SIMULACAO));
}

function gravarSimulacao(dados) {
  sessionStorage.setItem(CHAVE_SIMULACAO, JSON.stringify(dados));
}

function sairDaSimulacao() {
  sessionStorage.removeItem(CHAVE_SIMULACAO);
  window.location.href = 'index.html';
}


/* ------------------------------------------------------------
   2. DADOS INVENTADOS
   ------------------------------------------------------------ */
function comecarSimulacao() {
  const agora = new Date().toISOString();
  const evento = (numero, cliente, nome, status, data) => ({
    id: crypto.randomUUID(), agencia_id: 'constela', numero, cliente, nome, status, data, criado_em: agora,
  });
  const inventados = {
    logado: 'dono',
    agencias: [{
      id: 'constela', nome: 'Constela Eventos', email_contato: 'eventos@constela.com.br', logo: null,
      cor_principal: null, cor_destaque: null, sufixo_evento: 'E',
      titulo_inicio: 'Sistema de Eventos', frase_inicio: 'Planeje, organize e acompanhe seus eventos em um só lugar',
      slogan: 'Cada detalhe, uma estrela.', status: 'ativa', criado_em: agora,
    }],
    perfis: [
      { id: 'dono', agencia_id: 'constela', nome: 'Você', email: 'voce@constela.exemplo', papel: 'admin', status: 'ativo', dono: true, criado_em: agora },
      { id: 'agente', agencia_id: 'constela', nome: 'Agente da Constela', email: 'agente@constela.exemplo', papel: 'agente', status: 'ativo', dono: false, criado_em: agora },
    ],
    convites: [],
    eventos: [
      evento('0190', 'GRUPO HORIZONTE', 'PRÊMIO TALENTOS 2027', 'Pré-evento', '2027-02-24'),
      evento('0191', 'INSTITUTO ÓRION', 'ENCONTRO DOS APOSENTADOS', 'Orçamento', '2027-01-28'),
    ],
    servicos: [], roomings: [], estruturas: [], estrutura_imagens: [], malha_passageiros: [], evento_opcoes: [],
    produtos: [], contatos: [], vendas: [],
    credenciamento: [], credenciamento_itens: [], credenciamento_entregas: [],
    transfer_tipos: [], transfer_veiculos: [],
  };
  inventados.eventos.forEach((linha) => criarTiposPadrao(inventados, linha));
  gravarSimulacao(inventados);
  window.location.href = 'agencias.html';
}


/* ------------------------------------------------------------
   3. AS REGRAS
   No sistema real quem decide é o banco (RLS). Aqui repetimos as
   mesmas regras para a simulação mostrar o que aconteceria.
   ------------------------------------------------------------ */
function erroSimulado(code, message) {
  return Object.assign(new Error(message), { code });
}

// { eu, agencia }: agencia vazia = não pode ver nada
function quemEstaNaSimulacao(dados) {
  const eu = dados.perfis.find((p) => p.id === dados.logado) || null;
  const minha = eu && eu.status === 'ativo'
    && dados.agencias.find((a) => a.id === eu.agencia_id && a.status === 'ativa');
  return { eu, agencia: minha ? minha.id : null };
}

function podeVer(tabela, linha, { eu, agencia }) {
  if (!eu) return false;
  const admin = eu.papel === 'admin' && agencia;
  if (tabela === 'agencias') return linha.id === agencia;
  if (tabela === 'perfis') return linha.id === eu.id || (admin && linha.agencia_id === agencia);
  if (tabela === 'convites') return admin && linha.agencia_id === agencia;
  return agencia !== null && linha.agencia_id === agencia;
}

// O que não pode repetir em cada tabela (o "unique" do SQL)
const NAO_REPETE = {
  eventos: ['agencia_id', 'numero'],
  convites: ['email'],
  roomings: ['servico_id'],
  estruturas: ['servico_id'],
  evento_opcoes: ['evento_id', 'campo', 'nome'],
  produtos: ['evento_id', 'nome'],
  transfer_tipos: ['servico_id', 'nome'],
  credenciamento_itens: ['servico_id', 'nome', 'opcao'],
  credenciamento_entregas: ['pessoa_id', 'item_id'],
};

// O que o banco preenche quando a coluna não é enviada (o "default" do SQL)
const PADROES = {
  servicos: { link: '' },
  malha_passageiros: { transfer_id: null },
  credenciamento: { cpf: '', nascimento: null, grupo: '', tipo: '', observacao: '', previstos: [], pegou: [], chegou_em: null, confirmado_em: null, confirmado_manual: false, confirmado_motivo: '' },
};

function jaExiste(dados, tabela, linha) {
  const colunas = NAO_REPETE[tabela];
  return Boolean(colunas) && dados[tabela].some((outra) => outra !== linha && colunas.every((c) => outra[c] === linha[c]));
}

function conferirRepetido(dados, tabela, linha) {
  if (jaExiste(dados, tabela, linha)) throw erroSimulado('23505', 'duplicado');
}

// O que o credenciamento.sql faz a cada entrega
function anotarEntregaSimulada(dados, { pessoa_id: idPessoa, item_id: idItem }, entregou) {
  const pessoa = dados.credenciamento.find((p) => p.id === idPessoa);
  if (!pessoa) return;
  pessoa.pegou = pessoa.pegou.filter((id) => id !== idItem).concat(entregou ? [idItem] : []);
  pessoa.confirmado_em = null;
  pessoa.atualizado_em = new Date().toISOString();
}

function criarConvite(dados, agencia, email, papel) {
  const endereco = email.trim().toLowerCase();
  if (dados.perfis.some((p) => p.email === endereco && p.agencia_id)) {
    throw erroSimulado('P0001', 'Este e-mail já tem conta em uma agência.');
  }
  const convite = { id: crypto.randomUUID(), agencia_id: agencia, email: endereco, papel, criado_em: new Date().toISOString() };
  conferirRepetido(dados, 'convites', convite);
  dados.convites.push(convite);
  ligarConvite(dados, dados.perfis.find((p) => p.email === endereco));
  return convite;
}

// Na simulação, consideramos o e-mail já confirmado
function ligarConvite(dados, perfil) {
  const convite = perfil && !perfil.agencia_id && dados.convites.find((c) => c.email === perfil.email);
  if (!convite) return;
  Object.assign(perfil, { agencia_id: convite.agencia_id, papel: convite.papel, status: 'ativo' });
  dados.convites = dados.convites.filter((c) => c !== convite);
}

function criarContaSimulada(dados, nome, email) {
  const perfil = {
    id: crypto.randomUUID(), agencia_id: null, nome, email: email.trim().toLowerCase(),
    papel: 'agente', status: 'pendente', dono: false, criado_em: new Date().toISOString(),
  };
  dados.perfis.push(perfil);
  ligarConvite(dados, perfil);
  return perfil;
}

// Apagar um evento leva os serviços; um serviço leva o conteúdo (cascade)
function apagarDependentes(dados, tabela, ids) {
  if (tabela === 'eventos') {
    apagarDependentes(dados, 'servicos', dados.servicos.filter((s) => ids.includes(s.evento_id)).map((s) => s.id));
    dados.servicos = dados.servicos.filter((s) => !ids.includes(s.evento_id));
    dados.evento_opcoes = dados.evento_opcoes.filter((o) => !ids.includes(o.evento_id));
    dados.produtos = dados.produtos.filter((p) => !ids.includes(p.evento_id));
  }
  if (tabela === 'servicos') {
    const contatos = dados.contatos.filter((c) => ids.includes(c.servico_id)).map((c) => c.id);
    ['roomings', 'estruturas', 'estrutura_imagens', 'malha_passageiros', 'contatos', 'vendas',
      'credenciamento', 'credenciamento_itens', 'credenciamento_entregas',
      'transfer_tipos', 'transfer_veiculos'].forEach((t) => {
      dados[t] = dados[t].filter((linha) => !ids.includes(linha.servico_id));
    });
    apagarDependentes(dados, 'contatos', contatos);
  }
  if (tabela === 'credenciamento') {
    dados.credenciamento_entregas = dados.credenciamento_entregas.filter((e) => !ids.includes(e.pessoa_id));
  }
  // Apagar o veículo não apaga as pessoas: elas ficam sem veículo
  if (tabela === 'transfer_veiculos') {
    dados.malha_passageiros.filter((p) => ids.includes(p.transfer_id)).forEach((p) => { p.transfer_id = null; });
  }
  // Apagar o contato não apaga a venda: ela só perde a ligação
  if (tabela === 'contatos') {
    dados.vendas.filter((v) => ids.includes(v.contato_id)).forEach((v) => { v.contato_id = null; });
  }
}

// O que o participantes.sql faz no banco de verdade
function criarTiposPadrao(dados, evento) {
  ['Participante', 'Acompanhante', 'CHD'].forEach((nome) => dados.evento_opcoes.push({
    id: crypto.randomUUID(), agencia_id: evento.agencia_id, evento_id: evento.id, campo: 'tipo', nome,
  }));
}

function renomearOpcaoSimulada(dados, opcao, novo) {
  const doEvento = dados.servicos.filter((s) => s.evento_id === opcao.evento_id).map((s) => s.id);
  [...dados.contatos, ...dados.vendas, ...dados.credenciamento].filter((linha) => doEvento.includes(linha.servico_id))
    .flatMap((linha) => [linha, ...(linha.participantes || [])])
    .filter((pessoa) => pessoa[opcao.campo] === opcao.nome)
    .forEach((pessoa) => { pessoa[opcao.campo] = novo; });
}

// As funções da parte 7 do agencias.sql
const FUNCOES_SIMULADAS = {
  listar_agencias(dados, { eu }) {
    return dados.agencias.map((a) => ({
      id: a.id, nome: a.nome, status: a.status, criado_em: a.criado_em, minha: a.id === eu.agencia_id,
      usuarios: dados.perfis.filter((p) => p.agencia_id === a.id).length,
      administradores: dados.perfis.filter((p) => p.agencia_id === a.id && p.papel === 'admin'),
      convites: dados.convites.filter((c) => c.agencia_id === a.id && c.papel === 'admin').map((c) => c.email),
    }));
  },
  criar_agencia(dados, quem, { nome_agencia: nome, email_admin: email }) {
    const nova = {
      id: crypto.randomUUID(), nome: nome.trim(), email_contato: '', logo: null,
      cor_principal: null, cor_destaque: null, sufixo_evento: '',
      titulo_inicio: 'Sistema de Eventos', frase_inicio: 'Planeje, organize e acompanhe seus eventos em um só lugar',
      slogan: '', status: 'ativa', criado_em: new Date().toISOString(),
    };
    criarConvite(dados, nova.id, email, 'admin');
    dados.agencias.push(nova);
    return nova.id;
  },
  definir_administrador(dados, quem, { agencia, email_admin: email }) {
    const endereco = email.trim().toLowerCase();
    const perfil = dados.perfis.find((p) => p.email === endereco && p.agencia_id === agencia);
    const convite = dados.convites.find((c) => c.email === endereco && c.agencia_id === agencia);
    if (perfil) Object.assign(perfil, { papel: 'admin', status: 'ativo' });
    else if (convite) convite.papel = 'admin';
    else criarConvite(dados, agencia, endereco, 'admin');
  },
  mudar_situacao_agencia(dados, quem, { agencia, situacao }) {
    dados.agencias.find((a) => a.id === agencia).status = situacao;
  },
  excluir_usuario(dados, { eu, agencia }, { alvo }) {
    const pessoa = dados.perfis.find((p) => p.id === alvo);
    if (eu.papel !== 'admin' || pessoa.agencia_id !== agencia || pessoa.dono || pessoa === eu) {
      throw erroSimulado('P0001', 'Este usuário não pode ser excluído por aqui.');
    }
    dados.perfis = dados.perfis.filter((p) => p !== pessoa);
  },
  // As do confirmacao.sql e do recebimento.sql. O código fica na própria pessoa
  gerar_codigo_credenciamento(dados, { agencia }, { pessoa }) {
    const p = dados.credenciamento.find((outra) => outra.id === pessoa && outra.agencia_id === agencia);
    if (!p) throw erroSimulado('P0001', 'Esta pessoa não está mais na lista.');
    p.codigo = { valor: crypto.randomUUID(), versao: p.atualizado_em, expira: Date.now() + 10 * 60 * 1000 };
    return p.codigo.valor;
  },
  ver_codigo_credenciamento(dados, quem, { codigo_lido: codigo }) {
    const p = dados.credenciamento.find((outra) => outra.codigo && outra.codigo.valor === codigo);
    if (!p || p.codigo.expira < Date.now() || (!p.confirmado_em && p.atualizado_em !== p.codigo.versao)) return null;
    const { evento_id: idDoEvento } = dados.servicos.find((s) => s.id === p.servico_id);
    const inicio = {
      confirmado: Boolean(p.confirmado_em),
      evento: dados.eventos.find((e) => e.id === idDoEvento).nome,
      agencia: dados.agencias.find((a) => a.id === p.agencia_id),
    };
    if (p.confirmado_em) return inicio;
    return {
      ...inicio, nome: p.nome, cpf: p.cpf, nascimento: p.nascimento,
      itens: dados.credenciamento_itens.filter((i) => p.pegou.includes(i.id)).map((i) => `${i.nome} ${i.opcao}`.trim()),
    };
  },
  confirmar_credenciamento(dados, quem, valores) {
    const lido = this.ver_codigo_credenciamento(dados, quem, valores);
    if (!lido) return false;
    const p = dados.credenciamento.find((outra) => outra.codigo && outra.codigo.valor === valores.codigo_lido);
    p.confirmado_em = p.confirmado_em || new Date().toISOString();
    p.chegou_em = p.chegou_em || p.confirmado_em;
    p.atualizado_em = new Date().toISOString();
    return true;
  },
};
const SO_DO_DONO = ['listar_agencias', 'criar_agencia', 'definir_administrador', 'mudar_situacao_agencia'];


/* ------------------------------------------------------------
   4. O "BANCO" DE MENTIRA
   Aceita os mesmos comandos em corrente que o site usa:
     banco.from('eventos').select('id').eq('id', x).order('numero')
   Cada comando anota o pedido e devolve "this" (ele mesmo), e só
   no "await" (que chama o then) o pedido é executado.
   ------------------------------------------------------------ */
class PedidoSimulado {
  constructor(tabela) {
    Object.assign(this, { tabela, acao: 'select', filtros: [], ordem: null, faixa: null, formato: 'lista', opcoes: {} });
  }

  select(colunas, opcoes) { this.opcoes = opcoes || {}; return this; }
  insert(valores) { this.acao = 'insert'; this.valores = valores; return this; }
  update(valores) { this.acao = 'update'; this.valores = valores; return this; }
  delete() { this.acao = 'delete'; return this; }
  eq(coluna, valor) { this.filtros.push((linha) => linha[coluna] === valor); return this; }
  upsert(valores) { this.semRepetir = true; return this.insert(valores); }
  gte(coluna, valor) { this.filtros.push((linha) => linha[coluna] >= valor); return this; }
  is(coluna, valor) { this.filtros.push((linha) => (linha[coluna] ?? null) === valor); return this; }
  in(coluna, lista) { this.filtros.push((linha) => lista.includes(linha[coluna])); return this; }
  order(coluna) { this.ordem = coluna; return this; }
  range(de, ate) { this.faixa = [de, ate]; return this; }
  single() { this.formato = 'uma'; return this; }
  maybeSingle() { this.formato = 'talvez'; return this; }

  then(resolver, rejeitar) {
    return new Promise((pronto) => { pronto(this.responder()); }).then(resolver, rejeitar);
  }

  responder() {
    try {
      const dados = lerSimulacao();
      let linhas = this.executar(dados);
      if (this.acao !== 'select') gravarSimulacao(dados);

      if (this.ordem) linhas = [...linhas].sort((a, b) => String(a[this.ordem]).localeCompare(String(b[this.ordem])));
      const count = this.opcoes.count ? linhas.length : null;
      if (this.faixa) linhas = linhas.slice(this.faixa[0], this.faixa[1] + 1);
      if (this.opcoes.head) return { data: null, error: null, count };
      if (this.formato === 'lista') return { data: linhas, error: null, count };
      if (this.formato === 'uma' && linhas.length !== 1) throw erroSimulado('PGRST116', 'nenhuma linha');
      return { data: linhas[0] || null, error: null, count };
    } catch (error) {
      return { data: null, error, count: null };
    }
  }

  executar(dados) {
    const quem = quemEstaNaSimulacao(dados);
    const { tabela } = this;
    if (this.acao === 'insert') return this.inserir(dados, quem);

    const alvo = dados[tabela].filter((linha) => podeVer(tabela, linha, quem) && this.filtros.every((f) => f(linha)));
    if (this.acao === 'update') {
      alvo.forEach((linha) => {
        if (tabela === 'evento_opcoes') renomearOpcaoSimulada(dados, linha, this.valores.nome);
        // Mudou o que a pessoa confirmou? O OK é desfeito (confirmacao.sql)
        const mudou = ['nome', 'cpf', 'nascimento'].some((c) => c in this.valores && this.valores[c] !== linha[c]);
        if (tabela === 'credenciamento' && (mudou || this.valores.chegou_em === null)) linha.confirmado_em = null;
        // Virou chegada (ou saída): sai do veículo (transfer.sql)
        if (tabela === 'malha_passageiros' && this.valores.sentido && this.valores.sentido !== linha.sentido) linha.transfer_id = null;
        const antes = linha.confirmado_em;
        Object.assign(linha, this.valores);
        if (tabela === 'credenciamento') {
          linha.confirmado_manual = Boolean(linha.confirmado_em && (linha.confirmado_manual || !antes));
          if (!linha.confirmado_em) linha.confirmado_motivo = '';
          linha.atualizado_em = new Date().toISOString();
        }
        conferirRepetido(dados, tabela, linha);
      });
    }
    if (this.acao === 'delete') {
      const emUso = (produto) => [...dados.contatos, ...dados.vendas].some((linha) => linha.produto_id === produto.id);
      if (tabela === 'produtos' && alvo.some(emUso)) throw erroSimulado('23503', 'produto em uso');
      const jaEntregue = (item) => dados.credenciamento_entregas.some((e) => e.item_id === item.id);
      if (tabela === 'credenciamento_itens' && alvo.some(jaEntregue)) throw erroSimulado('23503', 'item em uso');
      const temVeiculo = (tipo) => dados.transfer_veiculos.some((v) => v.tipo_id === tipo.id);
      if (tabela === 'transfer_tipos' && alvo.some(temVeiculo)) throw erroSimulado('23503', 'tipo em uso');
      dados[tabela] = dados[tabela].filter((linha) => !alvo.includes(linha));
      if (tabela === 'credenciamento_entregas') alvo.forEach((linha) => anotarEntregaSimulada(dados, linha, false));
      apagarDependentes(dados, tabela, alvo.map((linha) => linha.id));
    }
    return alvo;
  }

  inserir(dados, { eu, agencia }) {
    if (!agencia) throw erroSimulado('42501', 'sem permissão');
    return [].concat(this.valores).filter((valores) => !(this.semRepetir && jaExiste(dados, this.tabela, valores))).map((valores) => {
      if (this.tabela === 'convites') {
        if (eu.papel !== 'admin') throw erroSimulado('42501', 'sem permissão');
        return criarConvite(dados, agencia, valores.email, valores.papel);
      }
      const agora = new Date().toISOString();
      const linha = { id: crypto.randomUUID(), criado_em: agora, atualizado_em: agora, agencia_id: agencia, ...PADROES[this.tabela], ...valores };
      conferirRepetido(dados, this.tabela, linha);
      dados[this.tabela].push(linha);
      if (this.tabela === 'eventos') criarTiposPadrao(dados, linha);
      if (this.tabela === 'credenciamento_entregas') anotarEntregaSimulada(dados, linha, true);
      return linha;
    });
  }
}

function sessaoSimulada(perfil) {
  return perfil ? { user: { id: perfil.id, email: perfil.email } } : null;
}

/*
  O Storage de mentira: { 'agência/serviço/foto.jpg': { texto, created_at } }.
  A regra é a mesma do supabase/fotos.sql: só a pasta da própria agência.
*/
const caixaSimulada = {
  abrir(caminhos) {
    const dados = lerSimulacao();
    dados.arquivos = dados.arquivos || {};
    const { agencia } = quemEstaNaSimulacao(dados);
    if (!agencia || !caminhos.every((c) => c.startsWith(`${agencia}/`))) throw new Error('Object not found');
    return dados;
  },
  async upload(caminho, arquivo) {
    try {
      const texto = await arquivoEmTexto(arquivo);
      const dados = this.abrir([caminho]);
      if (dados.arquivos[caminho]) throw new Error('The resource already exists');
      dados.arquivos[caminho] = { texto, created_at: new Date().toISOString() };
      gravarSimulacao(dados);
      return { data: { path: caminho }, error: null };
    } catch (error) { return { data: null, error }; }
  },
  async download(caminho) {
    try {
      const arquivo = this.abrir([caminho]).arquivos[caminho];
      if (!arquivo) throw new Error('Object not found');
      return { data: await (await fetch(arquivo.texto)).blob(), error: null };
    } catch (error) { return { data: null, error }; }
  },
  async list(pasta) {
    try {
      const { arquivos } = this.abrir([`${pasta}/`]);
      return {
        data: Object.keys(arquivos).filter((c) => c.startsWith(`${pasta}/`))
          .map((c) => ({ name: c.split('/').pop(), created_at: arquivos[c].created_at })),
        error: null,
      };
    } catch (error) { return { data: null, error }; }
  },
  async remove(caminhos) {
    try {
      const dados = this.abrir(caminhos);
      caminhos.forEach((c) => delete dados.arquivos[c]);
      gravarSimulacao(dados);
      return { data: [], error: null };
    } catch (error) { return { data: null, error }; }
  },
};

function criarBancoSimulado() {
  const entrar = (dados, perfil) => {
    dados.logado = perfil ? perfil.id : null;
    gravarSimulacao(dados);
    return { data: { session: sessaoSimulada(perfil), user: perfil && { id: perfil.id } }, error: null };
  };
  const porEmail = (dados, email) => dados.perfis.find((p) => p.email === email.trim().toLowerCase());

  return {
    from: (tabela) => new PedidoSimulado(tabela),
    async rpc(funcao, valores) {
      try {
        const dados = lerSimulacao();
        const quem = quemEstaNaSimulacao(dados);
        if (SO_DO_DONO.includes(funcao) && !(quem.eu && quem.eu.dono)) {
          throw erroSimulado('P0001', 'Somente o dono do sistema pode fazer isso.');
        }
        const data = FUNCOES_SIMULADAS[funcao](dados, quem, valores);
        gravarSimulacao(dados);
        return { data: data ?? null, error: null };
      } catch (error) {
        return { data: null, error };
      }
    },
    storage: { from: () => caixaSimulada },
    auth: {
      async getSession() {
        const dados = lerSimulacao();
        return { data: { session: sessaoSimulada(dados.perfis.find((p) => p.id === dados.logado)) } };
      },
      async signInWithPassword({ email }) {        // qualquer senha serve
        const dados = lerSimulacao();
        const perfil = porEmail(dados, email);
        return perfil ? entrar(dados, perfil) : { data: {}, error: new Error('Invalid login credentials') };
      },
      async signUp({ email, options }) {
        const dados = lerSimulacao();
        if (porEmail(dados, email)) return { data: {}, error: new Error('User already registered') };
        return entrar(dados, criarContaSimulada(dados, options.data.nome, email));
      },
      async signOut() { return entrar(lerSimulacao(), null); },
      async resetPasswordForEmail() { return { error: null }; },
      async updateUser() { return { error: null }; },
    },
  };
}


/* ------------------------------------------------------------
   5. A FAIXA NA TELA
   Avisa que é simulação e deixa "entrar como" qualquer pessoa.
   Escolher um e-mail convidado cria a conta dele, como se a
   pessoa tivesse usado "Criar conta" na tela de login.
   ------------------------------------------------------------ */
function mostrarFaixaDaSimulacao() {
  const dados = lerSimulacao();
  const faixa = document.createElement('aside');
  faixa.className = 'faixa-simulacao';
  faixa.setAttribute('aria-label', 'Simulação');

  const aviso = document.createElement('strong');
  aviso.textContent = 'Demonstração com dados fictícios';

  const rotulo = document.createElement('label');
  rotulo.textContent = 'Entrar como ';
  const escolha = document.createElement('select');
  const adicionar = (valor, texto) => escolha.appendChild(new Option(texto, valor));
  const preencher = () => {
    const atual = lerSimulacao();
    escolha.replaceChildren();
    if (!atual.logado) adicionar('', 'Escolha...');
    const nomeDa = (id) => (atual.agencias.find((a) => a.id === id) || { nome: 'sem agência' }).nome;
    atual.perfis.forEach((p) => adicionar(`perfil ${p.id}`, `${p.nome || p.email} (${nomeDa(p.agencia_id)})`));
    atual.convites.forEach((c) => adicionar(`convite ${c.email}`, `Criar a conta de ${c.email} (${nomeDa(c.agencia_id)})`));
    escolha.value = atual.logado ? `perfil ${atual.logado}` : '';
  };
  preencher();
  // Os convites mudam enquanto a página está aberta: refaz ao abrir a lista
  ['pointerdown', 'focus'].forEach((acao) => escolha.addEventListener(acao, preencher));
  escolha.addEventListener('change', () => {
    const atual = lerSimulacao();
    const [tipo, quem] = escolha.value.split(' ');
    const perfil = tipo === 'convite'
      ? criarContaSimulada(atual, quem.split('@')[0], quem)
      : atual.perfis.find((p) => p.id === quem);
    atual.logado = perfil.id;
    gravarSimulacao(atual);
    window.location.href = perfil.dono ? 'agencias.html' : 'painel.html';
  });
  rotulo.appendChild(escolha);

  const passos = document.createElement('a');
  passos.href = 'simulacao.html';
  passos.textContent = 'Ver os passos';

  const sairBotao = document.createElement('button');
  sairBotao.type = 'button';
  sairBotao.textContent = 'Recomeçar';
  sairBotao.addEventListener('click', sairDaSimulacao);

  faixa.append(aviso, rotulo, passos, sairBotao);
  document.body.appendChild(faixa);
  document.body.classList.add('com-simulacao');
  if (!dados.logado && !/login|simulacao/.test(window.location.pathname)) escolha.focus();
}

if (SIMULANDO) mostrarFaixaDaSimulacao();
