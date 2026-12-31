-- ============================================================
-- CONSTELA EVENTOS — Lista de transfer
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do agencias.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- Cria duas tabelas e uma coluna:
--   transfer_tipos     → os tipos de veículo do evento, com os lugares
--   transfer_veiculos  → cada veículo: que horas sai, motorista...
--   malha_passageiros.transfer_id → em qual veículo a pessoa vai
-- As pessoas, os voos e os horários continuam só na Malha Aérea:
-- a lista de transfer não guarda cópia deles.
-- As tabelas têm a etiqueta da agência (agencia_id): uma agência
-- nunca vê os dados de outra.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null or to_regclass('public.malha_passageiros') is null then
    raise exception 'Rode antes os arquivos malha.sql e agencias.sql. Nada foi alterado.';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 1. TIPOS DE VEÍCULO
-- servico_id = o cartão "Malha Aérea" do evento. Cada evento cria
-- os seus: nada vem pronto.
-- ------------------------------------------------------------
create table if not exists public.transfer_tipos (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id  uuid not null,
  nome        text not null check (nome <> ''),
  lugares     integer not null check (lugares between 1 and 999),   -- só passageiros
  criado_em   timestamptz not null default now(),
  unique (servico_id, nome),
  unique (id, servico_id),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade
);


-- ------------------------------------------------------------
-- 2. VEÍCULOS
-- Uma linha = uma viagem de um veículo, na chegada ('in') ou na
-- saída ('out'). Um tipo em uso não pode ser apagado (deferrable:
-- o banco confere só no fim, para apagar o EVENTO funcionar).
-- ------------------------------------------------------------
create table if not exists public.transfer_veiculos (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id      uuid not null,
  sentido         text not null check (sentido in ('in', 'out')),
  tipo_id         uuid not null,
  nome            text not null check (nome <> ''),   -- ex.: 'Van 1'
  data            date,
  horario         time,                               -- que horas o veículo sai
  ponto_encontro  text not null default '',
  motorista       text not null default '',
  telefone        text not null default '',
  placa           text not null default '',
  observacao      text not null default '',
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null,
  unique (id, servico_id, sentido),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade,
  foreign key (tipo_id, servico_id) references public.transfer_tipos (id, servico_id) deferrable
);

create index if not exists transfer_tipos_por_agencia on public.transfer_tipos (agencia_id);
create index if not exists transfer_veiculos_por_servico on public.transfer_veiculos (servico_id);
create index if not exists transfer_veiculos_por_tipo on public.transfer_veiculos (tipo_id);
create index if not exists transfer_veiculos_por_agencia on public.transfer_veiculos (agencia_id);


-- ------------------------------------------------------------
-- 3. QUEM VAI EM CADA VEÍCULO
-- Uma coluna na própria malha: assim ninguém fica em dois veículos
-- na mesma chegada (ou saída). A ligação exige veículo da mesma
-- malha e do mesmo sentido. Apagar o veículo não apaga a pessoa:
-- ela só volta a ficar sem veículo.
-- ------------------------------------------------------------
alter table public.malha_passageiros add column if not exists transfer_id uuid;

alter table public.malha_passageiros drop constraint if exists malha_no_veiculo;
alter table public.malha_passageiros add constraint malha_no_veiculo
  foreign key (transfer_id, servico_id, sentido)
  references public.transfer_veiculos (id, servico_id, sentido) on delete set null (transfer_id);

create index if not exists malha_por_transfer on public.malha_passageiros (transfer_id) where transfer_id is not null;

-- Trocou de chegada para saída (ou o contrário): sai do veículo
create or replace function public.soltar_do_transfer()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.transfer_id := null;
  return new;
end;
$$;

drop trigger if exists ao_trocar_sentido on public.malha_passageiros;
create trigger ao_trocar_sentido before update of sentido on public.malha_passageiros
  for each row when (old.sentido is distinct from new.sentido)
  execute function public.soltar_do_transfer();

-- É uma função interna: ninguém chama pelo site
revoke execute on function public.soltar_do_transfer() from public, anon, authenticated;


-- ------------------------------------------------------------
-- 4. REGRAS DE ACESSO (a mesma das outras tabelas)
-- ------------------------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['transfer_tipos', 'transfer_veiculos'] loop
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

-- O RESULTADO: deve aparecer "Tudo certo" e o número 2
select 'Tudo certo' as resultado, count(*) as tabelas_criadas
from pg_tables where schemaname = 'public' and tablename like 'transfer%';
