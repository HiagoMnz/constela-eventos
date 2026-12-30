/* ============================================================
   CONSTELA EVENTOS — Modo demonstração
   ------------------------------------------------------------
   Enquanto o config.js não tem os dados de um projeto Supabase,
   o site usa este "banco de mentira". Assim qualquer pessoa pode
   testar as telas, sem conta e sem enviar nada para a internet.

   Ele responde aos mesmos comandos do Supabase que o site usa:
       banco.from('eventos').select('...').eq('id', 1)
   Por isso o resto do código é IGUAL nos dois modos.

   Os dados são fictícios e ficam no sessionStorage: cada
   visitante tem os seus, e eles somem ao fechar a aba.

   1. Os dados de exemplo
   2. Guardar e ler
   3. Consultas (from, select, insert, update, delete)
   4. Login de mentira
   5. Faixa de aviso no topo
   ============================================================ */


/* ------------------------------------------------------------
   1. OS DADOS DE EXEMPLO
   As datas são calculadas a partir de HOJE, para o calendário
   nunca ficar vazio.
   ------------------------------------------------------------ */
const DEMO_EMAIL = 'visitante@exemplo.com';
const DEMO_CHAVE = 'constela:demo';

// Data de hoje + "dias", no formato 'AAAA-MM-DD'
function demoData(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dois = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// Uma linha da malha aérea. sentido: 'in' = chegada, 'out' = saída
function demoPassageiro(id, sentido, nome, grupo, tipo, voo, cidade, data, horario, extras = {}) {
  return {
    id, servico_id: 's3', sentido, nome, grupo, tipo, voo, cidade, data, horario,
    hotel: '', companhia: voo && 'VIA EXEMPLO', aeroporto: 'GIG', transfer: null, observacao: '',
    criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(), ...extras,
  };
}

function demoMalha() {
  const [chegada, saida] = [demoData(14), demoData(17)];
  return [
    // Quem está na Rooming List recebe o hotel dela sozinho
    demoPassageiro('p01', 'in', 'PESSOA EXEMPLO UM', 'VENDAS', 'Convidado', 'VX 1020', 'BSB', chegada, '08:40'),
    demoPassageiro('p02', 'in', 'PESSOA EXEMPLO DOIS', 'VENDAS', 'Convidado', 'VX 1020', 'BSB', chegada, '08:40'),
    demoPassageiro('p03', 'in', 'PESSOA EXEMPLO TRÊS', 'DIRETORIA', 'Palestrante', 'VX 3344', 'CGH', chegada, '11:15', { aeroporto: 'SDU', observacao: 'Recepção com placa' }),
    demoPassageiro('p04', 'in', 'PESSOA EXEMPLO QUATRO', 'RH', 'Convidado', 'VX 2718', 'REC', chegada, '14:05'),
    demoPassageiro('p05', 'in', 'PESSOA EXEMPLO CINCO', 'RH', 'Convidado', 'VX 2718', 'REC', chegada, '14:05'),
    demoPassageiro('p06', 'in', 'PESSOA EXEMPLO SETE', 'DIRETORIA', 'Palestrante', '', 'POA', null, null, { observacao: 'Aguardando a passagem' }),
    demoPassageiro('p07', 'out', 'PESSOA EXEMPLO UM', 'VENDAS', 'Convidado', 'VX 1021', 'BSB', saida, '13:20', { transfer: '10:00' }),
    demoPassageiro('p08', 'out', 'PESSOA EXEMPLO DOIS', 'VENDAS', 'Convidado', 'VX 1021', 'BSB', saida, '13:20', { transfer: '10:00' }),
    demoPassageiro('p09', 'out', 'PESSOA EXEMPLO TRÊS', 'DIRETORIA', 'Palestrante', 'VX 3345', 'CGH', saida, '16:45', { aeroporto: 'SDU', transfer: '14:15' }),
    demoPassageiro('p10', 'out', 'PESSOA EXEMPLO QUATRO', 'RH', 'Convidado', 'VX 2719', 'REC', saida, '18:10', { transfer: '15:00' }),
  ];
}

/*
  Uma Estrutura do evento (o formato está no topo do estrutura.js).
  "mudanca" = quantas pessoas a mais que na proposta: é o que
  faz aparecer a diferença entre o proposto e o realizado.
*/
function demoEstrutura({ fase, inicio, fim, hotel, diaria, mudanca = 0 }) {
  const montarBlocos = (pessoas) => {
    let n = 0;
    const item = (campos, cliente, fornecedor) => ({ id: `i${++n}`, diarias: 1, ...campos, valor: { cliente, fornecedor } });
    const bloco = (tipo, titulo, [servico, iss, issFornecedor, comissao], itens, fornecedor = '') => ({
      id: `b-${tipo}`, tipo, titulo, fornecedor, observacoes: '', issSobreServico: 0, itens,
      taxas: { cliente: { servico, iss }, fornecedor: { servico: 0, iss: issFornecedor, comissao } },
    });
    return [
      bloco('hospedagem', 'Hospedagem', [10, 5, 5, 10], [
        item({ descricao: 'Standard duplo', qtde: pessoas / 2, checkin: inicio, checkout: fim }, diaria, diaria - 60),
        item({ descricao: 'Luxo single', qtde: 4, checkin: inicio, checkout: fim }, diaria + 180, diaria + 100),
      ]),
      bloco('ab', 'Alimentos & Bebidas', [10, 0, 0, 0], [
        item({ data: inicio, horario: '20:00', descricao: 'Jantar', qtde: pessoas, servicoDeSala: false }, 140, 120),
        item({ data: inicio, sala: 'Sala Vega', descricao: 'Café e água', qtde: 2, servicoDeSala: true }, 90, 70),
      ]),
      bloco('salas', 'Salas', [0, 5, 5, 10], [
        item({ data: inicio, sala: 'Sala Vega', pax: 80, qtde: 1, diarias: 2, descricao: 'Plenária', montagem: 'Auditório para 80 pessoas' }, 3200, 2700),
      ]),
      bloco('equipamentos', 'Equipamentos', [10, 5, 0, 0], [
        item({ data: inicio, sala: 'Sala Vega', descricao: 'Projetor', qtde: 1 }, 650, 480),
        item({ data: inicio, sala: 'Sala Vega', descricao: 'Microfone sem fio', qtde: 4 }, 120, 80),
      ], 'Som & Luz Exemplo'),
      bloco('outros', 'Outros Serviços', [0, 0, 0, 0], [
        item({ data: inicio, sala: '', descricao: 'Van para o aeroporto', qtde: 3 }, 480, 390),
      ], 'Transporte Exemplo'),
    ];
  };

  const fases = ['proposta', 'estrutura', 'fechamento'];
  return {
    fase, inicio, fim, hotel, local: 'Cidade Exemplo',
    cnpj: '', solicitante: 'Pessoa Exemplo', telefone: '', email: 'cliente@exemplo.com',
    comissaoAgencia: 0,
    blocos: montarBlocos(40 + mudanca),
    // As fases já vencidas guardam uma cópia de como estavam
    versoes: fases.slice(0, fases.indexOf(fase)).map((anterior) => ({
      fase: anterior, em: new Date().toISOString(), por: 'Visitante', blocos: montarBlocos(40), comissaoAgencia: 0,
    })),
  };
}

function demoDadosIniciais() {
  const criado_em = new Date().toISOString();
  const precos = (cliente) => ({
    single: { cliente, fornecedor: cliente - 50 },
    duplo: { cliente: cliente + 60, fornecedor: cliente },
    triplo: { cliente: cliente + 120, fornecedor: cliente + 50 },
    quadruplo: { cliente: cliente + 180, fornecedor: cliente + 100 },
  });
  const quarto = (id, tipo, categoriaId, camas, ...nomes) => ({
    id, tipo, categoriaId, camas, checkin: '', checkout: '', observacao: '',
    hospedes: nomes.map((nome) => ({ nome, cpf: '', nascimento: '', email: '', telefone: '' })),
  });

  return {
    logado: 'u1',       // a demonstração já abre com o visitante dentro
    perfis: [
      { id: 'u1', nome: 'Visitante', email: DEMO_EMAIL, papel: 'admin', status: 'ativo', criado_em },
      { id: 'u2', nome: 'Agente Exemplo', email: 'agente@exemplo.com', papel: 'agente', status: 'ativo', criado_em },
      { id: 'u3', nome: 'Cadastro Novo', email: 'novo@exemplo.com', papel: 'agente', status: 'pendente', criado_em },
    ],
    eventos: [
      { id: 'e1', numero: '0120', cliente: 'ASSOCIAÇÃO AURORA', nome: 'JOGOS DA ASSOCIAÇÃO', status: 'Fechamento', data: demoData(-20), criado_em },
      { id: 'e2', numero: '0185', cliente: 'GRUPO HORIZONTE', nome: 'CONVENÇÃO DE VENDAS', status: 'Evento', data: demoData(1), criado_em },
      { id: 'e3', numero: '0190', cliente: 'GRUPO HORIZONTE', nome: 'PRÊMIO TALENTOS', status: 'Pré-evento', data: demoData(15), criado_em },
      { id: 'e4', numero: '0191', cliente: 'INSTITUTO ÓRION', nome: 'ENCONTRO ANUAL', status: 'Orçamento', data: demoData(60), criado_em },
      { id: 'e5', numero: '0193', cliente: 'INSTITUTO ÓRION', nome: 'SEMINÁRIO REGIONAL', status: 'Orçamento', data: null, criado_em },
    ],
    servicos: [
      { id: 's1', evento_id: 'e3', tipo: 'rooming', nome: 'Hotel Exemplo', criado_em },
      { id: 's2', evento_id: 'e3', tipo: 'pasta', nome: 'CREDENCIAMENTO', criado_em },
      { id: 's3', evento_id: 'e3', tipo: 'malha', nome: 'Malha Aérea', criado_em },
      { id: 's4', evento_id: 'e3', tipo: 'estrutura', nome: 'Hotel Exemplo', criado_em },
      { id: 's5', evento_id: 'e3', tipo: 'estrutura', nome: 'Pousada Modelo', criado_em },
      { id: 's6', evento_id: 'e1', tipo: 'estrutura', nome: 'Hotel Exemplo', criado_em },
    ],
    malha_passageiros: demoMalha(),
    evento_opcoes: [
      { id: 'o1', evento_id: 'e3', campo: 'tipo', nome: 'Convidado', criado_em },
      { id: 'o2', evento_id: 'e3', campo: 'tipo', nome: 'Palestrante', criado_em },
      { id: 'o3', evento_id: 'e3', campo: 'grupo', nome: 'VENDAS', criado_em },
      { id: 'o4', evento_id: 'e3', campo: 'grupo', nome: 'RH', criado_em },
      { id: 'o5', evento_id: 'e3', campo: 'grupo', nome: 'DIRETORIA', criado_em },
    ],
    estruturas: [
      { servico_id: 's4', atualizado_em: criado_em, dados: demoEstrutura({ fase: 'estrutura', inicio: demoData(14), fim: demoData(17), hotel: 'Hotel Exemplo', diaria: 460, mudanca: 6 }) },
      { servico_id: 's5', atualizado_em: criado_em, dados: demoEstrutura({ fase: 'proposta', inicio: demoData(14), fim: demoData(17), hotel: 'Pousada Modelo', diaria: 390 }) },
      { servico_id: 's6', atualizado_em: criado_em, dados: demoEstrutura({ fase: 'fechamento', inicio: demoData(-20), fim: demoData(-17), hotel: 'Hotel Exemplo', diaria: 420, mudanca: 10 }) },
    ],
    roomings: [{
      servico_id: 's1',
      atualizado_em: criado_em,
      dados: {
        hotel: 'Hotel Exemplo',
        quantidade: 10,
        checkin: demoData(14),
        checkout: demoData(17),
        idadeChd: 6,
        taxas: [{ nome: 'ISS', valor: 5, tipo: '%' }],
        categorias: [
          { id: 'c1', nome: 'Standard', precos: precos(400) },
          { id: 'c2', nome: 'Luxo', precos: precos(620) },
        ],
        quartos: [
          quarto('q1', 'duplo', 'c1', '02 camas de solteiro', 'Pessoa Exemplo Um', 'Pessoa Exemplo Dois'),
          quarto('q2', 'single', 'c2', '01 cama de casal', 'Pessoa Exemplo Três'),
          quarto('q3', 'triplo', 'c1', '01 cama de casal + 01 cama de solteiro', 'Pessoa Exemplo Quatro', 'Pessoa Exemplo Cinco', 'Pessoa Exemplo Seis'),
        ],
      },
    }],
  };
}


/* ------------------------------------------------------------
   2. GUARDAR E LER
   ------------------------------------------------------------ */
function demoLer() {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(DEMO_CHAVE));
    if (guardado) return guardado;
  } catch {
    // dado estragado: começa de novo com os exemplos
  }
  const novo = demoDadosIniciais();
  demoGuardar(novo);
  return novo;
}

