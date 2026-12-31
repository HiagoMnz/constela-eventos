-- ============================================================
-- CONSTELA EVENTOS — Fotos fora do banco (Storage)
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do agencias.sql. No painel do Supabase,
-- abra "SQL Editor", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo: ele não apaga nenhuma foto.
--
-- O banco é feito para textos e números. As fotos vão para o
-- Storage, a área de arquivos do Supabase, em uma "caixa"
-- (bucket) fechada. O endereço de cada foto é:
--     agência / cartão da estrutura / foto.jpg
-- A primeira pasta diz de quem é a foto, e as regras abaixo só
-- deixam cada agência mexer na própria pasta.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.agencias') is null then
    raise exception 'Rode antes o arquivo agencias.sql. Nada foi alterado.';
  end if;
end;
$$;

-- A caixa: fechada (public = false), só JPG de até 2 MB.
-- O site já diminui a foto antes de enviar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estrutura-imagens', 'estrutura-imagens', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- AS REGRAS: ver, enviar e apagar, sempre na pasta da agência.
-- foldername(name) separa as pastas; [1] é a primeira.
-- Não há regra de "trocar" (update): foto nova é arquivo novo.
drop policy if exists "fotos: ver as da propria agencia" on storage.objects;
create policy "fotos: ver as da propria agencia" on storage.objects for select to authenticated
  using (bucket_id = 'estrutura-imagens'
    and (storage.foldername(name))[1] = (select public.minha_agencia())::text);

drop policy if exists "fotos: enviar para a propria agencia" on storage.objects;
create policy "fotos: enviar para a propria agencia" on storage.objects for insert to authenticated
  with check (bucket_id = 'estrutura-imagens'
    and (storage.foldername(name))[1] = (select public.minha_agencia())::text);

drop policy if exists "fotos: apagar as da propria agencia" on storage.objects;
create policy "fotos: apagar as da propria agencia" on storage.objects for delete to authenticated
  using (bucket_id = 'estrutura-imagens'
    and (storage.foldername(name))[1] = (select public.minha_agencia())::text);

commit;

-- O RESULTADO: deve aparecer "Tudo certo" e o número 3
select 'Tudo certo' as resultado, count(*) as regras_criadas
from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'fotos: %';
