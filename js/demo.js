/* ============================================================
   CONSTELA EVENTOS — Dados da demonstração
   ------------------------------------------------------------
   Enquanto o config.js não tem um projeto Supabase, o site abre
   sozinho no modo simulação, já dentro da Constela. Assim
   qualquer pessoa testa as telas, sem conta e sem enviar nada
   para a internet.

   Este arquivo só monta os dados FICTÍCIOS. Quem responde no
   lugar do banco é o simulacao.js, carregado logo depois.
   Tudo fica no sessionStorage: some ao fechar a aba.

   1. Funções de apoio
   2. Malha Aérea e Estrutura
   3. Contatos, vendas e credenciamento
   4. O conjunto completo
   5. Ligar a demonstração
   ============================================================ */


/* ------------------------------------------------------------
   1. FUNÇÕES DE APOIO
   As datas são calculadas a partir de HOJE, para o calendário
   nunca ficar vazio.
   ------------------------------------------------------------ */
const DEMO_EMAIL = 'visitante@exemplo.com';

// Data de hoje + "dias", no formato 'AAAA-MM-DD'
function demoData(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dois = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}


/* ------------------------------------------------------------
   2. MALHA AÉREA E ESTRUTURA
   ------------------------------------------------------------ */
// Uma linha da malha aérea. sentido: 'in' = chegada, 'out' = saída
function demoPassageiro(id, sentido, nome, grupo, tipo, voo, cidade, data, horario, extras = {}) {
  return {
    id, servico_id: 's3', sentido, nome, grupo, tipo, voo, cidade, data, horario,
    hotel: '', companhia: voo && 'VIA EXEMPLO', aeroporto: 'GIG', transfer: null, transfer_id: null, observacao: '',
    criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(), ...extras,
  };
}

