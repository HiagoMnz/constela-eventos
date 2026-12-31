-- ============================================================
-- CONSTELA EVENTOS — Recebimento confirmado
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do confirmacao.sql. No painel do
-- Supabase, abra "SQL Editor", cole TODO este arquivo e clique em
-- "Run". Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- O que muda:
--   - a equipe também pode confirmar na mão (ex.: a pessoa está sem
--     celular): precisa escrever o motivo, e fica registrado quem foi;
--   - o QR Code pode ser gerado antes de marcar a chegada: o OK da
--     pessoa já marca que ela chegou.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.credenciamento_codigos') is null then
    raise exception 'Rode antes o arquivo confirmacao.sql. Nada foi alterado.';
  end if;
end;
$$;

-- Vazio = a própria pessoa confirmou, pelo QR Code
alter table public.credenciamento add column if not exists confirmado_por uuid references public.perfis (id) on delete set null;
-- on delete set null apagaria a diferença: este campo a guarda
alter table public.credenciamento add column if not exists confirmado_manual boolean not null default false;
-- Por que não foi a pessoa que confirmou
alter table public.credenciamento add column if not exists confirmado_motivo text not null default '' check (length(confirmado_motivo) <= 200);


-- ------------------------------------------------------------
-- 1. QUEM CONFIRMOU
-- O banco preenche sozinho: uma confirmação feita pela equipe nunca
-- aparece como se fosse da pessoa. (current_user só é diferente de
-- "authenticated" dentro da função da parte 2, a do QR Code.)
-- ------------------------------------------------------------
create or replace function public.proteger_confirmacao()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.confirmado_em := null;
    new.confirmado_por := null;
    new.confirmado_manual := false;
    new.confirmado_motivo := '';
    return new;
  end if;
  if (new.nome, new.cpf, new.nascimento, new.pegou) is distinct from (old.nome, old.cpf, old.nascimento, old.pegou)
     or new.chegou_em is null then
    new.confirmado_em := null;
  end if;
  if new.confirmado_em is null then
    new.confirmado_por := null;
    new.confirmado_manual := false;
    new.confirmado_motivo := '';
  elsif old.confirmado_em is null then
    new.confirmado_em := now();
    new.confirmado_manual := current_user in ('anon', 'authenticated');
    new.confirmado_por := case when new.confirmado_manual then auth.uid() end;
    if not new.confirmado_manual then
      new.confirmado_motivo := '';
    elsif trim(new.confirmado_motivo) = '' then
      raise exception 'Escreva o motivo para confirmar manualmente.';
    end if;
  elsif current_user in ('anon', 'authenticated') then
    -- Já estava confirmado: ninguém troca o horário nem o autor nem o motivo
    new.confirmado_em := old.confirmado_em;
    new.confirmado_por := old.confirmado_por;
    new.confirmado_manual := old.confirmado_manual;
    new.confirmado_motivo := old.confirmado_motivo;
  end if;
  return new;
end;
$$;


-- ------------------------------------------------------------
-- 2. O QR CODE
-- ------------------------------------------------------------
-- Para a equipe (com login): não exige mais a chegada marcada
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
  insert into public.credenciamento_codigos (pessoa_id, agencia_id, codigo, versao, expira_em)
  values (p.id, p.agencia_id, novo, p.atualizado_em, now() + interval '10 minutes')
  on conflict (pessoa_id) do update
    set codigo = excluded.codigo, versao = excluded.versao, expira_em = excluded.expira_em;
  return novo;
end;
$$;

-- Para a pessoa: o OK também marca a chegada, se ainda não estava
create or replace function public.confirmar_credenciamento(codigo_lido uuid)
returns boolean
language plpgsql
security definer set search_path = public
as $$
begin
  update public.credenciamento p set confirmado_em = now(), chegou_em = coalesce(p.chegou_em, now())
  from public.credenciamento_codigos c
  join public.agencias a on a.id = c.agencia_id and a.status = 'ativa'
  where p.id = c.pessoa_id and c.codigo = codigo_lido and c.expira_em > now()
    and p.confirmado_em is null and p.atualizado_em = c.versao;
  -- Tocar duas vezes no OK não é erro
  return found or coalesce((public.ver_codigo_credenciamento(codigo_lido) ->> 'confirmado')::boolean, false);
end;
$$;

commit;

-- Avisa a API do Supabase que existem colunas novas
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Tudo certo" e o número 3
select 'Tudo certo' as resultado, count(*) as colunas_criadas
from information_schema.columns
where table_schema = 'public' and table_name = 'credenciamento' and column_name in ('confirmado_por', 'confirmado_manual', 'confirmado_motivo');
