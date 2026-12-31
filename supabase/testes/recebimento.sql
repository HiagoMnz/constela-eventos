-- Testes do recebimento confirmado (à mão e pelo QR Code).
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
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000f2', '0996', 'C', 'FESTA');
insert into servicos (id, evento_id, tipo, nome) values ('20000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000f2', 'credenciamento', 'C');
insert into credenciamento (id, servico_id, nome, confirmado_em, confirmado_manual) values
  ('50000000-0000-0000-0000-0000000000f2', '20000000-0000-0000-0000-0000000000f2', 'ANA', now(), true),
  ('50000000-0000-0000-0000-0000000000f3', '20000000-0000-0000-0000-0000000000f2', 'BIA', null, false);
select pg_temp.confere((select bool_and(confirmado_em is null and not confirmado_manual) from credenciamento), 'ninguém nasce confirmado');

select pg_temp.recusa($$update credenciamento set confirmado_em = now(), chegou_em = now(), confirmado_motivo = ' ' where nome = 'BIA'$$, 'à mão sem motivo');
update credenciamento set confirmado_em = now(), chegou_em = now(), confirmado_motivo = 'Sem celular', confirmado_manual = false, confirmado_por = null where nome = 'BIA';
select pg_temp.confere((select confirmado_manual and confirmado_motivo = 'Sem celular' and confirmado_por = '00000000-0000-0000-0000-000000000001' from credenciamento where nome = 'BIA'), 'à mão: guarda quem da equipe, sem poder esconder');
update credenciamento set confirmado_manual = false, confirmado_por = null, confirmado_motivo = 'outro', confirmado_em = '2000-01-01' where nome = 'BIA';
select pg_temp.confere((select confirmado_manual and confirmado_motivo = 'Sem celular' and confirmado_por is not null and confirmado_em > '2020-01-01' from credenciamento where nome = 'BIA'), 'não dá para trocar o autor, o motivo nem o horário');
update credenciamento set confirmado_em = null where nome = 'BIA';
select pg_temp.confere((select confirmado_em is null and not confirmado_manual and confirmado_motivo = '' and confirmado_por is null and chegou_em is not null from credenciamento where nome = 'BIA'), 'desfazer mantém a chegada');

select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f2') as codigo \gset
set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.recusa($$select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f2')$$, 'a agência B gerar o código');
reset role; set role anon; set app.uid = '';
select pg_temp.recusa($$select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f2')$$, 'visitante gerar o código');
select pg_temp.confere(confirmar_credenciamento(:'codigo'), 'a pessoa confirma sem a chegada marcada');
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.confere((select confirmado_em is not null and chegou_em is not null and not confirmado_manual and confirmado_por is null from credenciamento where nome = 'ANA'), 'o OK dela marca a chegada e fica como dela');
update credenciamento set nome = 'ANA SILVA' where nome = 'ANA';
select pg_temp.confere((select confirmado_em is null from credenciamento where nome = 'ANA SILVA'), 'mudou o dado, precisa confirmar de novo');
delete from eventos where numero = '0996';
reset role;
