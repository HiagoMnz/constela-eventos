-- Testes das imagens da Estrutura. Roda depois de testes/agencias.sql.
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
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000d1', '0778', 'C', 'FOTOS');
insert into servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', 'estrutura', 'E');
insert into estrutura_imagens (servico_id, arquivo) values ('20000000-0000-0000-0000-0000000000d1', 'data:image/jpeg;base64,AAAA');
select pg_temp.confere((select count(*) = 1 from estrutura_imagens), 'guarda a foto sem mandar a agência');
select pg_temp.recusa($$insert into estrutura_imagens (servico_id, arquivo) values ('20000000-0000-0000-0000-0000000000d1', 'https://x/y.jpg')$$, 'arquivo que não é foto');
select pg_temp.recusa($$insert into estrutura_imagens (servico_id, arquivo) values ('20000000-0000-0000-0000-0000000000d1', 'data:image/jpeg;base64,' || repeat('A', 2000000))$$, 'foto grande demais');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from estrutura_imagens), 'a agência B não vê a foto');
select pg_temp.recusa($$insert into estrutura_imagens (servico_id, arquivo) values ('20000000-0000-0000-0000-0000000000d1', 'data:image/jpeg;base64,AAAA')$$, 'foto da B na estrutura da primeira');
delete from estrutura_imagens;

set app.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.confere((select count(*) = 1 from estrutura_imagens), 'a agência B não apaga a foto');
delete from eventos where numero = '0778';
select pg_temp.confere((select count(*) = 0 from estrutura_imagens), 'apagar o evento apaga as fotos');

reset role; set role anon; set app.uid = '';
select pg_temp.recusa('select * from public.estrutura_imagens', 'visitante ler fotos');
reset role;