function demoGuardar(dados) {
  sessionStorage.setItem(DEMO_CHAVE, JSON.stringify(dados));
}

// Mesmas regras do banco: apagar um evento leva junto os serviços
// dele, e apagar um serviço leva junto o que está dentro
function demoApagarDependentes(dados) {
  dados.servicos = dados.servicos.filter((s) => dados.eventos.some((e) => e.id === s.evento_id));
  dados.evento_opcoes = dados.evento_opcoes.filter((o) => dados.eventos.some((e) => e.id === o.evento_id));
  ['roomings', 'estruturas', 'malha_passageiros'].forEach((tabela) => {
    dados[tabela] = dados[tabela].filter((l) => dados.servicos.some((s) => s.id === l.servico_id));
  });
}

// O que não pode repetir em cada tabela (o "unique" do SQL)
const DEMO_UNICOS = {
  eventos: ['numero'],
  roomings: ['servico_id'],
  estruturas: ['servico_id'],
  evento_opcoes: ['evento_id', 'campo', 'nome'],
};

function demoRepetido(dados, tabela, linha) {
  const colunas = DEMO_UNICOS[tabela];
  return Boolean(colunas) && dados[tabela].some((l) => l.id !== linha.id && colunas.every((c) => l[c] === linha[c]));
}


