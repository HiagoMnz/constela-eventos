-- ============================================================
-- CONSTELA EVENTOS — Tipos de participante e o que pedir de cada um
-- ------------------------------------------------------------
-- COMO USAR: rode DEPOIS do contatos-vendas.sql. No painel do
-- Supabase, abra "SQL Editor", cole TODO este arquivo e clique
-- em "Run". Rode UMA vez: ele não apaga nada, mas rodar de novo
-- traria de volta um tipo padrão que alguém tenha excluído.
--
-- 1. Todo evento passa a ter três tipos: Participante,
--    Acompanhante e CHD (criança). Os que já existem recebem
--    agora; os novos recebem ao ser criados. Cada evento pode
--    acrescentar, renomear e excluir os seus.
-- 2. Renomear um tipo (ou grupo) muda junto os contatos e as
--    vendas do evento que o usam.
-- 3. Cada produto define o que pedir de cada participante:
--    documentos e itens, como o tamanho ou a cor da camiseta.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.vendas') is null then
    raise exception 'Rode antes o arquivo contatos-vendas.sql. Nada foi alterado.';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 1. OS TRÊS TIPOS
-- "not exists" compara sem maiúsculas: quem já tem
-- "ACOMPANHANTE" não ganha um "Acompanhante" repetido.
-- ------------------------------------------------------------
insert into public.evento_opcoes (evento_id, agencia_id, campo, nome)
select e.id, e.agencia_id, 'tipo', padrao.nome
from public.eventos e
cross join (values ('Participante'), ('Acompanhante'), ('CHD')) as padrao (nome)
where not exists (
  select 1 from public.evento_opcoes o
  where o.evento_id = e.id and o.campo = 'tipo' and lower(o.nome) = lower(padrao.nome)
);

create or replace function public.criar_tipos_padrao()
returns trigger
language plpgsql set search_path = public
as $$
begin
  insert into public.evento_opcoes (evento_id, agencia_id, campo, nome) values
    (new.id, new.agencia_id, 'tipo', 'Participante'),
    (new.id, new.agencia_id, 'tipo', 'Acompanhante'),
    (new.id, new.agencia_id, 'tipo', 'CHD');
  return new;
end;
$$;

drop trigger if exists ao_criar_evento on public.eventos;
create trigger ao_criar_evento after insert on public.eventos
  for each row execute function public.criar_tipos_padrao();


-- ------------------------------------------------------------
-- 2. RENOMEAR MUDA JUNTO
-- Contatos e vendas guardam o NOME do tipo. Na venda, o tipo
-- fica dentro da lista de participantes: refazemos a lista,
-- trocando só quem tinha o nome antigo.
-- ------------------------------------------------------------
create or replace function public.renomear_opcao()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.campo = 'grupo' then
    update public.contatos c set grupo = new.nome, atualizado_em = now()
    from public.servicos s where s.id = c.servico_id and s.evento_id = new.evento_id and c.grupo = old.nome;
    update public.vendas v set grupo = new.nome, atualizado_em = now()
    from public.servicos s where s.id = v.servico_id and s.evento_id = new.evento_id and v.grupo = old.nome;
    return new;
  end if;

  update public.contatos c set tipo = new.nome, atualizado_em = now()
  from public.servicos s where s.id = c.servico_id and s.evento_id = new.evento_id and c.tipo = old.nome;

  update public.vendas v
  set atualizado_em = now(),
      participantes = (
        select jsonb_agg(case when p.item ->> 'tipo' = old.nome
                              then p.item || jsonb_build_object('tipo', new.nome) else p.item end
                         order by p.posicao)
        from jsonb_array_elements(v.participantes) with ordinality as p (item, posicao))
  from public.servicos s
  where s.id = v.servico_id and s.evento_id = new.evento_id
    and v.participantes @> jsonb_build_array(jsonb_build_object('tipo', old.nome));
  return new;
end;
$$;

drop trigger if exists ao_renomear_opcao on public.evento_opcoes;
create trigger ao_renomear_opcao after update of nome on public.evento_opcoes
  for each row when (old.nome is distinct from new.nome)
  execute function public.renomear_opcao();

-- São funções internas: ninguém chama pelo site
revoke execute on function public.criar_tipos_padrao(), public.renomear_opcao() from public, anon, authenticated;


-- ------------------------------------------------------------
-- 3. O QUE CADA PRODUTO PEDE
--   { "documentos": ["cpf", "rg", "nascimento"],
--     "itens": [{ "id": "a1", "nome": "Tamanho da camiseta",
--                 "opcoes": ["P", "M", "G"] }] }
-- Item sem opções = resposta escrita. As respostas ficam em cada
-- participante da venda: itens [{ id, nome, valor }].
-- ------------------------------------------------------------
alter table public.produtos
  add column if not exists pedir jsonb not null default '{"documentos": [], "itens": []}'
    check (jsonb_typeof(pedir -> 'documentos') = 'array' and jsonb_typeof(pedir -> 'itens') = 'array');

commit;

-- Avisa a API do Supabase que a tabela mudou
notify pgrst, 'reload schema';

-- O RESULTADO: os dois números devem ser iguais
select 'Tudo certo' as resultado,
       (select count(*) from public.eventos) as eventos,
       (select count(distinct evento_id) from public.evento_opcoes where campo = 'tipo') as eventos_com_tipos;
