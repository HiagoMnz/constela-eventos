-- ============================================================
-- CONSTELA EVENTOS — Links das pastas
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do agencias.sql. No painel do
-- Supabase, abra "SQL Editor", cole TODO este arquivo e clique em
-- "Run". Pode rodar de novo: ele não apaga dados cadastrados.
-- É "tudo ou nada": se uma parte falhar, nada é gravado.
--
-- O que muda: cada pasta do evento guarda o link da pasta de
-- verdade, no SharePoint ou no Google Drive. Os arquivos ficam
-- lá; aqui entra só o endereço. As pastas que já existem
-- continuam, sem link, até alguém colar o delas.
--
-- Quem pode ver e mudar o link: as mesmas regras (RLS) que já
-- valem para a tabela "servicos" (só a própria agência).
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null then
    raise exception 'Rode antes o arquivo agencias.sql. Nada foi alterado.';
  end if;
end;
$$;

-- Só aceita vazio ou https://: um "javascript:..." guardado aqui
-- rodaria código no navegador de quem clicasse
alter table public.servicos add column if not exists link text not null default ''
  check (link = '' or (link ~* '^https://[^[:space:]]+$' and length(link) <= 2000));

commit;

-- Avisa a API do Supabase que existe uma coluna nova
notify pgrst, 'reload schema';

-- O RESULTADO: deve aparecer "Tudo certo" e o número 1
select 'Tudo certo' as resultado, count(*) as colunas_criadas
from information_schema.columns
where table_schema = 'public' and table_name = 'servicos' and column_name = 'link';
