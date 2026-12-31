-- ============================================================
-- CONSTELA EVENTOS — Imagens da Estrutura do evento
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do agencias.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo: ele não apaga imagens cadastradas.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- Cria uma tabela com as fotos das salas e dos quartos. Elas
-- ficam fora da tabela "estruturas" porque são pesadas: assim,
-- mudar um valor na estrutura não regrava todas as fotos.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null then
    raise exception 'Rode antes o arquivo agencias.sql. Nada foi alterado.';
  end if;
end;
$$;

-- arquivo = a foto em texto (base64). O site diminui a foto antes
-- de enviar; o limite aqui evita que entre um arquivo enorme.
-- Apagar o cartão da estrutura (ou o evento) apaga as fotos.
create table if not exists public.estrutura_imagens (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null default public.minha_agencia() references public.agencias (id),
  servico_id  uuid not null,
  arquivo     text not null
              check (arquivo like 'data:image/jpeg;base64,%' and length(arquivo) <= 2000000),
  criado_em   timestamptz not null default now(),
  foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade
);

create index if not exists imagens_por_servico on public.estrutura_imagens (servico_id);
create index if not exists imagens_por_agencia on public.estrutura_imagens (agencia_id);

-- REGRAS DE ACESSO: as mesmas das outras tabelas
alter table public.estrutura_imagens enable row level security;
drop policy if exists "so a propria agencia" on public.estrutura_imagens;
create policy "so a propria agencia" on public.estrutura_imagens for all to authenticated
  using (agencia_id = (select public.minha_agencia()))
  with check (agencia_id = (select public.minha_agencia()));
revoke all on public.estrutura_imagens from anon, authenticated;
grant select, insert, delete on public.estrutura_imagens to authenticated;

commit;

-- Avisa a API do Supabase que existe uma tabela nova
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Tudo certo" e o número 1
select 'Tudo certo' as resultado, count(*) as tabelas_criadas
from pg_tables where schemaname = 'public' and tablename = 'estrutura_imagens';
