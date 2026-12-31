-- Testes do Registro de contatos e da Lista de vendas.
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
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000c1', '0777', 'C', 'JOGOS');
insert into servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'contatos', 'Contatos'),
  ('20000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-0000000000c1', 'vendas', 'Vendas');
insert into produtos (id, evento_id, nome, valor) values
  ('30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'Combo', 3000);
insert into contatos (id, servico_id, nome, produto_id) values
  ('40000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1', 'PESSOA', '30000000-0000-0000-0000-0000000000c1');
insert into vendas (servico_id, contato_id, nome, produto_id, valor, participantes, pagamentos) values
  ('20000000-0000-0000-0000-0000000000c2', '40000000-0000-0000-0000-0000000000c1', 'PESSOA', '30000000-0000-0000-0000-0000000000c1', 3000,
   '[{"nome":"PESSOA"}]', '[{"forma":"cartao","parcelas":10,"valor":3000}]');
select pg_temp.confere(true, 'cria produto, contato e venda sem mandar a agência');
select pg_temp.recusa($$insert into produtos (evento_id, nome) values ('10000000-0000-0000-0000-0000000000c1', 'Combo')$$, 'produto repetido no evento');
select pg_temp.recusa($$insert into servicos (evento_id, tipo, nome) values ('10000000-0000-0000-0000-0000000000c1', 'vendas', 'V')$$, 'segunda lista de vendas');
select pg_temp.recusa($$update vendas set participantes = '{}'$$, 'participantes fora do formato');
select pg_temp.recusa($$update contatos set situacao = 'x'$$, 'situação desconhecida');
select pg_temp.recusa($$delete from produtos$$, 'apagar produto em uso');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.confere((select count(*) = 0 from produtos) and (select count(*) = 0 from contatos)
  and (select count(*) = 0 from vendas), 'a agência B não vê nada disso');
select pg_temp.recusa($$insert into vendas (servico_id, nome) values ('20000000-0000-0000-0000-0000000000c2', 'X')$$, 'venda da B na lista da primeira');
select pg_temp.recusa($$insert into produtos (evento_id, nome) values ('10000000-0000-0000-0000-0000000000c1', 'X')$$, 'produto da B em evento da primeira');

set app.uid = '00000000-0000-0000-0000-000000000001';
delete from contatos;
select pg_temp.confere((select count(*) = 1 and bool_and(contato_id is null) from vendas), 'apagar o contato mantém a venda');
insert into contatos (servico_id, nome, produto_id) values
  ('20000000-0000-0000-0000-0000000000c1', 'OUTRA', '30000000-0000-0000-0000-0000000000c1');
delete from eventos where numero = '0777';
select pg_temp.confere((select count(*) = 0 from produtos) and (select count(*) = 0 from contatos)
  and (select count(*) = 0 from vendas), 'apagar o evento apaga tudo dele');

reset role; set role anon; set app.uid = '';
select pg_temp.recusa('select * from public.vendas', 'visitante ler vendas');
select pg_temp.recusa('select * from public.contatos', 'visitante ler contatos');
reset role;
