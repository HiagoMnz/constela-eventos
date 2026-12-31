-- ============================================================
-- CONSTELA EVENTOS — Estrutura do Evento (tabela)
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do esquema.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Antes do agencias.sql, pode rodar de novo: ele não apaga dados cadastrados.
--
-- Funciona igual à tabela das rooming lists: uma linha por
-- estrutura, com todos os serviços dentro da coluna "dados".
-- O formato dos dados está explicado no topo de js/estrutura.js.
-- ============================================================

-- TRAVA: depois do agencias.sql, este arquivo não pode mais ser
-- rodado, porque ele traria de volta a regra antiga, que mostra
-- os dados de uma agência para as outras.
do $$
begin
  if to_regclass('public.agencias') is not null then
    raise exception 'O banco já está separado por agências: não rode este arquivo de novo. Nada foi alterado.';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 1. TABELA
-- servico_id = o cartão "Estrutura de Evento". Apagar o cartão
-- (ou o evento) apaga junto a estrutura (on delete cascade).
-- ------------------------------------------------------------
create table if not exists public.estruturas (
  servico_id      uuid primary key references public.servicos (id) on delete cascade,
  dados           jsonb not null,
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null
);


-- ------------------------------------------------------------
-- 2. REGRAS DE ACESSO (as mesmas das rooming lists)
-- Só usuário ATIVO vê, cria, edita e apaga.
-- ------------------------------------------------------------
alter table public.estruturas enable row level security;

drop policy if exists "ativos usam estruturas" on public.estruturas;
create policy "ativos usam estruturas" on public.estruturas
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());

revoke all on public.estruturas from anon;
grant select, insert, update, delete on public.estruturas to authenticated;


-- Avisa a API do Supabase que existe uma tabela nova
notify pgrst, 'reload schema';
