-- ============================================================
-- CONSTELA EVENTOS — Várias agências no mesmo sistema
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS de esquema.sql, estrutura.sql,
-- malha.sql e tipos-e-grupos.sql (nesta ordem). No painel do Supabase, abra "SQL Editor", cole
-- TODO este arquivo e clique em "Run".
--
-- ⚠️ Rode PRIMEIRO no banco de TESTE. No banco de verdade, só
--    depois de fazer uma cópia de segurança.
--
-- Pode rodar de novo sem medo: ele não apaga dados. E é "tudo
-- ou nada": se uma parte falhar, o banco desfaz as outras.
-- (begin no começo + commit no fim = uma TRANSAÇÃO.)
--
-- A IDEIA: cada dado ganha uma etiqueta (agencia_id) que diz de
-- qual agência ele é, e o banco só entrega a cada pessoa o que
-- tem a etiqueta da agência dela.
--
-- O que este arquivo faz:
--   1. Cria a tabela AGENCIAS (e a primeira: Constela Eventos)
--   2. Etiqueta os usuários e escolhe o DONO do sistema
--   3. Funções de permissão, agora por agência
--   4. Etiqueta eventos, serviços, roomings, estruturas e malha
--   5. Troca as regras de acesso (RLS)
--   6. Convites: o e-mail de quem pode entrar em cada agência
--   7. Funções do dono (criar e suspender agências)
--   8. Conferência final
--
-- PAPÉIS:
--   dono   → cadastra e suspende agências (perfis.dono = true)
--   admin  → cuida da equipe e da marca da SUA agência
--   agente → trabalha nos eventos da SUA agência
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. AGÊNCIAS
-- O logo fica guardado como texto (a imagem PNG ou JPG
-- "escrita" em base64). O site já a reduz antes de enviar.
-- Os "check" recusam valores fora do formato: isso importa
-- porque o site usa esses valores para montar as páginas.
-- Sem logo e sem cores = a aparência padrão da Constela.
-- ------------------------------------------------------------
create table if not exists public.agencias (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (length(btrim(nome)) between 1 and 60),
  email_contato  text not null default '' check (length(email_contato) <= 120),
  logo           text check (length(logo) <= 400000
                   and logo ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$'),
  cor_principal  text check (cor_principal ~ '^#[0-9A-Fa-f]{6}$'),
  cor_destaque   text check (cor_destaque ~ '^#[0-9A-Fa-f]{6}$'),
  sufixo_evento  text not null default '' check (sufixo_evento ~ '^[A-Z]{0,3}$'),  -- o "E" de 0190E
  status         text not null default 'ativa' check (status in ('ativa', 'suspensa')),
  criado_em      timestamptz not null default now()
);
alter table public.agencias enable row level security;

-- A primeira agência, com a aparência que o site já tem
insert into public.agencias (nome, email_contato, sufixo_evento)
select 'Constela Eventos', 'eventos@constela.com.br', 'E'
where not exists (select 1 from public.agencias);

-- Textos da página inicial (o mesmo trecho do textos.sql)
alter table public.agencias
  add column if not exists titulo_inicio text not null default 'Sistema de Eventos'
    check (length(btrim(titulo_inicio)) between 1 and 60),
  add column if not exists frase_inicio text not null default 'Planeje, organize e acompanhe seus eventos em um só lugar'
    check (length(frase_inicio) <= 120);
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'agencias' and column_name = 'slogan') then
    alter table public.agencias add column slogan text not null default '' check (length(slogan) <= 80);
    update public.agencias set slogan = 'Cada detalhe, uma estrela.'
    where id = (select id from public.agencias order by criado_em limit 1);
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 2. USUÁRIOS
-- Quem já tem conta vai para a primeira agência. Quem criar
-- conta depois, sem ter sido convidado, fica SEM agência
-- (agencia_id vazio) e não vê nada.
-- ------------------------------------------------------------
-- Só etiqueta os usuários na PRIMEIRA vez (quando a coluna nasce).
-- Rodando de novo, quem está sem agência continua sem agência.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'perfis' and column_name = 'agencia_id') then
    alter table public.perfis add column agencia_id uuid references public.agencias (id);
    alter table public.perfis add column dono boolean not null default false;
    update public.perfis set agencia_id = (select id from public.agencias order by criado_em limit 1);
  end if;
end;
$$;

create index if not exists perfis_por_agencia on public.perfis (agencia_id);

