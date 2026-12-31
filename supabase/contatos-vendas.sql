-- ============================================================
-- CONSTELA EVENTOS — Registro de contatos e Lista de vendas
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do agencias.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- Cria três tabelas:
--   produtos → o que cada EVENTO vende (ex.: Pacote completo)
--   contatos → quem procurou a equipe
--   vendas   → quem comprou
-- Todas já nascem com a etiqueta da agência (agencia_id), como
-- as outras: uma agência nunca vê os dados de outra.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null then
    raise exception 'Rode antes o arquivo agencias.sql. Nada foi alterado.';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 1. PRODUTOS
-- Apagar o evento apaga junto os produtos (on delete cascade).
-- unique = o mesmo nome não entra duas vezes no mesmo evento.
-- ------------------------------------------------------------
create table if not exists public.produtos (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null default public.minha_agencia() references public.agencias (id),
  evento_id   uuid not null,
  nome        text not null check (nome <> ''),
  valor       numeric(12, 2) check (valor >= 0),     -- preço de adulto; vazio = a definir
  -- Outros preços: [{ "nome": "Criança até 6 anos", "valor": 0 }, ...]
  faixas      jsonb not null default '[]' check (jsonb_typeof(faixas) = 'array'),
  descricao   text not null default '',
  criado_em   timestamptz not null default now(),
  unique (evento_id, nome),
  unique (id, agencia_id),
  foreign key (evento_id, agencia_id) references public.eventos (id, agencia_id) on delete cascade
);


-- ------------------------------------------------------------
-- 2. CONTATOS
-- servico_id = o cartão "Registro de contatos" do evento.
-- Só o nome é obrigatório. "Fechado" não fica gravado aqui:
-- o site descobre olhando se existe venda ligada ao contato.
-- Um produto em uso não pode ser apagado (deferrable: o banco
-- confere só no fim, para apagar o EVENTO inteiro funcionar).
-- ------------------------------------------------------------
create table if not exists public.contatos (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id      uuid not null,
  nome            text not null check (nome <> ''),
  data_contato    date,
  telefone        text not null default '',
  email           text not null default '',
  grupo           text not null default '',   -- ex.: a empresa
  tipo            text not null default '',   -- Participante, Acompanhante...
  produto_id      uuid,                       -- o produto de interesse
  atendido_por    text not null default '',
  situacao        text not null default 'andamento'
                  check (situacao in ('andamento', 'retornar', 'sem-retorno', 'sem-prosseguimento')),
  observacao      text not null default '',
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null,
  unique (id, agencia_id),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade,
  foreign key (produto_id, agencia_id) references public.produtos (id, agencia_id) deferrable
);


-- ------------------------------------------------------------
-- 3. VENDAS
-- nome = quem comprou. Uma venda pode ter vários participantes
-- (a pessoa compra para a família) e mais de um pagamento (parte
-- no Pix, parte no cartão). As duas listas ficam dentro da
-- própria venda, em JSON, e são gravadas junto com ela:
--   participantes [{ nome, tipo, faixa, cpf, rg, nascimento, itens }]
--   pagamentos    [{ forma, parcelas, valor, comprovante }]
-- contato_id = de qual contato ela veio. Apagar o contato NÃO
-- apaga a venda: ela só perde a ligação.
-- ------------------------------------------------------------
create table if not exists public.vendas (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id      uuid not null,
  contato_id      uuid,
  nome            text not null check (nome <> ''),
  grupo           text not null default '',            -- ex.: a empresa
  telefone        text not null default '',
  email           text not null default '',
  data_venda      date,
  produto_id      uuid,
  participantes   jsonb not null default '[]' check (jsonb_typeof(participantes) = 'array'),
  valor           numeric(12, 2) check (valor >= 0),   -- vazio = a definir; 0 = isento
  pagamentos      jsonb not null default '[]' check (jsonb_typeof(pagamentos) = 'array'),
  situacao        text not null default 'pago'
                  check (situacao in ('pago', 'a-receber', 'cancelado', 'reembolsado')),
  observacao      text not null default '',
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null,
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade,
  foreign key (produto_id, agencia_id) references public.produtos (id, agencia_id) deferrable,
  foreign key (contato_id, agencia_id) references public.contatos (id, agencia_id) on delete set null (contato_id)
);

-- Índices = "sumários" que deixam as buscas mais rápidas
create index if not exists contatos_por_servico on public.contatos (servico_id, id);
create index if not exists contatos_por_produto on public.contatos (produto_id);
create index if not exists vendas_por_servico on public.vendas (servico_id, id);
create index if not exists vendas_por_contato on public.vendas (contato_id);
create index if not exists vendas_por_produto on public.vendas (produto_id);
create index if not exists produtos_por_agencia on public.produtos (agencia_id);
create index if not exists contatos_por_agencia on public.contatos (agencia_id);
create index if not exists vendas_por_agencia on public.vendas (agencia_id);

-- Uma Lista de vendas por evento, mesmo se duas pessoas criarem
-- ao mesmo tempo
create unique index if not exists uma_lista_de_vendas on public.servicos (evento_id) where tipo = 'vendas';


-- ------------------------------------------------------------
-- 4. REGRAS DE ACESSO (a mesma das outras tabelas)
-- ------------------------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['produtos', 'contatos', 'vendas'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('drop policy if exists "so a propria agencia" on public.%I', tabela);
    execute format('create policy "so a propria agencia" on public.%I for all to authenticated
                    using (agencia_id = (select public.minha_agencia()))
                    with check (agencia_id = (select public.minha_agencia()))', tabela);
    execute format('revoke all on public.%I from anon, authenticated', tabela);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabela);
  end loop;
end;
$$;

commit;

-- Avisa a API do Supabase que existem tabelas novas
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Tudo certo" e o número 3
select 'Tudo certo' as resultado, count(*) as tabelas_criadas
from pg_tables where schemaname = 'public' and tablename in ('produtos', 'contatos', 'vendas');
