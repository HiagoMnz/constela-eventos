-- Testes do Credenciamento.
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
  ('10000000-0000-0000-0000-0000000000e1', '0999', 'C', 'UM'), ('10000000-0000-0000-0000-0000000000e2', '0998', 'C', 'DOIS');
insert into servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1', 'credenciamento', 'C'),
  ('20000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-0000000000e2', 'credenciamento', 'C');
insert into credenciamento (id, servico_id, nome, cpf) values
  ('50000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1', 'ANA', '111.444.777-35'),
  ('50000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-0000000000e2', 'ANA', '111.444.777-35');
insert into credenciamento (servico_id, nome) values
  ('20000000-0000-0000-0000-0000000000e1', 'SEM CPF'), ('20000000-0000-0000-0000-0000000000e1', 'SEM CPF');
insert into credenciamento_itens (id, servico_id, nome, opcao, quantidade) values
  ('60000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1', 'Item', 'P', 10),
  ('60000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-0000000000e1', 'Item', 'M', null);
insert into credenciamento_entregas (pessoa_id, item_id, servico_id) values
  ('50000000-0000-0000-0000-0000000000e1', '60000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1');
select pg_temp.confere((select entregue_por = '00000000-0000-0000-0000-000000000001' from credenciamento_entregas), 'cadastra, entrega e guarda quem entregou');
select pg_temp.confere((select pegou = '{60000000-0000-0000-0000-0000000000e1}' from credenciamento where id = '50000000-0000-0000-0000-0000000000e1'), 'a entrega aparece na pessoa');
insert into credenciamento_entregas (pessoa_id, item_id, servico_id) values
  ('50000000-0000-0000-0000-0000000000e1', '60000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1'),
  ('50000000-0000-0000-0000-0000000000e1', '60000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-0000000000e1')
  on conflict (pessoa_id, item_id) do nothing;
select pg_temp.confere((select cardinality(pegou) = 2 from credenciamento where id = '50000000-0000-0000-0000-0000000000e1'), 'entregar tudo não repete o que já saiu');
delete from credenciamento_entregas where item_id = '60000000-0000-0000-0000-0000000000e2';
select pg_temp.confere((select pegou = '{60000000-0000-0000-0000-0000000000e1}' from credenciamento where id = '50000000-0000-0000-0000-0000000000e1'), 'desfazer tira da pessoa');
update credenciamento set atualizado_em = '2000-01-01', tipo = 'Participante' where nome = 'SEM CPF';
select pg_temp.confere((select bool_and(atualizado_em > now() - interval '1 minute') from credenciamento), 'o horário da mudança é o do banco');
update evento_opcoes set nome = 'Inscrito' where evento_id = '10000000-0000-0000-0000-0000000000e1' and nome = 'Participante';
select pg_temp.confere((select count(*) = 2 from credenciamento where tipo = 'Inscrito'), 'renomear o tipo muda a pessoa');
select pg_temp.recusa($$insert into credenciamento (servico_id, nome, cpf) values ('20000000-0000-0000-0000-0000000000e1', 'X', '111.444.777-35')$$, 'CPF repetido na lista');
select pg_temp.recusa($$insert into credenciamento_entregas (pessoa_id, item_id, servico_id) values ('50000000-0000-0000-0000-0000000000e1', '60000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1')$$, 'o mesmo item duas vezes para a pessoa');
select pg_temp.recusa($$insert into credenciamento_entregas (pessoa_id, item_id, servico_id) values ('50000000-0000-0000-0000-0000000000e2', '60000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-0000000000e2')$$, 'item de outro evento');
select pg_temp.recusa($$delete from credenciamento_itens where opcao = 'P'$$, 'apagar item já entregue');
select pg_temp.recusa($$insert into servicos (evento_id, tipo, nome) values ('10000000-0000-0000-0000-0000000000e1', 'credenciamento', 'C')$$, 'segundo credenciamento no evento');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from credenciamento) and (select count(*) = 0 from credenciamento_itens)
  and (select count(*) = 0 from credenciamento_entregas), 'a agência B não vê nada disso');
select pg_temp.recusa($$insert into credenciamento (servico_id, nome) values ('20000000-0000-0000-0000-0000000000e1', 'X')$$, 'pessoa da B na lista da primeira');
select pg_temp.recusa($$insert into credenciamento_itens (servico_id, nome) values ('20000000-0000-0000-0000-0000000000e1', 'X')$$, 'item da B na lista da primeira');

set app.uid = '00000000-0000-0000-0000-000000000001';
delete from credenciamento where id = '50000000-0000-0000-0000-0000000000e1';
select pg_temp.confere((select count(*) = 0 from credenciamento_entregas), 'apagar a pessoa devolve o item ao estoque');
insert into credenciamento_entregas (pessoa_id, item_id, servico_id)
  select id, '60000000-0000-0000-0000-0000000000e1', servico_id from credenciamento where nome = 'SEM CPF';
delete from eventos where numero in ('0999', '0998');
select pg_temp.confere((select count(*) = 0 from credenciamento) and (select count(*) = 0 from credenciamento_itens)
  and (select count(*) = 0 from credenciamento_entregas), 'apagar o evento apaga tudo dele');

reset role; set role anon; set app.uid = '';
select pg_temp.recusa('select * from public.credenciamento', 'visitante ler o credenciamento');
select pg_temp.recusa('select * from public.credenciamento_entregas', 'visitante ler as entregas');
reset role;