-- O DONO é o administrador ativo mais antigo (a conta principal)
update public.perfis set dono = true
where id = (select id from public.perfis
            where papel = 'admin' and status = 'ativo' order by criado_em limit 1)
  and not exists (select 1 from public.perfis where dono);


-- ------------------------------------------------------------
-- 3. FUNÇÕES DE PERMISSÃO
-- minha_agencia() é a peça principal: devolve a agência de quem
-- está logado, ou VAZIO se a pessoa não está ativa ou se a
-- agência está suspensa. Vazio nunca é igual a nada, então
-- nesses casos nenhuma linha aparece.
-- ------------------------------------------------------------
create or replace function public.minha_agencia()
returns uuid
language sql stable
security definer set search_path = public
as $$
  select p.agencia_id
  from public.perfis p join public.agencias a on a.id = p.agencia_id
  where p.id = auth.uid() and p.status = 'ativo' and a.status = 'ativa';
$$;

create or replace function public.usuario_ativo()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select public.minha_agencia() is not null;
$$;

-- Admin da PRÓPRIA agência (antes valia para o sistema todo)
create or replace function public.usuario_admin()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel = 'admin' and agencia_id = public.minha_agencia()
  );
$$;

create or replace function public.usuario_dono()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and dono and status = 'ativo'
  );
$$;

/*
  Proteção dos perfis (troca a do esquema.sql).
  current_user diz POR ONDE veio a mudança:
    'authenticated' → veio do site: vale a proteção
    outro           → SQL Editor ou uma função nossa: liberado
  Pelo site, ninguém muda de agência nem vira dono, e ninguém
  rebaixa ou bloqueia o dono do sistema.
*/
create or replace function public.proteger_perfil()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  new.id := old.id;
  new.email := old.email;
  new.criado_em := old.criado_em;
  new.agencia_id := old.agencia_id;
  new.dono := old.dono;

  if not public.usuario_admin() or new.id = auth.uid() or old.dono then
    new.papel := old.papel;
    new.status := old.status;
  end if;
  return new;
end;
$$;


-- ------------------------------------------------------------
-- 4. ETIQUETA NOS DADOS
-- Para cada tabela: cria a coluna, etiqueta o que já existe com
-- a primeira agência e deixa o banco preencher sozinho dali em
-- diante (default minha_agencia()). O site não precisa mandar.
-- ------------------------------------------------------------
do $$
declare
  tabela text;
  primeira uuid := (select id from public.agencias order by criado_em limit 1);
begin
  foreach tabela in array array['eventos', 'servicos', 'roomings', 'estruturas', 'malha_passageiros', 'evento_opcoes'] loop
    if to_regclass('public.' || tabela) is null then
      raise exception 'Falta a tabela %. Rode antes esquema.sql, estrutura.sql, malha.sql e tipos-e-grupos.sql.', tabela;
    end if;
    execute format('alter table public.%I add column if not exists agencia_id uuid references public.agencias (id)', tabela);
    execute format('update public.%I set agencia_id = %L where agencia_id is null', tabela, primeira);
    execute format('alter table public.%I alter column agencia_id set default public.minha_agencia()', tabela);
    execute format('alter table public.%I alter column agencia_id set not null', tabela);
    execute format('create index if not exists %I on public.%I (agencia_id)', tabela || '_por_agencia', tabela);
  end loop;
end;
$$;

/*
  O número do evento passa a ser único POR AGÊNCIA.
  E as ligações entre tabelas passam a conferir a agência: um
  serviço só pode entrar num evento da MESMA agência. Sem isso,
  quem soubesse o id de um evento de outra agência conseguiria
  pendurar um cartão nele.
*/
alter table public.eventos drop constraint if exists eventos_numero_key;

do $$
declare
  regra record;
begin
  for regra in
    select * from (values
      ('eventos',  'eventos_numero_por_agencia',  'unique (agencia_id, numero)'),
      ('eventos',  'eventos_id_e_agencia',        'unique (id, agencia_id)'),
      ('servicos', 'servicos_id_e_agencia',       'unique (id, agencia_id)'),
      ('servicos', 'servicos_mesma_agencia',
        'foreign key (evento_id, agencia_id) references public.eventos (id, agencia_id) on delete cascade'),
      ('roomings', 'roomings_mesma_agencia',
        'foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade'),
      ('estruturas', 'estruturas_mesma_agencia',
        'foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade'),
      ('malha_passageiros', 'malha_mesma_agencia',
        'foreign key (servico_id, agencia_id) references public.servicos (id, agencia_id) on delete cascade'),
      ('evento_opcoes', 'opcoes_mesma_agencia',
        'foreign key (evento_id, agencia_id) references public.eventos (id, agencia_id) on delete cascade')
    ) as r (tabela, nome, definicao)
  loop
    if not exists (select 1 from pg_constraint
                   where conname = regra.nome and conrelid = ('public.' || regra.tabela)::regclass) then
      execute format('alter table public.%I add constraint %I %s', regra.tabela, regra.nome, regra.definicao);
    end if;
  end loop;
