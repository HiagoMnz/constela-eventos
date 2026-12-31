-- Testes da confirmação do credenciamento.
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
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000f1', '0997', 'C', 'FESTA');
insert into servicos (id, evento_id, tipo, nome) values ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f1', 'credenciamento', 'C');
insert into credenciamento (id, servico_id, nome, cpf, nascimento, confirmado_em) values
  ('50000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f1', 'ANA', '111.444.777-35', '1990-01-02', now());
insert into credenciamento_itens (id, servico_id, nome, opcao) values ('60000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f1', 'Item', 'P');
select pg_temp.confere((select confirmado_em is null from credenciamento), 'a equipe não cria já confirmada');
select pg_temp.recusa($$select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1')$$, 'gerar código de quem não chegou');
update credenciamento set chegou_em = now();
insert into credenciamento_entregas (pessoa_id, item_id, servico_id) values
  ('50000000-0000-0000-0000-0000000000f1', '60000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f1');
update credenciamento set confirmado_em = now();
select pg_temp.confere((select confirmado_em is null from credenciamento), 'a equipe não confirma no lugar da pessoa');
select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1') as velho \gset
select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1') as codigo \gset
select pg_temp.recusa('select * from credenciamento_codigos', 'a equipe ler os códigos');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select pg_temp.recusa($$select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1')$$, 'a agência B gerar o código');

reset role; set role anon; set app.uid = '';
select pg_temp.recusa($$select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1')$$, 'visitante gerar o código');
select pg_temp.recusa('select * from public.credenciamento_codigos', 'visitante ler os códigos');
select pg_temp.recusa('select * from public.credenciamento', 'visitante ler o credenciamento');
select pg_temp.confere(ver_codigo_credenciamento(:'velho') is null, 'o código anterior não vale mais');
select pg_temp.confere(not confirmar_credenciamento(gen_random_uuid()), 'código inventado não confirma');
select pg_temp.confere((v ->> 'nome', v ->> 'cpf', v ->> 'nascimento', v -> 'itens', v ->> 'evento')
  = ('ANA', '111.444.777-35', '1990-01-02', '["Item P"]'::jsonb, 'FESTA'), 'a pessoa vê os dados dela')
  from ver_codigo_credenciamento(:'codigo') v;

-- Mudou um dado com o QR Code na tela
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
update credenciamento set nome = 'ANA SILVA';
reset role; set role anon; set app.uid = '';
select pg_temp.confere(ver_codigo_credenciamento(:'codigo') is null and not confirmar_credenciamento(:'codigo'), 'mudou a pessoa, o código perde a validade');

-- Vencido
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1') as codigo \gset
reset role; update credenciamento_codigos set expira_em = now() - interval '1 second'; set role anon; set app.uid = '';
select pg_temp.confere(ver_codigo_credenciamento(:'codigo') is null and not confirmar_credenciamento(:'codigo'), 'código vencido não vale');

-- O OK
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
select gerar_codigo_credenciamento('50000000-0000-0000-0000-0000000000f1') as codigo \gset
reset role; set role anon; set app.uid = '';
select pg_temp.confere(confirmar_credenciamento(:'codigo'), 'a pessoa confirma');
select pg_temp.confere(confirmar_credenciamento(:'codigo'), 'tocar duas vezes não é erro');
select pg_temp.confere(v ->> 'confirmado' = 'true' and not v ? 'cpf' and not v ? 'nome', 'depois do OK, sem dados na tela')
  from ver_codigo_credenciamento(:'codigo') v;
reset role; set role authenticated; set app.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.confere((select confirmado_em is not null from credenciamento), 'a equipe vê a confirmação');
update credenciamento set observacao = 'x';
select pg_temp.confere((select confirmado_em is not null from credenciamento), 'mudar a observação mantém o OK');
delete from credenciamento_entregas;
select pg_temp.confere((select confirmado_em is null from credenciamento), 'mudou o que pegou, precisa confirmar de novo');
delete from eventos where numero = '0997';
reset role;
select pg_temp.confere((select count(*) = 0 from credenciamento_codigos), 'apagar o evento apaga os códigos');