function demoMalha() {
  const [chegada, saida] = [demoData(14), demoData(17)];
  return [
    // Quem está na Rooming List recebe o hotel dela sozinho
    demoPassageiro('p01', 'in', 'PESSOA EXEMPLO UM', 'VENDAS', 'Convidado', 'VX 1020', 'BSB', chegada, '08:40', { transfer_id: 'tv1' }),
    demoPassageiro('p02', 'in', 'PESSOA EXEMPLO DOIS', 'VENDAS', 'Convidado', 'VX 1020', 'BSB', chegada, '08:40', { transfer_id: 'tv1' }),
    demoPassageiro('p03', 'in', 'PESSOA EXEMPLO TRÊS', 'DIRETORIA', 'Palestrante', 'VX 3344', 'CGH', chegada, '11:15', { aeroporto: 'SDU', transfer_id: 'tv2', observacao: 'Recepção com placa' }),
    demoPassageiro('p04', 'in', 'PESSOA EXEMPLO QUATRO', 'RH', 'Convidado', 'VX 2718', 'REC', chegada, '14:05'),
    demoPassageiro('p05', 'in', 'PESSOA EXEMPLO CINCO', 'RH', 'Convidado', 'VX 2718', 'REC', chegada, '14:05'),
    demoPassageiro('p06', 'in', 'PESSOA EXEMPLO SETE', 'DIRETORIA', 'Palestrante', '', 'POA', null, null, { observacao: 'Aguardando a passagem' }),
    demoPassageiro('p07', 'out', 'PESSOA EXEMPLO UM', 'VENDAS', 'Convidado', 'VX 1021', 'BSB', saida, '13:20', { transfer: '10:00', transfer_id: 'tv3' }),
    demoPassageiro('p08', 'out', 'PESSOA EXEMPLO DOIS', 'VENDAS', 'Convidado', 'VX 1021', 'BSB', saida, '13:20', { transfer: '10:00', transfer_id: 'tv3' }),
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
      bloco('salas', 'Salas', [0, 5, 5, 10], [
        item({ data: inicio, sala: 'Sala Vega', pax: 80, qtde: 1, diarias: 2, descricao: 'Plenária', montagem: 'Auditório para 80 pessoas' }, 3200, 2700),
      ]),
      bloco('ab', 'Alimentos & Bebidas', [10, 0, 0, 0], [
        item({ data: inicio, horario: '20:00', descricao: 'Jantar', qtde: pessoas, servicoDeSala: false }, 140, 120),
        item({ data: inicio, sala: 'Sala Vega', descricao: 'Café e água', qtde: 2, servicoDeSala: true }, 90, 70),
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


/* ------------------------------------------------------------
   3. CONTATOS, VENDAS E CREDENCIAMENTO
   ------------------------------------------------------------ */
const DEMO_CAMISETA = { id: 'camiseta', nome: 'Tamanho da camiseta', opcoes: ['P', 'M', 'G'] };

function demoContato(id, nome, dias, situacao, extras = {}) {
  return {
    id, servico_id: 's7', nome, data_contato: demoData(dias), situacao, telefone: '(00) 00000-0000', email: '',
    grupo: '', tipo: 'Participante', produto_id: 'pr1', atendido_por: 'Visitante', observacao: '', ...extras,
  };
}

function demoPax(nome, tamanho, tipo = 'Participante', faixa = 'Adulto') {
  return { nome, tipo, faixa, cpf: '', rg: '', nascimento: '', itens: [{ id: DEMO_CAMISETA.id, nome: DEMO_CAMISETA.nome, valor: tamanho }] };
}

function demoVenda(id, nome, dias, valor, pagamentos, participantes, extras = {}) {
  return {
    id, servico_id: 's8', nome, data_venda: demoData(dias), valor, pagamentos, participantes, situacao: 'pago',
    contato_id: null, produto_id: 'pr1', grupo: '', telefone: '', email: '', observacao: '', ...extras,
  };
}

function demoCredenciado(id, nome, grupo, pegou = [], extras = {}) {
  return {
    id, servico_id: 's9', nome, grupo, tipo: 'Participante', cpf: '', nascimento: null, observacao: '',
    previstos: ['it1', 'it2'], pegou, chegou_em: pegou.length ? new Date().toISOString() : null,
    confirmado_em: null, confirmado_manual: false, confirmado_motivo: '', ...extras,
  };
}


/* ------------------------------------------------------------
   4. O CONJUNTO COMPLETO
   Uma lista por tabela do banco. "e3" é o evento mais completo.
   ------------------------------------------------------------ */
function demoDados() {
  const agora = new Date().toISOString();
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
  const agencia = (id, nome, campos) => ({
    id, nome, email_contato: '', logo: null, cor_principal: null, cor_destaque: null, sufixo_evento: '',
    titulo_inicio: 'Sistema de Eventos', frase_inicio: 'Planeje, organize e acompanhe seus eventos em um só lugar',
    slogan: '', status: 'ativa', criado_em: agora, ...campos,
  });
  const estrutura = (servico_id, dias, dados) => ({
    servico_id, dados: demoEstrutura({ inicio: demoData(dias), fim: demoData(dias + 3), ...dados }),
  });

  const dados = {
    logado: 'u1',       // já abre com o visitante dentro, na Constela
    agencias: [
      agencia('constela', 'Constela Eventos', { email_contato: 'eventos@constela.com.br', sufixo_evento: 'E', slogan: 'Cada detalhe, uma estrela.' }),
      agencia('modelo', 'Agência Modelo', { email_contato: 'contato@modelo.exemplo', cor_principal: '#0E4A4C', cor_destaque: '#F0703A' }),
    ],
    perfis: [
      { id: 'u1', nome: 'Visitante', email: DEMO_EMAIL, papel: 'admin', status: 'ativo', dono: true },
      { id: 'u2', nome: 'Agente Exemplo', email: 'agente@exemplo.com', papel: 'agente', status: 'ativo', dono: false },
      { id: 'u3', nome: 'Cadastro Novo', email: 'novo@exemplo.com', papel: 'agente', status: 'pendente', dono: false },
      { id: 'u4', agencia_id: 'modelo', nome: 'Admin Modelo', email: 'admin@modelo.exemplo', papel: 'admin', status: 'ativo', dono: false },
    ],
    convites: [],
    eventos: [
      { id: 'e1', numero: '0120', cliente: 'ASSOCIAÇÃO AURORA', nome: 'JOGOS DA ASSOCIAÇÃO', status: 'Fechamento', data: demoData(-20) },
      { id: 'e2', numero: '0185', cliente: 'GRUPO HORIZONTE', nome: 'CONVENÇÃO DE VENDAS', status: 'Evento', data: demoData(1) },
      { id: 'e3', numero: '0190', cliente: 'GRUPO HORIZONTE', nome: 'PRÊMIO TALENTOS', status: 'Pré-evento', data: demoData(15) },
      { id: 'e4', numero: '0191', cliente: 'INSTITUTO ÓRION', nome: 'ENCONTRO ANUAL', status: 'Orçamento', data: demoData(60) },
      { id: 'e5', numero: '0193', cliente: 'INSTITUTO ÓRION', nome: 'SEMINÁRIO REGIONAL', status: 'Orçamento', data: null },
      { id: 'e6', agencia_id: 'modelo', numero: '0001', cliente: 'CLIENTE MODELO', nome: 'WORKSHOP', status: 'Pré-evento', data: demoData(30) },
    ],
    servicos: [
      { id: 's1', evento_id: 'e3', tipo: 'rooming', nome: 'Hotel Exemplo' },
      { id: 's4', evento_id: 'e3', tipo: 'estrutura', nome: 'Hotel Exemplo' },
      { id: 's5', evento_id: 'e3', tipo: 'estrutura', nome: 'Pousada Modelo' },
      { id: 's3', evento_id: 'e3', tipo: 'malha', nome: 'Malha Aérea' },
      { id: 's7', evento_id: 'e3', tipo: 'contatos', nome: 'Registro de contatos' },
      { id: 's8', evento_id: 'e3', tipo: 'vendas', nome: 'Lista de vendas' },
      { id: 's9', evento_id: 'e3', tipo: 'credenciamento', nome: 'Credenciamento' },
      { id: 's2', evento_id: 'e3', tipo: 'pasta', nome: 'CONTRATOS' },
      { id: 's6', evento_id: 'e1', tipo: 'estrutura', nome: 'Hotel Exemplo' },
    ],
    malha_passageiros: demoMalha(),
    // Lista de transfer. Quem ainda está sem veículo fica para o visitante montar
    transfer_tipos: [
      { id: 'tt1', servico_id: 's3', nome: 'Carro executivo', lugares: 3 },
      { id: 'tt2', servico_id: 's3', nome: 'Van', lugares: 15 },
    ],
    transfer_veiculos: [
      ['tv1', 'in', 'tt2', 'Van 1', 14, '09:20', 'Portão de desembarque'],
      ['tv2', 'in', 'tt1', 'Carro 1', 14, '11:45', 'Portão de desembarque'],
      ['tv3', 'out', 'tt2', 'Van 1', 17, '10:00', 'Hotel Exemplo'],
    ].map(([id, sentido, tipo_id, nome, dias, horario, ponto_encontro]) => ({
      id, servico_id: 's3', sentido, tipo_id, nome, data: demoData(dias), horario, ponto_encontro,
      motorista: 'Motorista Exemplo', telefone: '(00) 00000-0000', placa: '', observacao: '',
    })),
    evento_opcoes: ['VENDAS', 'RH', 'DIRETORIA'].map((nome) => ({ evento_id: 'e3', campo: 'grupo', nome }))
      .concat(['Convidado', 'Palestrante'].map((nome) => ({ evento_id: 'e3', campo: 'tipo', nome }))),
    estruturas: [
      estrutura('s4', 14, { fase: 'estrutura', hotel: 'Hotel Exemplo', diaria: 460, mudanca: 6 }),
      estrutura('s5', 14, { fase: 'proposta', hotel: 'Pousada Modelo', diaria: 390 }),
      estrutura('s6', -20, { fase: 'fechamento', hotel: 'Hotel Exemplo', diaria: 420, mudanca: 10 }),
    ],
    estrutura_imagens: [],
    roomings: [{
      servico_id: 's1',
      dados: {
        hotel: 'Hotel Exemplo', quantidade: 10, checkin: demoData(14), checkout: demoData(17), idadeChd: 6, comissao: 10,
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
    produtos: [
      { id: 'pr1', evento_id: 'e3', nome: 'Pacote completo', valor: 1800, faixas: [{ nome: 'Criança até 6 anos', valor: 0 }], descricao: 'Hospedagem, jantar e camiseta', pedir: { documentos: ['cpf'], itens: [DEMO_CAMISETA] } },
      { id: 'pr2', evento_id: 'e3', nome: 'Jantar de premiação', valor: 280, faixas: [], descricao: '', pedir: { documentos: [], itens: [] } },
    ],
    contatos: [
      demoContato('ct1', 'Pessoa Exemplo Um', -9, 'andamento', { grupo: 'VENDAS' }),
      demoContato('ct2', 'Pessoa Exemplo Oito', -4, 'retornar', { grupo: 'RH', observacao: 'Pediu para ligar na segunda' }),
      demoContato('ct3', 'Pessoa Exemplo Nove', -2, 'andamento', { tipo: 'Acompanhante', produto_id: 'pr2', atendido_por: 'Agente Exemplo' }),
      demoContato('ct4', 'Pessoa Exemplo Dez', -12, 'sem-retorno', { atendido_por: 'Agente Exemplo' }),
    ],
    vendas: [
      demoVenda('v1', 'Pessoa Exemplo Um', -8, 3600, [{ forma: 'pix', parcelas: 1, valor: 1600, comprovante: true }, { forma: 'cartao', parcelas: 4, valor: 2000, comprovante: false }],
        [demoPax('Pessoa Exemplo Um', 'M'), demoPax('Pessoa Exemplo Dois', 'G', 'Acompanhante')], { contato_id: 'ct1', grupo: 'VENDAS' }),
      demoVenda('v2', 'Pessoa Exemplo Quatro', -6, 1800, [{ forma: 'boleto', parcelas: 3, valor: 1800, comprovante: false }],
        [demoPax('Pessoa Exemplo Quatro', 'P')], { situacao: 'a-receber', grupo: 'RH' }),
      demoVenda('v3', 'Pessoa Exemplo Três', -3, 280, [{ forma: 'pix', parcelas: 1, valor: 280, comprovante: true }],
        [{ ...demoPax('Pessoa Exemplo Três', ''), itens: [] }], { produto_id: 'pr2', grupo: 'DIRETORIA' }),
    ],
    credenciamento: [
      demoCredenciado('cr1', 'PESSOA EXEMPLO UM', 'VENDAS', ['it1', 'it2'], { confirmado_em: agora }),
      demoCredenciado('cr2', 'PESSOA EXEMPLO DOIS', 'VENDAS', ['it1']),
      demoCredenciado('cr3', 'PESSOA EXEMPLO TRÊS', 'DIRETORIA'),
      demoCredenciado('cr4', 'PESSOA EXEMPLO QUATRO', 'RH'),
      demoCredenciado('cr5', 'PESSOA EXEMPLO CINCO', 'RH'),
    ],
    credenciamento_itens: [
      { id: 'it1', servico_id: 's9', nome: 'Crachá', opcao: '', quantidade: null },
      { id: 'it2', servico_id: 's9', nome: 'Camiseta', opcao: 'M', quantidade: 20 },
      { id: 'it3', servico_id: 's9', nome: 'Garrafinha', opcao: '', quantidade: 50 },
    ],
    credenciamento_entregas: [['cr1', 'it1'], ['cr1', 'it2'], ['cr2', 'it1']]
      .map(([pessoa_id, item_id]) => ({ pessoa_id, item_id, servico_id: 's9', entregue_em: agora })),
  };

  // O e3 é o modelo: os outros eventos recebem uma cópia de tudo o que
  // ele tem, com ids próprios, para nenhuma pasta abrir vazia.
  // "dias" = quanto as datas de viagem e hospedagem andam em cada cópia
  const modelo = JSON.stringify(Object.fromEntries(Object.entries(dados)
    .filter(([tabela]) => !['logado', 'agencias', 'perfis', 'convites', 'eventos'].includes(tabela))
    .map(([tabela, linhas]) => [tabela, linhas.filter((linha) => (linha.servico_id || linha.id) !== 's6')])));
  const andar = (data, dias) => {
    const [ano, mes, dia] = data.split('-').map(Number);
    return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
  };
  [['e1', -35], ['e2', -14], ['e4', 45], ['e5', 75], ['e6', 15]].forEach(([evento, dias]) => {
    const { agencia_id } = dados.eventos.find(({ id }) => id === evento);
    const copia = JSON.parse(modelo.replace(/"(s|ct|cr|it|pr|tt|tv|v|p)(\d+)"/g, `"$1$2-${evento}"`).replaceAll('"e3"', `"${evento}"`));
    Object.entries(copia).forEach(([tabela, linhas]) => {
      const viagem = ['malha_passageiros', 'transfer_veiculos', 'roomings', 'estruturas'].includes(tabela);
      const prontas = viagem
        ? JSON.parse(JSON.stringify(linhas).replace(/"(\d{4}-\d{2}-\d{2})"/g, (_, data) => `"${andar(data, dias)}"`))
        : linhas;
      // O e1 já tem a estrutura dele, no Fechamento
      const cabe = (linha) => evento !== 'e1' || !/^s[45]-/.test(linha.servico_id || linha.id || '');
      dados[tabela].push(...prontas.filter(cabe).map((linha) => ({ ...linha, agencia_id })));
    });
  });

  // Todo evento já nasce com estes tipos (participantes.sql)
  dados.eventos.forEach(({ id, agencia_id }) => ['Participante', 'Acompanhante', 'CHD'].forEach((nome) => {
    dados.evento_opcoes.push({ agencia_id, evento_id: id, campo: 'tipo', nome });
  }));

  // O que toda linha do banco tem. Sem agência escrita, é da Constela
  Object.entries(dados).filter(([tabela]) => !['logado', 'agencias'].includes(tabela)).forEach(([tabela, linhas]) => {
    dados[tabela] = linhas.map((linha, i) => ({
      id: `${tabela}-${i}`, criado_em: agora, atualizado_em: agora, ...linha, agencia_id: linha.agencia_id || 'constela',
    }));
  });
  return dados;
}


/* ------------------------------------------------------------
   5. LIGAR A DEMONSTRAÇÃO
   Com um projeto Supabase no config.js, nada disto acontece.
   ------------------------------------------------------------ */
const SEM_PROJETO = typeof SUPABASE_URL === 'undefined' || SUPABASE_URL.includes('SEU-PROJETO');

// O endereço deste arquivo muda a cada publicação (?v=...): com versão nova,
// os dados de exemplo recomeçam, mesmo em uma aba que já estava aberta
const VERSAO_DEMO = document.currentScript.src;

if (SEM_PROJETO && (!sessionStorage.getItem('constela:simulacao') || sessionStorage.getItem('constela:versao-demo') !== VERSAO_DEMO)) {
  sessionStorage.setItem('constela:versao-demo', VERSAO_DEMO);
  sessionStorage.setItem('constela:simulacao', JSON.stringify(demoDados()));
}

// Na tela de login: o e-mail já vem preenchido e qualquer senha entra
document.addEventListener('DOMContentLoaded', () => {
  const email = document.querySelector('#entrar-email');
  const aviso = document.querySelector('#login-mensagem');
  if (!SEM_PROJETO || !email) return;
  email.value = DEMO_EMAIL;
  if (!aviso.hidden) return;             // já há um aviso mais importante
  aviso.textContent = 'Demonstração: digite qualquer senha para entrar. Não use uma senha sua.';
  aviso.className = 'login__mensagem login__mensagem--info';
  aviso.hidden = false;
});