/* ------------------------------------------------------------
   3. CONSULTAS
   Cada método guarda um pedaço do pedido e devolve "this", para
   poder encadear: .select().eq().order(). O pedido só roda no
   "await", que chama o método then().
   ------------------------------------------------------------ */
class DemoConsulta {
  constructor(tabela) {
    this.tabela = tabela;
    this.acao = 'select';
    this.filtros = [];
  }

  select(colunas, { count, head } = {}) { this.contar = count; this.soTotal = head; return this; }
  // Aceita uma linha ou uma lista: [].concat() transforma as duas em lista
  insert(linhas) { this.acao = 'insert'; this.novas = [].concat(linhas); return this; }
  update(campos) { this.acao = 'update'; this.linha = campos; return this; }
  delete() { this.acao = 'delete'; return this; }
  eq(coluna, valor) { this.filtros.push((l) => l[coluna] === valor); return this; }
  in(coluna, valores) { this.filtros.push((l) => valores.includes(l[coluna])); return this; }
  order(coluna) { this.ordem = coluna; return this; }
  range(de, ate) { this.faixa = [de, ate + 1]; return this; }
  single() { this.uma = true; return this; }
  maybeSingle() { this.uma = true; return this; }

  then(certo, errado) {
    return Promise.resolve().then(() => this.executar()).then(certo, errado);
  }

