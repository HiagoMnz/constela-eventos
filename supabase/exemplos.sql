-- ============================================================
-- CONSTELA EVENTOS — Eventos de EXEMPLO (fictícios)
-- ------------------------------------------------------------
-- OPCIONAL: rode no "SQL Editor" DEPOIS do agencias.sql, se
-- quiser começar com alguns eventos para testar as telas.
-- "on conflict do nothing": se o número já existir, pula
-- (assim dá para rodar de novo sem duplicar).
-- ============================================================
insert into public.eventos (agencia_id, numero, cliente, nome, status, data)
select (select id from public.agencias order by criado_em limit 1), numero, cliente, nome, status, data::date
from (values
  ('0120', 'ASSOCIAÇÃO AURORA', 'JOGOS DA ASSOCIAÇÃO 2026',     'Fechamento', '2026-10-30'),
  ('0185', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS CENTRO-OESTE', 'Orçamento',  '2027-04-07'),
  ('0186', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS SUL',          'Orçamento',  '2027-04-21'),
  ('0187', 'ASSOCIAÇÃO AURORA', 'JOGOS REGIONAIS NORTE',        'Orçamento',  null),
  ('0188', 'GRUPO HORIZONTE',   'CONVENÇÃO DE VENDAS 2027',     'Orçamento',  null),
  ('0190', 'GRUPO HORIZONTE',   'PRÊMIO TALENTOS 2027',         'Pré-evento', '2027-02-24'),
  ('0191', 'INSTITUTO ÓRION',   'ENCONTRO DOS APOSENTADOS',     'Orçamento',  '2027-01-28'),
  ('0193', 'INSTITUTO ÓRION',   'HOSPEDAGEM BRASÍLIA 2027',     'Orçamento',  '2027-01-04')
) as exemplo (numero, cliente, nome, status, data)
on conflict (agencia_id, numero) do nothing;
