-- Testes dos tipos padrão. Roda depois do participantes.sql.
create function pg_temp.confere(certo boolean, o_que text) returns void language plpgsql as $$
begin
  if certo is not true then raise exception 'FALHOU: %', o_que; end if;
  raise notice 'ok  %', o_que;
end $$;

select pg_temp.confere(not exists (
  select 1 from eventos e where (select count(*) from evento_opcoes o where o.evento_id = e.id
    and o.campo = 'tipo' and o.nome in ('Participante', 'Acompanhante', 'CHD')) <> 3), 'os eventos antigos ganharam os três tipos');
select pg_temp.confere((select count(*) = 1 from evento_opcoes where nome = 'Convidado'), 'o tipo que já existia continua');
select pg_temp.confere(not exists (select 1 from evento_opcoes o join eventos e on e.id = o.evento_id
  where o.agencia_id <> e.agencia_id), 'cada tipo na agência do seu evento');

set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000b';
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000d1', '0888', 'C', 'NOVO');
select pg_temp.confere((select count(*) = 3 from evento_opcoes where evento_id = '10000000-0000-0000-0000-0000000000d1'),
  'evento novo de outra agência já nasce com os três');
insert into servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', 'contatos', 'C'),
  ('20000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d1', 'vendas', 'V');
insert into contatos (servico_id, nome, tipo) values ('20000000-0000-0000-0000-0000000000d1', 'A', 'CHD');
insert into vendas (servico_id, nome, participantes) values ('20000000-0000-0000-0000-0000000000d2', 'A',
  '[{"nome":"X","tipo":"Participante"},{"nome":"Y","tipo":"CHD","cpf":"1"}]');
update evento_opcoes set nome = 'Criança' where evento_id = '10000000-0000-0000-0000-0000000000d1' and nome = 'CHD';
select pg_temp.confere((select tipo = 'Criança' from contatos where servico_id = '20000000-0000-0000-0000-0000000000d1'), 'renomear muda o contato');
select pg_temp.confere((select participantes = '[{"nome":"X","tipo":"Participante"},{"nome":"Y","tipo":"Criança","cpf":"1"}]'::jsonb
  from vendas where servico_id = '20000000-0000-0000-0000-0000000000d2'), 'renomear muda só o participante certo da venda');
insert into produtos (evento_id, nome) values ('10000000-0000-0000-0000-0000000000d1', 'P');
select pg_temp.confere((select pedir = '{"documentos": [], "itens": []}'::jsonb from produtos where nome = 'P'), 'produto novo não pede nada');
do $$ begin
  update produtos set pedir = '{"documentos": "x", "itens": []}' where nome = 'P';
  raise exception 'FALHOU: aceitou pedir fora do formato';
exception when check_violation then raise notice 'ok  pedir fora do formato';
end $$;
delete from eventos where numero = '0888';
reset role;
