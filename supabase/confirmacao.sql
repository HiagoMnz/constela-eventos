-- ============================================================
-- CONSTELA EVENTOS — Confirmação do credenciamento
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do credenciamento.sql. No painel do
-- Supabase, abra "SQL Editor", cole TODO este arquivo e clique em
-- "Run". Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- Substitui a assinatura: a equipe gera um QR Code, a pessoa lê no
-- celular dela, confere os dados e dá o OK. Ela não tem login.
-- Por isso:
--   - o QR Code leva um código sorteado, que vale 10 minutos;
--   - com ele, só dá para ver e confirmar AQUELA pessoa;
--   - depois do OK, o código não mostra mais dado nenhum;
--   - as tabelas continuam fechadas para quem não tem login.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.credenciamento') is null then
    raise exception 'Rode antes o arquivo credenciamento.sql. Nada foi alterado.';
  end if;
end;
$$;

-- Quando a pessoa deu o OK (vazio = ainda não deu)
alter table public.credenciamento add column if not exists confirmado_em timestamptz;


-- ------------------------------------------------------------
-- 1. OS CÓDIGOS
-- Um por pessoa: gerar outro cancela o anterior.
-- versao = o "atualizado_em" da pessoa quando o código foi gerado.
-- Se algo mudou depois, o código deixa de valer: ninguém confirma
-- dados diferentes dos que viu.
-- Ninguém lê esta tabela pelo site, só as funções da parte 3.
-- ------------------------------------------------------------
create table if not exists public.credenciamento_codigos (
  pessoa_id   uuid primary key references public.credenciamento (id) on delete cascade,
  agencia_id  uuid not null references public.agencias (id),
  codigo      uuid not null unique default gen_random_uuid(),
  versao      timestamptz not null,
  expira_em   timestamptz not null
);
create index if not exists credenciamento_codigos_por_agencia on public.credenciamento_codigos (agencia_id);
alter table public.credenciamento_codigos enable row level security;
revoke all on public.credenciamento_codigos from public, anon, authenticated;


-- ------------------------------------------------------------
-- 2. O OK É DA PESSOA
-- A equipe não consegue marcar a confirmação no lugar dela
-- (current_user só é diferente dentro da função da parte 3).
-- E se os dados, os itens ou a chegada mudarem depois do OK, ele é
-- desfeito: a pessoa confirma de novo o que vale agora.
-- ------------------------------------------------------------
create or replace function public.proteger_confirmacao()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.confirmado_em := null;
    return new;
  end if;
  if current_user in ('anon', 'authenticated') and new.confirmado_em is not null then
    new.confirmado_em := old.confirmado_em;
  end if;
  if (new.nome, new.cpf, new.nascimento, new.pegou) is distinct from (old.nome, old.cpf, old.nascimento, old.pegou)
     or new.chegou_em is null then
    new.confirmado_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists ao_mudar_confirmacao on public.credenciamento;
create trigger ao_mudar_confirmacao before insert or update on public.credenciamento
  for each row execute function public.proteger_confirmacao();


-- ------------------------------------------------------------
-- 3. AS FUNÇÕES QUE O SITE CHAMA
-- "security definer" = a função usa as permissões de quem a criou.
-- Por isso cada uma confere sozinha quem pode o quê.
-- ------------------------------------------------------------
-- Para a equipe (com login): cria o código do QR Code
create or replace function public.gerar_codigo_credenciamento(pessoa uuid)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  p public.credenciamento;
  novo uuid := gen_random_uuid();
begin
  select * into p from public.credenciamento where id = pessoa and agencia_id = public.minha_agencia();
  if p.id is null then
    raise exception 'Esta pessoa não está mais na lista.';
  end if;
  if p.chegou_em is null then
    raise exception 'Marque a chegada antes de gerar o QR Code.';
  end if;
  insert into public.credenciamento_codigos (pessoa_id, agencia_id, codigo, versao, expira_em)
  values (p.id, p.agencia_id, novo, p.atualizado_em, now() + interval '10 minutes')
  on conflict (pessoa_id) do update
    set codigo = excluded.codigo, versao = excluded.versao, expira_em = excluded.expira_em;
  return novo;
end;
$$;

/*
  Para a pessoa (sem login): o que aparece no celular dela.
  Vazio = código errado ou vencido. Quem já confirmou recebe só o
  aviso, sem os dados.
*/
create or replace function public.ver_codigo_credenciamento(codigo_lido uuid)
returns jsonb
language sql stable
security definer set search_path = public
as $$
  select jsonb_build_object(
      'confirmado', p.confirmado_em is not null,
      'evento', e.nome,
      'agencia', jsonb_build_object('nome', a.nome, 'logo', a.logo,
        'cor_principal', a.cor_principal, 'cor_destaque', a.cor_destaque))
    || case when p.confirmado_em is not null then '{}'::jsonb else jsonb_build_object(
      'nome', p.nome, 'cpf', p.cpf, 'nascimento', p.nascimento,
      'itens', (select coalesce(jsonb_agg(concat_ws(' ', i.nome, nullif(i.opcao, '')) order by i.criado_em), '[]'::jsonb)
                from public.credenciamento_itens i where i.id = any (p.pegou))) end
  from public.credenciamento_codigos c
  join public.credenciamento p on p.id = c.pessoa_id
  join public.servicos s on s.id = p.servico_id
  join public.eventos e on e.id = s.evento_id
  join public.agencias a on a.id = c.agencia_id and a.status = 'ativa'
  where c.codigo = codigo_lido and c.expira_em > now()
    and (p.confirmado_em is not null or p.atualizado_em = c.versao);
$$;

-- Para a pessoa: o OK. Devolve true se ficou confirmado
create or replace function public.confirmar_credenciamento(codigo_lido uuid)
returns boolean
language plpgsql
security definer set search_path = public
as $$
begin
  update public.credenciamento p set confirmado_em = now()
  from public.credenciamento_codigos c
  join public.agencias a on a.id = c.agencia_id and a.status = 'ativa'
  where p.id = c.pessoa_id and c.codigo = codigo_lido and c.expira_em > now()
    and p.confirmado_em is null and p.atualizado_em = c.versao;
  -- Tocar duas vezes no OK não é erro
  return found or coalesce((public.ver_codigo_credenciamento(codigo_lido) ->> 'confirmado')::boolean, false);
end;
$$;

revoke execute on function public.proteger_confirmacao(), public.gerar_codigo_credenciamento(uuid),
  public.ver_codigo_credenciamento(uuid), public.confirmar_credenciamento(uuid) from public, anon, authenticated;
grant execute on function public.gerar_codigo_credenciamento(uuid) to authenticated;
grant execute on function public.ver_codigo_credenciamento(uuid), public.confirmar_credenciamento(uuid) to anon, authenticated;

commit;

-- Avisa a API do Supabase que existem funções novas
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Tudo certo" e o número 3
select 'Tudo certo' as resultado, count(*) as funcoes_criadas
from pg_proc where pronamespace = 'public'::regnamespace
  and proname in ('gerar_codigo_credenciamento', 'ver_codigo_credenciamento', 'confirmar_credenciamento');
