-- Testes da separação por agências. Param no primeiro erro.
-- entrar(id) = "agir como esta pessoa", do jeito que o site age.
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
create function pg_temp.linhas(comando text) returns bigint language plpgsql as $$
declare n bigint; begin execute comando; get diagnostics n = row_count; return n; end $$;
create function pg_temp.visiveis() returns bigint language sql as $$
  select (select count(*) from public.eventos) + (select count(*) from public.servicos)
       + (select count(*) from public.roomings) + (select count(*) from public.estruturas)
       + (select count(*) from public.malha_passageiros) + (select count(*) from public.evento_opcoes) $$;
grant usage on schema public to authenticated, anon;
\set A '00000000-0000-0000-0000-000000000001'
\set AG '00000000-0000-0000-0000-000000000002'
\set B '00000000-0000-0000-0000-00000000000b'
\set B2 '00000000-0000-0000-0000-00000000000c'
\set X '00000000-0000-0000-0000-00000000000d'

select pg_temp.confere((select dono from perfis where id = :'A'), 'a conta principal virou dona do sistema');
select pg_temp.confere((select count(*) = 1 from perfis where dono), 'só existe um dono');

set role authenticated;
set app.uid = :'A';
select pg_temp.confere(pg_temp.visiveis() = 7, 'a primeira agência continua vendo todos os dados');
insert into servicos (evento_id, tipo, nome) values ('10000000-0000-0000-0000-000000000002', 'pasta', 'P');
select pg_temp.confere((select count(*) = 1 from servicos where nome = 'P'), 'grava sem mandar a agência, como o site atual');
select pg_temp.recusa($$insert into eventos (numero, cliente, nome) values ('0190', 'C', 'N')$$, 'número repetido na mesma agência');

-- O dono cria a agência B e o convite da primeira administradora
select criar_agencia('Agência B', ' Admin@B.test ') as b \gset
reset role;
insert into auth.users (id, email, email_confirmed_at) values (:'B', 'admin@b.test', now());
select pg_temp.confere((select agencia_id = :'b' and papel = 'admin' and status = 'pendente' from perfis where id = :'B'),
  'convidada sem confirmar o e-mail entra PENDENTE na agência certa');
set role authenticated;
set app.uid = :'B';
select pg_temp.confere(pg_temp.visiveis() = 0 and minha_agencia() is null, 'pendente não vê nada');
set app.uid = :'A';
select definir_administrador(:'b', 'admin@b.test');
set app.uid = :'B';
select pg_temp.confere(usuario_admin() and not usuario_dono(), 'o dono aprovou a administradora da B');

-- O que a B NÃO pode
select pg_temp.confere(pg_temp.visiveis() = 0, 'B não vê nenhum dado da primeira agência');
select pg_temp.confere((select count(*) = 1 from agencias), 'B só vê a própria agência');
select pg_temp.confere((select count(*) = 1 from perfis), 'B não vê usuários da primeira');
insert into eventos (id, numero, cliente, nome) values ('10000000-0000-0000-0000-0000000000bb', '0190', 'CB', 'EVENTO B');
select pg_temp.confere(true, 'B cria o próprio 0190');
select pg_temp.recusa($$insert into servicos (evento_id, tipo, nome) values ('10000000-0000-0000-0000-000000000001', 'pasta', 'X')$$, 'cartão da B em evento da primeira');
select pg_temp.recusa($$insert into evento_opcoes (evento_id, campo, nome) values ('10000000-0000-0000-0000-000000000001', 'tipo', 'X')$$, 'opção da B em evento da primeira');
select pg_temp.recusa($$insert into malha_passageiros (servico_id, sentido, nome) values ('20000000-0000-0000-0000-000000000001', 'in', 'X')$$, 'passageiro da B em malha da primeira');
select pg_temp.recusa(format('insert into eventos (numero, cliente, nome, agencia_id) values (''0999'', ''C'', ''N'', %L)', (select agencia_id from perfis limit 0)), 'evento sem agência');
select pg_temp.confere(pg_temp.linhas($$update eventos set nome = 'x' where cliente = 'CLIENTE A'$$) = 0, 'B não edita evento da primeira');
select pg_temp.confere(pg_temp.linhas($$delete from eventos where cliente = 'CLIENTE A'$$) = 0, 'B não apaga evento da primeira');
select pg_temp.recusa(format('select excluir_usuario(%L)', :'AG'), 'B excluir usuário da primeira');
select pg_temp.recusa(format('select excluir_usuario(%L)', :'A'), 'B excluir o dono');
select pg_temp.recusa('select * from listar_agencias()', 'B listar agências');
select pg_temp.recusa($$select criar_agencia('C', 'c@c.test')$$, 'B criar agência');
select pg_temp.recusa(format('select ligar_convite(%L)', :'B'), 'chamar função interna');
select pg_temp.recusa($$update agencias set status = 'suspensa'$$, 'B mudar a situação da agência');
update perfis set dono = true, agencia_id = null where id = :'B';
select pg_temp.confere((select not dono and agencia_id is not null from perfis where id = :'B'), 'B não vira dona nem troca de agência');

