-- ============================================================
-- CONSTELA EVENTOS — Malha Aérea (tabela de passageiros)
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do esquema.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Antes do agencias.sql, pode rodar de novo: ele não apaga dados cadastrados.
--
-- Uma LINHA por passageiro em cada sentido, igual à planilha:
-- quem chega e vai embora de avião tem duas linhas. Assim, duas
-- pessoas podem editar passageiros diferentes ao mesmo tempo.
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
-- servico_id = o cartão "Malha Aérea" do evento. Apagar o
-- cartão (ou o evento) apaga junto a malha (on delete cascade).
--
-- Só o nome e o sentido são obrigatórios: é comum o voo ou o
-- hotel ainda estarem "a confirmar".
-- Os horários são os LOCAIS de cada aeroporto, sem fuso.
-- ------------------------------------------------------------
create table if not exists public.malha_passageiros (
  id              uuid primary key default gen_random_uuid(),
  servico_id      uuid not null references public.servicos (id) on delete cascade,
  sentido         text not null check (sentido in ('in', 'out')),  -- chegada ou saída
  nome            text not null check (nome <> ''),
  grupo           text not null default '',   -- ex.: a empresa do passageiro
  tipo            text not null default '',   -- Atleta, Técnico, Acompanhante...
  hotel           text not null default '',   -- usado se ele não está na Rooming List
  companhia       text not null default '',
  voo             text not null default '',   -- com conexão: 'G3 1218/1028'
  cidade          text not null default '',   -- origem (chegada) ou destino (saída)
  aeroporto       text not null default '',   -- aeroporto da cidade do evento
  data            date,
  horario         time,
  transfer        time,                       -- saída do hotel (só na saída)
  observacao      text not null default '',
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null
);

-- Índice = "sumário" que deixa a busca pela malha mais rápida
create index if not exists malha_por_servico on public.malha_passageiros (servico_id, id);


-- ------------------------------------------------------------
-- 2. REGRAS DE ACESSO (as mesmas das rooming lists)
-- Só usuário ATIVO vê, cria, edita e apaga.
-- ------------------------------------------------------------
alter table public.malha_passageiros enable row level security;

drop policy if exists "ativos usam malha" on public.malha_passageiros;
create policy "ativos usam malha" on public.malha_passageiros
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());

revoke all on public.malha_passageiros from anon;
grant select, insert, update, delete on public.malha_passageiros to authenticated;


-- Avisa a API do Supabase que existe uma tabela nova
notify pgrst, 'reload schema';