  executar() {
    const dados = demoLer();
    let linhas = dados[this.tabela].filter((l) => this.filtros.every((passa) => passa(l)));

    if (this.acao === 'insert') {
      const agora = new Date().toISOString();
      linhas = this.novas.map((nova) => ({ id: crypto.randomUUID(), criado_em: agora, atualizado_em: agora, ...nova }));
      dados[this.tabela].push(...linhas);
    }
    if (this.acao === 'update') linhas.forEach((l) => Object.assign(l, this.linha));

    // Repetiu? Devolve o erro sem guardar nada, como o banco de verdade
    const gravou = this.acao === 'insert' || this.acao === 'update';
    if (gravou && linhas.some((l) => demoRepetido(dados, this.tabela, l))) {
      return { data: null, error: { code: '23505', message: 'Valor repetido' } };
    }

    if (this.acao === 'delete') {
      dados[this.tabela] = dados[this.tabela].filter((l) => !linhas.includes(l));
      demoApagarDependentes(dados);
    }
    if (this.acao !== 'select') demoGuardar(dados);

    if (this.ordem) {
      linhas.sort((a, b) => String(a[this.ordem]).localeCompare(String(b[this.ordem])));
    }
    const count = this.contar ? linhas.length : null;
    if (this.soTotal) return { data: null, count, error: null };
    if (this.faixa) linhas = linhas.slice(...this.faixa);
    return { data: this.uma ? linhas[0] || null : linhas, count, error: null };
  }
}