-- Marca
select pg_temp.confere((select slogan = '' from agencias), 'agência nova começa sem slogan');
update agencias set slogan = 'Slogan da B', titulo_inicio = 'Título da B', frase_inicio = '';
select pg_temp.recusa($$update agencias set titulo_inicio = ' '$$, 'título em branco');
update agencias set nome = 'Nova B', cor_principal = '#112233', sufixo_evento = 'EV', logo = 'data:image/png;base64,AAAA';
select pg_temp.confere((select nome = 'Nova B' and slogan = 'Slogan da B' from agencias), 'B muda a própria marca');
select pg_temp.recusa($$update agencias set logo = 'data:image/svg+xml;base64,AAAA'$$, 'logo em SVG');
select pg_temp.recusa($$update agencias set cor_principal = 'red;}'$$, 'cor fora do formato');

-- Convites
insert into convites (email) values ('equipe@b.test');
select pg_temp.recusa($$insert into convites (email) values ('agente@exemplo.test')$$, 'convidar quem já tem agência');
select pg_temp.recusa($$insert into convites (email) values ('equipe@b.test')$$, 'convite repetido');
reset role;
insert into auth.users (id, email, confirmation_sent_at) values (:'B2', 'Equipe@b.test', now());
select pg_temp.confere((select agencia_id is null and status = 'pendente' from perfis where id = :'B2'), 'antes de confirmar o e-mail, sem agência');
update auth.users set email_confirmed_at = now() where id = :'B2';
select pg_temp.confere((select agencia_id = :'b' and papel = 'agente' and status = 'ativo' from perfis where id = :'B2'), 'confirmou o e-mail: entra ativa');
select pg_temp.confere((select count(*) = 0 from convites), 'convite usado some');

-- Conta sem convite, convidada depois
insert into auth.users (id, email, email_confirmed_at) values (:'X', 'solta@x.test', now());
set role authenticated;
set app.uid = :'X';
select pg_temp.confere(pg_temp.visiveis() = 0 and (select count(*) = 0 from agencias), 'conta sem convite não vê nada');
set app.uid = :'AG';
select pg_temp.confere(pg_temp.visiveis() = 8, 'agente da primeira vê os dados dela');
select pg_temp.confere((select count(*) = 1 from perfis) and pg_temp.linhas($$update agencias set nome = 'x'$$) = 0, 'agente não administra');
select pg_temp.recusa($$insert into convites (email) values ('z@z.test')$$, 'agente convidar');
update perfis set papel = 'admin' where id = :'AG';
select pg_temp.confere((select papel = 'agente' from perfis where id = :'AG'), 'agente não se promove');
set app.uid = :'A';
insert into convites (email) values ('solta@x.test');
select pg_temp.confere((select status = 'pendente' and papel = 'agente' from perfis where id = :'X'), 'convite depois da conta também liga');
update perfis set status = 'ativo', papel = 'admin' where id = :'X';
set app.uid = :'X';
update perfis set status = 'bloqueado', papel = 'agente' where id = :'A';
select pg_temp.recusa(format('select excluir_usuario(%L)', :'A'), 'outro admin excluir o dono');
set app.uid = :'A';
select pg_temp.confere(usuario_dono() and usuario_admin(), 'outro admin não bloqueia nem rebaixa o dono');

-- Suspender
select pg_temp.recusa(format('select mudar_situacao_agencia(%L, ''suspensa'')', minha_agencia()), 'dono suspender a própria agência');
select mudar_situacao_agencia(:'b', 'suspensa');
set app.uid = :'B';
select pg_temp.confere(pg_temp.visiveis() = 0 and not usuario_ativo(), 'agência suspensa não vê nada');
set app.uid = :'A';
select mudar_situacao_agencia(:'b', 'ativa');
set app.uid = :'B';
select pg_temp.confere(pg_temp.visiveis() = 1, 'reativada, tudo volta');
set app.uid = :'A';
select pg_temp.confere((select count(*) = 2 from listar_agencias()), 'dono lista as agências');
select pg_temp.confere((select count(*) = 0 from eventos where cliente = 'CB'), 'dono não vê eventos da B');
select excluir_usuario(:'AG');

-- Visitante sem login
reset role; set role anon; set app.uid = '';
select pg_temp.recusa('select * from public.agencias', 'visitante ler agências');
select pg_temp.recusa('select * from public.convites', 'visitante ler convites');
select pg_temp.recusa('select * from public.eventos', 'visitante ler eventos');
reset role;
