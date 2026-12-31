-- ============================================================
-- CONSTELA EVENTOS — Textos da página inicial de cada agência
-- ------------------------------------------------------------
-- Só para o banco que rodou o agencias.sql ANTES de ele ter
-- estes textos. Em um banco novo, o agencias.sql já faz isto.
-- COMO USAR: no Supabase, abra "SQL Editor", cole TODO este
-- arquivo e clique em "Run". Pode rodar de novo: não apaga nada.
--
-- O título e a frase começam iguais para todas. O slogan de hoje
-- fica só na primeira agência (Constela); as outras começam sem.
-- Depois, cada administrador muda os seus em Configurações.
-- ============================================================

begin;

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

-- O administrador pode mudar os textos (a regra de acesso da
-- tabela já garante que são só os da própria agência)
grant update (titulo_inicio, slogan, frase_inicio) on public.agencias to authenticated;

commit;

-- Avisa a API do Supabase que a tabela mudou
notify pgrst, 'reload schema';

-- O RESULTADO: uma linha por agência
select nome as agencia, titulo_inicio as titulo, slogan, frase_inicio as frase
from public.agencias order by criado_em;
