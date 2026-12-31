-- Dados inventados, como se fossem de ANTES do agencias.sql
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'principal@exemplo.test', now(), '{"nome":"Principal"}');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000002', 'agente@exemplo.test', now(), '{"nome":"Agente"}');
-- desliga a proteção só para montar o cenário
alter table public.perfis disable trigger antes_de_alterar_perfil;
update public.perfis set status = 'ativo';
alter table public.perfis enable trigger antes_de_alterar_perfil;
insert into public.eventos (id, numero, cliente, nome) values
  ('10000000-0000-0000-0000-000000000001', '0190', 'CLIENTE A', 'EVENTO A'),
  ('10000000-0000-0000-0000-000000000002', '0191', 'CLIENTE A', 'EVENTO A2');
insert into public.servicos (id, evento_id, tipo, nome) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'rooming', 'Hotel');
insert into public.roomings (servico_id, dados) values ('20000000-0000-0000-0000-000000000001', '{"hotel":"Hotel"}');
insert into public.estruturas (servico_id, dados) values ('20000000-0000-0000-0000-000000000001', '{"fase":"proposta"}');
insert into public.malha_passageiros (servico_id, sentido, nome) values ('20000000-0000-0000-0000-000000000001', 'in', 'Pessoa');
insert into public.evento_opcoes (evento_id, campo, nome) values ('10000000-0000-0000-0000-000000000001', 'tipo', 'Convidado');
