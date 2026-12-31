-- Testes dos links das pastas.
-- Roda depois de testes/agencias.sql, que deixa a agência B criada.
create function pg_temp.confere(certo boolean, o_que text) returns void language plpgsql as $$
begin
  if certo is not true then raise exception 'FALHOU: %', o_que; end if;
  raise notice 'ok  %', o_que;
end $$;
create function pg_temp.recusa(comando text, o_que text) returns void language plpgsql as $$
begin
  begin execute comando;
  exception when others then raise notice 'ok  % (%)', o_que, sqlerrm; return;
  end;
  raise exception 'FALHOU: % foi aceito', o_que;
end $$;

set role authenticated;
set app.uid = '00000000-0000-0000-0000-000000000001';
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000f3', '0995', 'C', 'FESTA');
insert into servicos (evento_id, tipo, nome) values ('10000000-0000-0000-0000-0000000000f3', 'pasta', 'SEM LINK');
insert into servicos (evento_id, tipo, nome, link) values ('10000000-0000-0000-0000-0000000000f3', 'pasta', 'CONTRATOS', 'https://empresa.sharepoint.com/:f:/s/Eventos/Abc?e=1');
select pg_temp.confere((select link = '' from servicos where nome = 'SEM LINK'), 'pasta sem link continua valendo');
update servicos set link = 'https://drive.google.com/drive/folders/abc' where nome = 'SEM LINK';
select pg_temp.confere((select link like 'https://drive%' from servicos where nome = 'SEM LINK'), 'dá para pôr o link depois');
select pg_temp.recusa($$update servicos set link = 'javascript:alert(1)' where nome = 'CONTRATOS'$$, 'link javascript:');
select pg_temp.recusa($$update servicos set link = 'https://a.com' || chr(10) || 'x' where nome = 'CONTRATOS'$$, 'link com quebra de linha');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from servicos where nome in ('SEM LINK', 'CONTRATOS')), 'a agência B não vê os links');
reset role; set role anon; set app.uid = '';
select pg_temp.recusa($$select link from servicos$$, 'visitante ler os links');
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
delete from eventos where numero = '0995';
reset role;
