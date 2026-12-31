-- Testes da Lista de transfer.
-- Roda depois de testes/agencias.sql, que deixa a agência B criada.
create function pg_temp.confere(certo boolean, o_que text) returns void language plpgsql as $$
begin
  if certo is not true then raise exception 'FALHOU: %', o_que; end if;
  raise notice 'ok  %', o_que;
end $$;
create function pg_temp.recusa(comando text, o_que text) returns void language plpgsql as $$
begin
  begin execute comando; set constraints all immediate;
  exception when others then raise notice 'ok  % (%)', o_que, sqlerrm; return;
  end;
  raise exception 'FALHOU: % foi aceito', o_que;
end $$;

set role authenticated;
set app.uid = '00000000-0000-0000-0000-000000000001';
insert into eventos (id, numero, cliente, nome) values
  ('10000000-0000-0000-0000-0000000000d1', '0989', 'C', 'UM'), ('10000000-0000-0000-0000-0000000000d2', '0988', 'C', 'DOIS');
insert into servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', 'malha', 'M'),
  ('20000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d2', 'malha', 'M');
insert into transfer_tipos (id, servico_id, nome, lugares) values
  ('70000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000d1', 'Van', 15);
insert into transfer_veiculos (id, servico_id, sentido, tipo_id, nome) values
  ('80000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000d1', 'in', '70000000-0000-0000-0000-0000000000d1', 'Van 1');
insert into malha_passageiros (id, servico_id, sentido, nome, transfer_id) values
  ('90000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000d1', 'in', 'ANA', '80000000-0000-0000-0000-0000000000d1'),
  ('90000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-0000000000d1', 'out', 'ANA', null),
  ('90000000-0000-0000-0000-0000000000d3', '20000000-0000-0000-0000-0000000000d2', 'in', 'BIA', null);
select pg_temp.confere((select count(*) = 1 from malha_passageiros where transfer_id is not null), 'coloca a pessoa no veículo');
select pg_temp.recusa($$update malha_passageiros set transfer_id = '80000000-0000-0000-0000-0000000000d1' where id = '90000000-0000-0000-0000-0000000000d2'$$, 'saída em veículo de chegada');
select pg_temp.recusa($$update malha_passageiros set transfer_id = '80000000-0000-0000-0000-0000000000d1' where id = '90000000-0000-0000-0000-0000000000d3'$$, 'pessoa de outro evento no veículo');
select pg_temp.recusa($$insert into transfer_veiculos (servico_id, sentido, tipo_id, nome) values ('20000000-0000-0000-0000-0000000000d2', 'in', '70000000-0000-0000-0000-0000000000d1', 'X')$$, 'tipo de outro evento');
select pg_temp.recusa($$insert into transfer_tipos (servico_id, nome, lugares) values ('20000000-0000-0000-0000-0000000000d1', 'Van', 10)$$, 'tipo repetido');
select pg_temp.recusa($$insert into transfer_tipos (servico_id, nome, lugares) values ('20000000-0000-0000-0000-0000000000d1', 'Moto', 0)$$, 'tipo sem lugares');
select pg_temp.recusa($$delete from transfer_tipos where nome = 'Van'$$, 'apagar tipo em uso');
update malha_passageiros set sentido = 'out' where id = '90000000-0000-0000-0000-0000000000d1';
select pg_temp.confere((select transfer_id is null from malha_passageiros where id = '90000000-0000-0000-0000-0000000000d1'), 'trocar o sentido tira do veículo');
update malha_passageiros set sentido = 'in' where id = '90000000-0000-0000-0000-0000000000d1';
update malha_passageiros set transfer_id = '80000000-0000-0000-0000-0000000000d1' where id = '90000000-0000-0000-0000-0000000000d1';

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from transfer_tipos) and (select count(*) = 0 from transfer_veiculos), 'a agência B não vê nada disso');
select pg_temp.recusa($$insert into transfer_tipos (servico_id, nome, lugares) values ('20000000-0000-0000-0000-0000000000d1', 'X', 4)$$, 'tipo da B na lista da primeira');
reset role; set role anon; set app.uid = '';
select pg_temp.recusa($$select * from transfer_veiculos$$, 'visitante ler os veículos');

reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
delete from transfer_veiculos where nome = 'Van 1';
select pg_temp.confere((select count(*) = 2 and bool_and(transfer_id is null) from malha_passageiros where nome = 'ANA'), 'apagar o veículo não apaga as pessoas');
insert into transfer_veiculos (id, servico_id, sentido, tipo_id, nome) values
  ('80000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-0000000000d1', 'in', '70000000-0000-0000-0000-0000000000d1', 'Van 2');
update malha_passageiros set transfer_id = '80000000-0000-0000-0000-0000000000d2' where id = '90000000-0000-0000-0000-0000000000d1';
delete from eventos where numero in ('0989', '0988');
select pg_temp.confere((select count(*) = 0 from transfer_tipos) and (select count(*) = 0 from transfer_veiculos), 'apagar o evento leva o transfer junto');
reset role;