end;
$$;


-- ------------------------------------------------------------
-- 5. REGRAS DE ACESSO (RLS)
-- Saem as regras antigas ("qualquer pessoa ativa") e entram as
-- novas ("só o que é da minha agência").
-- ------------------------------------------------------------
drop policy if exists "ativos usam eventos" on public.eventos;
drop policy if exists "ativos usam servicos" on public.servicos;
drop policy if exists "ativos usam roomings" on public.roomings;
drop policy if exists "ativos usam estruturas" on public.estruturas;
drop policy if exists "ativos usam malha" on public.malha_passageiros;
drop policy if exists "ativos usam opcoes" on public.evento_opcoes;

do $$
declare
  tabela text;
begin
  foreach tabela in array array['eventos', 'servicos', 'roomings', 'estruturas', 'malha_passageiros', 'evento_opcoes'] loop
    execute format('drop policy if exists "so a propria agencia" on public.%I', tabela);
    execute format('create policy "so a propria agencia" on public.%I for all to authenticated
                    using (agencia_id = (select public.minha_agencia()))
                    with check (agencia_id = (select public.minha_agencia()))', tabela);
  end loop;
end;
$$;

-- PERFIS: cada um vê o seu; o admin vê os da agência dele
drop policy if exists "ver o proprio perfil ou admin ve todos" on public.perfis;
drop policy if exists "editar o proprio perfil ou admin" on public.perfis;
drop policy if exists "ver o proprio perfil ou os da agencia" on public.perfis;
drop policy if exists "editar o proprio perfil ou os da agencia" on public.perfis;

create policy "ver o proprio perfil ou os da agencia" on public.perfis
  for select to authenticated
  using (id = auth.uid() or (public.usuario_admin() and agencia_id = public.minha_agencia()));

create policy "editar o proprio perfil ou os da agencia" on public.perfis
  for update to authenticated
  using (id = auth.uid() or (public.usuario_admin() and agencia_id = public.minha_agencia()));

-- AGÊNCIAS: cada um vê a sua; o admin edita a marca da sua
drop policy if exists "ver a propria agencia" on public.agencias;
drop policy if exists "admin edita a propria agencia" on public.agencias;

create policy "ver a propria agencia" on public.agencias
  for select to authenticated using (id = public.minha_agencia());

create policy "admin edita a propria agencia" on public.agencias
  for update to authenticated
  using (id = public.minha_agencia() and public.usuario_admin())
  with check (id = public.minha_agencia() and public.usuario_admin());

-- Só ESTAS colunas podem ser mudadas pelo site (a situação não)
revoke all on public.agencias from anon, authenticated;
grant select on public.agencias to authenticated;
grant update (nome, email_contato, logo, cor_principal, cor_destaque, sufixo_evento,
              titulo_inicio, slogan, frase_inicio)
  on public.agencias to authenticated;


-- ------------------------------------------------------------
-- 6. CONVITES
-- O admin cadastra o e-mail de quem vai entrar. Quando a pessoa
-- cria a conta com esse e-mail, o banco a liga à agência e apaga
-- o convite. Um e-mail só pode ter um convite no sistema todo,
-- porque no login único cada e-mail abre uma agência só.
-- ------------------------------------------------------------
create table if not exists public.convites (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null default public.minha_agencia() references public.agencias (id) on delete cascade,
  email       text not null unique check (email = lower(btrim(email)) and email like '%_@_%'),
  papel       text not null default 'agente' check (papel in ('admin', 'agente')),
  criado_em   timestamptz not null default now()
);
create index if not exists convites_por_agencia on public.convites (agencia_id);
alter table public.convites enable row level security;

drop policy if exists "admin cuida dos convites da agencia" on public.convites;
create policy "admin cuida dos convites da agencia" on public.convites
  for all to authenticated
  using (agencia_id = public.minha_agencia() and public.usuario_admin())
  with check (agencia_id = public.minha_agencia() and public.usuario_admin());

revoke all on public.convites from anon, authenticated;
grant select, insert, delete on public.convites to authenticated;

/*
  Liga uma conta ao convite dela.
  A pessoa PROVOU que é dona do e-mail? Só se o Supabase mandou
  o link de confirmação (confirmation_sent_at) e ela clicou
  (email_confirmed_at).
    provou     → entra ativa
    não provou → entra PENDENTE, e um administrador confere e
                 aprova (é o que acontece enquanto a confirmação
                 de e-mail estiver desligada no Supabase)
*/
create or replace function public.ligar_convite(pessoa uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  conta record;
  convite record;
begin
  select email, email_confirmed_at, confirmation_sent_at into conta from auth.users where id = pessoa;
  if conta.email_confirmed_at is null then return; end if;

  select * into convite from public.convites where email = lower(conta.email);
  if not found then return; end if;

  update public.perfis
  set agencia_id = convite.agencia_id,
      papel = convite.papel,
      status = case when conta.confirmation_sent_at is not null then 'ativo' else 'pendente' end
  where id = pessoa and agencia_id is null;

  if found then delete from public.convites where id = convite.id; end if;
end;
$$;

-- Conta nova (troca a função do esquema.sql)
create or replace function public.criar_perfil_do_novo_usuario()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  primeiro boolean;
begin
  select not exists (select 1 from public.perfis) into primeiro;

  insert into public.perfis (id, nome, email, papel, status, dono, agencia_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', ''),
    coalesce(new.email, ''),
    case when primeiro then 'admin' else 'agente' end,
    case when primeiro then 'ativo' else 'pendente' end,
    primeiro,
    case when primeiro then (select id from public.agencias order by criado_em limit 1) end
  );

  if not primeiro then perform public.ligar_convite(new.id); end if;
  return new;
end;
$$;

-- A pessoa clicou no link de confirmação do e-mail
create or replace function public.ao_confirmar_email()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.ligar_convite(new.id);
  return new;
end;
$$;

drop trigger if exists ao_confirmar_usuario on auth.users;
create trigger ao_confirmar_usuario
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.ao_confirmar_email();

-- Convite novo: recusa quem já tem agência; se a pessoa criou a
-- conta ANTES do convite, liga agora
create or replace function public.conferir_convite()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  pessoa uuid;
begin
  if tg_op = 'INSERT' and tg_when = 'BEFORE' then
    if exists (select 1 from public.perfis where lower(email) = new.email and agencia_id is not null) then
      raise exception 'Este e-mail já tem conta em uma agência.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  select id into pessoa from public.perfis where lower(email) = new.email and agencia_id is null;
  if found then perform public.ligar_convite(pessoa); end if;
  return new;
end;
$$;

drop trigger if exists antes_do_convite on public.convites;
create trigger antes_do_convite before insert on public.convites
  for each row execute function public.conferir_convite();
drop trigger if exists depois_do_convite on public.convites;
create trigger depois_do_convite after insert on public.convites
  for each row execute function public.conferir_convite();

-- Excluir usuário: agora só da PRÓPRIA agência, e nunca o dono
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
  if not exists (select 1 from public.perfis
                 where id = alvo and agencia_id = public.minha_agencia() and not dono) then
    raise exception 'Este usuário não pode ser excluído por aqui.';
  end if;
  delete from auth.users where id = alvo;
end;
$$;


-- ------------------------------------------------------------
-- 7. FUNÇÕES DO DONO
-- O dono vê nome, situação e administradores de cada agência.
-- Os EVENTOS das outras agências não aparecem para ele no site.
-- ------------------------------------------------------------
create or replace function public.listar_agencias()
returns table (id uuid, nome text, status text, criado_em timestamptz, minha boolean,
               usuarios bigint, administradores jsonb, convites jsonb)
language plpgsql stable
security definer set search_path = public
as $$
begin
  if not public.usuario_dono() then
    raise exception 'Somente o dono do sistema pode ver as agências.';
  end if;
  return query
    select a.id, a.nome, a.status, a.criado_em,
      a.id = (select p.agencia_id from public.perfis p where p.id = auth.uid()),
      (select count(*) from public.perfis p where p.agencia_id = a.id),
      (select coalesce(jsonb_agg(jsonb_build_object('nome', p.nome, 'email', p.email, 'status', p.status)
                                 order by p.criado_em), '[]'::jsonb)
         from public.perfis p where p.agencia_id = a.id and p.papel = 'admin'),
      (select coalesce(jsonb_agg(c.email order by c.criado_em), '[]'::jsonb)
         from public.convites c where c.agencia_id = a.id and c.papel = 'admin')
    from public.agencias a order by a.criado_em;
end;
$$;

/*
  Define um administrador de uma agência pelo e-mail:
    já é da agência → vira admin ativo (serve também para APROVAR
                      o primeiro administrador, se ele estiver pendente)
    ainda não tem conta → cria (ou atualiza) o convite de admin
*/
create or replace function public.definir_administrador(agencia uuid, email_admin text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  endereco text := lower(btrim(email_admin));
begin
  if not public.usuario_dono() then
    raise exception 'Somente o dono do sistema pode definir administradores.';
  end if;

  update public.perfis set papel = 'admin', status = 'ativo'
  where lower(email) = endereco and agencia_id = agencia;
  if found then return; end if;

  -- Já convidado como agente nesta agência: o convite vira de admin
  update public.convites set papel = 'admin' where email = endereco and agencia_id = agencia;
  if found then return; end if;

  insert into public.convites (agencia_id, email, papel) values (agencia, endereco, 'admin');
end;
$$;

create or replace function public.criar_agencia(nome_agencia text, email_admin text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  nova uuid;
begin
  if not public.usuario_dono() then
    raise exception 'Somente o dono do sistema pode criar agências.';
  end if;
  insert into public.agencias (nome) values (btrim(nome_agencia)) returning id into nova;
  perform public.definir_administrador(nova, email_admin);
  return nova;
end;
$$;

create or replace function public.mudar_situacao_agencia(agencia uuid, situacao text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.usuario_dono() then
    raise exception 'Somente o dono do sistema pode suspender agências.';
  end if;
  if agencia = (select agencia_id from public.perfis where id = auth.uid()) then
    raise exception 'Você não pode suspender a sua própria agência.';
  end if;
  update public.agencias set status = situacao where id = agencia;
end;
$$;

-- Quem pode CHAMAR cada função. As internas (convite, triggers)
-- ninguém chama pelo site.
revoke execute on function
  public.ligar_convite(uuid), public.criar_perfil_do_novo_usuario(), public.ao_confirmar_email(),
  public.conferir_convite()
  from public, anon, authenticated;
revoke execute on function
  public.minha_agencia(), public.usuario_ativo(), public.usuario_admin(), public.usuario_dono(),
  public.excluir_usuario(uuid), public.listar_agencias(), public.definir_administrador(uuid, text),
  public.criar_agencia(text, text), public.mudar_situacao_agencia(uuid, text)
  from public, anon;
grant execute on function
  public.minha_agencia(), public.usuario_ativo(), public.usuario_admin(), public.usuario_dono(),
  public.excluir_usuario(uuid), public.listar_agencias(), public.definir_administrador(uuid, text),
  public.criar_agencia(text, text), public.mudar_situacao_agencia(uuid, text)
  to authenticated;


-- ------------------------------------------------------------
-- 8. CONFERÊNCIA FINAL
-- Se existir alguma tabela sem etiqueta ou sem RLS, NADA do que
-- está acima é gravado, e a mensagem diz qual é a tabela.
-- ------------------------------------------------------------
do $$
declare
  problema text;
begin
  -- Regras somam permissões: UMA regra antiga esquecida já
  -- mostraria tudo. Por isso só podem existir as novas.
  select string_agg(tablename || ' ("' || policyname || '")', ', ') into problema
  from pg_policies
  where schemaname = 'public' and tablename not in ('perfis', 'agencias', 'convites')
    and policyname <> 'so a propria agencia';
  if problema is not null then
    raise exception 'Regra de acesso desconhecida em: %. Nada foi alterado.', problema;
  end if;

  select string_agg(c.relname, ', ') into problema
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'agencias'
    and (not c.relrowsecurity or not exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid and a.attname = 'agencia_id' and not a.attisdropped));
  if problema is not null then
    raise exception 'Tabela sem separação por agência: %. Nada foi alterado.', problema;
  end if;
end;
$$;

commit;

-- Avisa a API do Supabase que as tabelas mudaram
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Constela Eventos" e a conta principal
select a.nome as agencia,
       (select p.email from public.perfis p where p.dono) as dono_do_sistema,
       (select count(*) from public.perfis p where p.agencia_id = a.id) as usuarios,
       (select count(*) from public.eventos e where e.agencia_id = a.id) as eventos
from public.agencias a order by a.criado_em;