/* ------------------------------------------------------------
   4. LOGIN DE MENTIRA
   Aqui não há segurança nenhuma, e nem precisa: os dados são
   fictícios. No modo real, quem confere a senha é o Supabase.
   A senha digitada nunca é guardada.
   ------------------------------------------------------------ */
function criarBancoDemo() {
  function sessaoDe(id) {
    return id ? { user: { id } } : null;
  }

  return {
    from: (tabela) => new DemoConsulta(tabela),

    async rpc(funcao, { alvo }) {
      if (funcao !== 'excluir_usuario') return { data: null, error: { message: 'Função desconhecida' } };
      const dados = demoLer();
      dados.perfis = dados.perfis.filter((p) => p.id !== alvo);
      demoGuardar(dados);
      return { data: null, error: null };
    },

    auth: {
      async getSession() {
        return { data: { session: sessaoDe(demoLer().logado) }, error: null };
      },
      async signInWithPassword({ email }) {
        const dados = demoLer();
        const perfil = dados.perfis.find((p) => p.email === email.toLowerCase());
        if (!perfil) return { data: {}, error: { message: 'Invalid login credentials' } };
        dados.logado = perfil.id;
        demoGuardar(dados);
        return { data: { user: { id: perfil.id }, session: sessaoDe(perfil.id) }, error: null };
      },
      async signUp({ email, options }) {
        const dados = demoLer();
        const endereco = email.toLowerCase();
        if (dados.perfis.some((p) => p.email === endereco)) {
          return { data: {}, error: { message: 'User already registered' } };
        }
        const perfil = {
          id: crypto.randomUUID(), nome: options.data.nome, email: endereco,
          papel: 'agente', status: 'pendente', criado_em: new Date().toISOString(),
        };
        dados.perfis.push(perfil);
        dados.logado = perfil.id;
        demoGuardar(dados);
        return { data: { user: { id: perfil.id }, session: sessaoDe(perfil.id) }, error: null };
      },
      async signOut() {
        const dados = demoLer();
        dados.logado = null;
        demoGuardar(dados);
        return { error: null };
      },
      async resetPasswordForEmail() { return { data: {}, error: null }; },
      async updateUser() { return { data: {}, error: null }; },
    },
  };
}


/* ------------------------------------------------------------
   5. FAIXA DE AVISO NO TOPO
   ------------------------------------------------------------ */
function mostrarFaixaDemo() {
  const faixa = document.createElement('div');
  faixa.className = 'faixa-demo';
  faixa.setAttribute('role', 'note');

  const texto = document.createElement('span');
  texto.textContent = 'Demonstração com dados fictícios. O que você mudar some ao fechar a aba.';

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'faixa-demo__botao';
  botao.textContent = 'Recomeçar';
  botao.addEventListener('click', () => {
    sessionStorage.removeItem(DEMO_CHAVE);
    window.location.href = 'index.html';
  });

  faixa.append(texto, botao);
  document.body.prepend(faixa);
}
