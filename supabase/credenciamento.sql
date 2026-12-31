-- ============================================================
-- CONSTELA EVENTOS — Credenciamento
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do participantes.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- Cria três tabelas:
--   credenciamento          → quem está para chegar, e quando chegou
--   credenciamento_itens    → o que o evento entrega, e quanto tem
--   credenciamento_entregas → quem pegou o quê
-- Todas com a etiqueta da agência (agencia_id): uma agência nunca
-- vê os dados de outra.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null or to_regclass('public.evento_opcoes') is null then
    raise exception 'Rode antes os arquivos agencias.sql e tipos-e-grupos.sql. Nada foi alterado.';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 1. PESSOAS
-- servico_id = o cartão "Credenciamento" do evento.
-- Só o nome é obrigatório. chegou_em vazio = ainda não chegou.
-- previstos = os tamanhos já combinados com a pessoa (ids dos itens).
-- pegou     = o que ela já levou. O banco preenche sozinho, a partir
--             das entregas (parte 4): a lista abre mais rápido.
-- ------------------------------------------------------------
create table if not exists public.credenciamento (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id      uuid not null,
  nome            text not null check (nome <> ''),
  cpf             text not null default '',
  nascimento      date,
  grupo           text not null default '',   -- ex.: a empresa
  tipo            text not null default '',   -- Participante, Acompanhante...
  observacao      text not null default '',
  previstos       uuid[] not null default '{}',
  pegou           uuid[] not null default '{}',
  chegou_em       timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null,
  unique (id, servico_id),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade
);

-- O mesmo CPF não entra duas vezes na lista (sem CPF, pode)
create unique index if not exists credenciamento_sem_cpf_repetido
  on public.credenciamento (servico_id, cpf) where cpf <> '';


-- ------------------------------------------------------------
-- 2. ITENS
-- Cada evento cria os seus. "opcao" separa os tamanhos: cada um
-- é uma linha, com a própria quantidade.
-- ------------------------------------------------------------
create table if not exists public.credenciamento_itens (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id  uuid not null,
  nome        text not null check (nome <> ''),
  opcao       text not null default '',
  quantidade  integer check (quantidade >= 0),      -- vazio = não controla o estoque
  criado_em   timestamptz not null default now(),
  unique (servico_id, nome, opcao),
  unique (id, servico_id),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade
);


-- ------------------------------------------------------------
-- 3. ENTREGAS
-- Uma linha = uma pessoa pegou um item. O que resta no estoque
-- não fica gravado: é a quantidade menos as entregas. Assim a
-- conta não erra, mesmo com várias pessoas atendendo.
-- servico_id nas duas ligações: a pessoa e o item têm que ser da
-- mesma lista. Um item já entregue não pode ser apagado
-- (deferrable: o banco confere só no fim, para apagar o EVENTO
-- inteiro funcionar).
-- ------------------------------------------------------------
create table if not exists public.credenciamento_entregas (
  pessoa_id     uuid not null,
  item_id       uuid not null,
  servico_id    uuid not null,
  agencia_id    uuid not null default public.minha_agencia() references public.agencias (id),
  entregue_em   timestamptz not null default now(),
  entregue_por  uuid default auth.uid() references public.perfis (id) on delete set null,
  primary key (pessoa_id, item_id),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade,
  foreign key (pessoa_id, servico_id) references public.credenciamento (id, servico_id) on delete cascade,
  foreign key (item_id, servico_id) references public.credenciamento_itens (id, servico_id) deferrable
);

-- Índices = "sumários" que deixam as buscas mais rápidas
create index if not exists credenciamento_por_servico on public.credenciamento (servico_id, id);
create index if not exists credenciamento_novidades on public.credenciamento (servico_id, atualizado_em);
create index if not exists credenciamento_por_agencia on public.credenciamento (agencia_id);
create index if not exists credenciamento_itens_por_agencia on public.credenciamento_itens (agencia_id);
create index if not exists credenciamento_entregas_por_servico on public.credenciamento_entregas (servico_id, pessoa_id, item_id);
create index if not exists credenciamento_entregas_por_item on public.credenciamento_entregas (item_id);
create index if not exists credenciamento_entregas_por_agencia on public.credenciamento_entregas (agencia_id);

-- Um Credenciamento por evento, mesmo se duas pessoas criarem
-- ao mesmo tempo
create unique index if not exists um_credenciamento on public.servicos (evento_id) where tipo = 'credenciamento';


-- ------------------------------------------------------------
-- 4. O QUE O BANCO FAZ SOZINHO
-- ------------------------------------------------------------
-- O horário da última mudança vem do relógio do banco, e não do
-- computador de cada balcão. É por ele que o site descobre o que
-- os outros marcaram.
create or replace function public.marcar_atualizacao()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists ao_mudar_credenciado on public.credenciamento;
create trigger ao_mudar_credenciado before update on public.credenciamento
  for each row execute function public.marcar_atualizacao();

-- Entregou ou desfez: atualiza o "pegou" da pessoa
create or replace function public.anotar_entrega()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.credenciamento set pegou = array_append(pegou, new.item_id) where id = new.pessoa_id;
  else
    update public.credenciamento set pegou = array_remove(pegou, old.item_id) where id = old.pessoa_id;
  end if;
  return null;
end;
$$;

drop trigger if exists ao_entregar on public.credenciamento_entregas;
create trigger ao_entregar after insert or delete on public.credenciamento_entregas
  for each row execute function public.anotar_entrega();

-- Renomear um tipo ou grupo do evento muda junto quem o usa aqui
create or replace function public.renomear_opcao_no_credenciamento()
returns trigger
language plpgsql set search_path = public
as $$
begin
  update public.credenciamento c
  set tipo  = case when new.campo = 'tipo'  and c.tipo  = old.nome then new.nome else c.tipo end,
      grupo = case when new.campo = 'grupo' and c.grupo = old.nome then new.nome else c.grupo end
  from public.servicos s
  where s.id = c.servico_id and s.evento_id = new.evento_id
    and ((new.campo = 'tipo' and c.tipo = old.nome) or (new.campo = 'grupo' and c.grupo = old.nome));
  return new;
end;
$$;

drop trigger if exists ao_renomear_no_credenciamento on public.evento_opcoes;
create trigger ao_renomear_no_credenciamento after update of nome on public.evento_opcoes
  for each row when (old.nome is distinct from new.nome)
  execute function public.renomear_opcao_no_credenciamento();

-- São funções internas: ninguém chama pelo site
revoke execute on function public.marcar_atualizacao(), public.anotar_entrega(),
  public.renomear_opcao_no_credenciamento() from public, anon, authenticated;


-- ------------------------------------------------------------
-- 5. REGRAS DE ACESSO (a mesma das outras tabelas)
-- ------------------------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['credenciamento', 'credenciamento_itens', 'credenciamento_entregas'] loop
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
from pg_tables where schemaname = 'public' and tablename like 'credenciamento%';
