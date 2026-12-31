-- Testes das fotos no Storage. Roda depois de testes/agencias.sql.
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


-- Guarda o número de cada agência para montar os caminhos
select set_config('t.a', (select agencia_id::text from perfis where id = '00000000-0000-0000-0000-000000000001'), false);
select set_config('t.b', (select agencia_id::text from perfis where id = '00000000-0000-0000-0000-00000000000b'), false);
insert into storage.buckets (id, name) values ('outra-caixa', 'outra-caixa');

set role authenticated;
set app.uid = '00000000-0000-0000-0000-000000000001';
insert into storage.objects (bucket_id, name) values ('estrutura-imagens', current_setting('t.a') || '/s1/f1.jpg');
select pg_temp.confere((select count(*) = 1 from storage.objects), 'envia e vê a foto da própria agência');
select pg_temp.recusa($$insert into storage.objects (bucket_id, name) values ('estrutura-imagens', current_setting('t.b') || '/s1/f1.jpg')$$, 'enviar para a pasta de outra agência');
select pg_temp.recusa($$insert into storage.objects (bucket_id, name) values ('estrutura-imagens', 'solta.jpg')$$, 'foto fora de pasta');
select pg_temp.recusa($$insert into storage.objects (bucket_id, name) values ('outra-caixa', current_setting('t.a') || '/s1/f1.jpg')$$, 'usar outra caixa');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from storage.objects), 'a agência B não vê a foto');
delete from storage.objects;

set app.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.confere((select count(*) = 1 from storage.objects), 'a agência B não apaga a foto');
update storage.objects set name = current_setting('t.a') || '/s1/f2.jpg';
select pg_temp.confere((select count(*) = 1 from storage.objects where name like '%/f1.jpg'), 'foto não pode ser trocada');

reset role; set role anon; set app.uid = '';
select pg_temp.confere((select count(*) = 0 from storage.objects), 'visitante não vê fotos');
select pg_temp.recusa($$insert into storage.objects (bucket_id, name) values ('estrutura-imagens', current_setting('t.a') || '/s1/f3.jpg')$$, 'visitante enviar foto');

reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
delete from storage.objects;
select pg_temp.confere((select count(*) = 0 from storage.objects), 'a dona apaga a própria foto');
reset role;
select pg_temp.confere((select not public from storage.buckets where id = 'estrutura-imagens'), 'a caixa é fechada');
