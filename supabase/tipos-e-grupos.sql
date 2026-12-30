-- ============================================================
-- CONSTELA EVENTOS — Tipos e grupos de participantes, por evento
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do malha.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo sem medo: ele não apaga dados cadastrados,
-- e não mexe em nenhum passageiro da malha.
--
-- Cada evento tem a própria lista. Uma LINHA por opção:
--   evento 0190 | tipo  | Palestrante
--   evento 0190 | grupo | DIRETORIA
-- ============================================================


-- ------------------------------------------------------------
-- 1. TABELA
-- Apagar o evento apaga junto as opções dele (on delete cascade).
-- unique = o mesmo nome não entra duas vezes no mesmo evento.
-- ------------------------------------------------------------
create table if not exists public.evento_opcoes (
  id         uuid primary key default gen_random_uuid(),
  evento_id  uuid not null references public.eventos (id) on delete cascade,
  campo      text not null check (campo in ('tipo', 'grupo')),
  nome       text not null check (nome <> ''),
  criado_em  timestamptz not null default now(),
  unique (evento_id, campo, nome)
);


-- ------------------------------------------------------------
-- 2. REGRAS DE ACESSO (as mesmas da malha)
-- Só usuário ATIVO vê, cria, edita e apaga.
-- ------------------------------------------------------------
alter table public.evento_opcoes enable row level security;

drop policy if exists "ativos usam opcoes" on public.evento_opcoes;
create policy "ativos usam opcoes" on public.evento_opcoes
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());

revoke all on public.evento_opcoes from anon;
grant select, insert, update, delete on public.evento_opcoes to authenticated;


-- Avisa a API do Supabase que existe uma tabela nova
notify pgrst, 'reload schema';
