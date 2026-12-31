-- ============================================================
-- CONSTELA EVENTOS — Banco de dados (Supabase / PostgreSQL)
-- ------------------------------------------------------------
-- COMO USAR: no painel do Supabase, abra "SQL Editor",
-- cole TODO este arquivo e clique em "Run". Antes do
-- agencias.sql, pode rodar de novo: ele não apaga dados.
--
-- O que este arquivo cria:
--   1. Tabela PERFIS     → quem pode entrar e com qual papel
--   2. Cadastro automático do perfil (e o 1º vira admin)
--   3. Funções de permissão (é admin? está ativo?)
--   4. Tabelas EVENTOS, SERVICOS e ROOMINGS
--   5. Regras de acesso (RLS) de cada tabela
--   6. Função para o admin EXCLUIR um usuário
--   7. Permissões das tabelas (GRANT)
--
-- Linhas que começam com "--" são comentários (o banco ignora).
--
-- PAPÉIS (permissões):
--   admin  → tudo + tela de Usuários (aprovar, bloquear...)
--   agente → cria e edita eventos, pastas e rooming lists
-- SITUAÇÃO do usuário (status):
--   pendente  → acabou de se cadastrar, espera aprovação
--   ativo     → pode usar o sistema
--   bloqueado → não entra mais (sem apagar o histórico)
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
-- 1. PERFIS
-- O Supabase já guarda e-mail e senha numa área própria
-- (auth.users), que não mexemos. Aqui guardamos o que é
-- NOSSO: nome, papel e situação. O "id" é o mesmo do usuário
-- no auth.users (references = ligação entre tabelas).
-- "on delete cascade": se o usuário for apagado, o perfil vai junto.
-- ------------------------------------------------------------
create table if not exists public.perfis (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null default '',
  email      text not null default '',
  papel      text not null default 'agente'   check (papel in ('admin', 'agente')),
  status     text not null default 'pendente' check (status in ('pendente', 'ativo', 'bloqueado')),
  criado_em  timestamptz not null default now()
);


-- ------------------------------------------------------------
-- 2. CADASTRO AUTOMÁTICO DO PERFIL
-- Uma TRIGGER é um "gatilho": uma função que o banco roda
-- sozinho quando algo acontece. Aqui: sempre que alguém cria
-- uma conta, já criamos o perfil dele como "pendente".
-- EXCEÇÃO: a PRIMEIRA pessoa a se cadastrar vira ADMIN ATIVO
-- (alguém precisa aprovar os outros!).
-- "security definer" = a função roda com permissão do dono
-- do banco (o usuário novo ainda não teria permissão).
-- ------------------------------------------------------------
create or replace function public.criar_perfil_do_novo_usuario()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  primeiro boolean;
begin
  select not exists (select 1 from public.perfis) into primeiro;

  insert into public.perfis (id, nome, email, papel, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', ''),   -- nome digitado no cadastro
    coalesce(new.email, ''),
    case when primeiro then 'admin' else 'agente' end,
    case when primeiro then 'ativo' else 'pendente' end
  );
  return new;
end;
$$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_do_novo_usuario();


-- ------------------------------------------------------------
-- 3. FUNÇÕES DE PERMISSÃO
-- auth.uid() = o id de QUEM está fazendo o pedido (logado).
-- Usamos essas funções nas regras de acesso (parte 5).
-- "stable" avisa o banco que o resultado não muda durante
-- um mesmo pedido (deixa mais rápido).
-- ------------------------------------------------------------
create or replace function public.usuario_ativo()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and status = 'ativo'
  );
$$;

create or replace function public.usuario_admin()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and status = 'ativo' and papel = 'admin'
  );
$$;

/*
  Proteção extra dos perfis (outra trigger):
  - quem NÃO é admin só pode mudar o próprio NOME
    (não pode se promover a admin nem se aprovar!)
  - o admin não pode mudar o PRÓPRIO papel/situação
    (para não se trancar para fora sem querer)
  - e-mail e id nunca mudam por aqui
*/
create or replace function public.proteger_perfil()
returns trigger
language plpgsql
as $$
begin
  new.id := old.id;
  new.email := old.email;
  new.criado_em := old.criado_em;

  if not public.usuario_admin() or new.id = auth.uid() then
    new.papel := old.papel;
    new.status := old.status;
  end if;
  return new;
end;
$$;

drop trigger if exists antes_de_alterar_perfil on public.perfis;
create trigger antes_de_alterar_perfil
  before update on public.perfis
  for each row execute function public.proteger_perfil();


-- ------------------------------------------------------------
-- 4. TABELAS DO SISTEMA
-- uuid = identificador único gerado pelo banco
--        (gen_random_uuid() cria um novo, ex.: 3f2a9c...)
-- "unique" no número: o banco NÃO deixa dois eventos 0190.
-- ------------------------------------------------------------
create table if not exists public.eventos (
  id             uuid primary key default gen_random_uuid(),
  numero         text not null unique,
  cliente        text not null,
  nome           text not null,
  status         text not null default 'Orçamento',
  data           date,                                   -- pode ficar vazia
  criado_em      timestamptz not null default now(),
  criado_por     uuid default auth.uid() references public.perfis (id) on delete set null
);

-- Os "cartões" de cada evento: pastas, rooming lists...
create table if not exists public.servicos (
  id         uuid primary key default gen_random_uuid(),
  evento_id  uuid not null references public.eventos (id) on delete cascade,
  tipo       text not null,                -- 'pasta', 'rooming', ...
  nome       text not null,
  criado_em  timestamptz not null default now()
);

/*
  ROOMING LISTS: guardamos a rooming inteira (hotel,
  categorias, quartos, hóspedes) numa coluna JSONB — o mesmo
  formato JSON que o site já usava no localStorage.
  JSONB = JSON guardado de um jeito que o banco entende e
  consegue pesquisar.
  Um evento apagado leva junto os serviços, e um serviço
  apagado leva junto a rooming (on delete cascade).
*/
create table if not exists public.roomings (
  servico_id      uuid primary key references public.servicos (id) on delete cascade,
  dados           jsonb not null,
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references public.perfis (id) on delete set null
);

-- Índice = "sumário" que deixa a busca por evento mais rápida
create index if not exists servicos_por_evento on public.servicos (evento_id);


-- ------------------------------------------------------------
-- 5. REGRAS DE ACESSO (RLS — Row Level Security)
-- Com RLS ligado, o banco NEGA tudo por padrão e só libera
-- o que uma "policy" (regra) permitir. É isso que protege os
-- dados: mesmo que alguém pegue a chave pública do site, sem
-- login de um usuário ATIVO não vê nada.
--   using (...)      → quais linhas a pessoa pode VER/MEXER
--   with check (...) → quais linhas ela pode GRAVAR
-- ------------------------------------------------------------
alter table public.perfis   enable row level security;
alter table public.eventos  enable row level security;
alter table public.servicos enable row level security;
alter table public.roomings enable row level security;

-- Apaga regras antigas (para o arquivo poder rodar de novo)
drop policy if exists "ver o proprio perfil ou admin ve todos" on public.perfis;
drop policy if exists "editar o proprio perfil ou admin" on public.perfis;
drop policy if exists "ativos usam eventos" on public.eventos;
drop policy if exists "ativos usam servicos" on public.servicos;
drop policy if exists "ativos usam roomings" on public.roomings;

-- PERFIS: cada um vê o seu; o admin vê todos
create policy "ver o proprio perfil ou admin ve todos" on public.perfis
  for select using (id = auth.uid() or public.usuario_admin());

-- PERFIS: cada um edita o seu (só o nome, pela trigger); admin edita todos
create policy "editar o proprio perfil ou admin" on public.perfis
  for update using (id = auth.uid() or public.usuario_admin());
-- (sem regra de insert/delete: perfis nascem pela trigger e
--  são apagados pela função da parte 6)

-- EVENTOS, SERVIÇOS e ROOMINGS: qualquer usuário ATIVO
-- (admin ou agente) pode ver, criar, editar e apagar.
-- "for all" = vale para select, insert, update e delete.
create policy "ativos usam eventos" on public.eventos
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());

create policy "ativos usam servicos" on public.servicos
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());

create policy "ativos usam roomings" on public.roomings
  for all using (public.usuario_ativo()) with check (public.usuario_ativo());


-- ------------------------------------------------------------
-- 6. EXCLUIR UM USUÁRIO (só admin)
-- O site não pode apagar contas direto (a área auth.users é
-- protegida). Esta função roda com permissão do dono do banco,
-- MAS antes confere se quem pediu é admin.
-- O site chama assim: banco.rpc('excluir_usuario', { alvo: id })
-- ------------------------------------------------------------
create or replace function public.excluir_usuario(alvo uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.usuario_admin() then
    raise exception 'Somente administradores podem excluir usuários.';
  end if;
  if alvo = auth.uid() then
    raise exception 'Você não pode excluir a sua própria conta.';
  end if;
  delete from auth.users where id = alvo;    -- o perfil vai junto (cascade)
end;
$$;

-- Ninguém de fora (sem login) pode chamar as funções
revoke execute on function public.excluir_usuario(uuid) from public, anon;
grant execute on function public.excluir_usuario(uuid) to authenticated;


-- ------------------------------------------------------------
-- 7. PERMISSÕES DAS TABELAS (GRANT)
-- São DUAS camadas de proteção, e as duas precisam liberar:
--   GRANT → "este tipo de usuário pode usar esta tabela?"
--   RLS   → "QUAIS LINHAS ele pode ver/mexer?" (parte 5)
-- Projetos novos do Supabase não dão GRANT automático, então
-- liberamos aqui só para quem fez LOGIN ("authenticated").
-- O visitante sem login ("anon") não recebe nada.
-- ------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, insert, update, delete on public.eventos  to authenticated;
grant select, insert, update, delete on public.servicos to authenticated;
grant select, insert, update, delete on public.roomings to authenticated;
-- Perfis: só ver e alterar (criar = trigger; apagar = função excluir_usuario)
grant select, update on public.perfis to authenticated;

revoke all on public.eventos, public.servicos, public.roomings, public.perfis from anon;

-- As funções de permissão usadas nas regras RLS
grant execute on function public.usuario_ativo() to authenticated;
grant execute on function public.usuario_admin() to authenticated;
