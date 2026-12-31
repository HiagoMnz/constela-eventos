/* ============================================================
   CONSTELA EVENTOS — Juntar duas versões da mesma Rooming List
   ------------------------------------------------------------
   Quando duas pessoas editam a mesma rooming ao mesmo tempo,
   temos TRÊS versões:
     base  → como estava quando abrimos a página
     minha → com as minhas mudanças
     dela  → o que a outra pessoa gravou no banco

   A regra, para cada item (cada quarto, cada categoria, cada
   campo do hotel), é a mesma:
     - só EU mudei         → fica a minha
     - só ELA mudou        → fica a dela
     - as duas mudaram     → é um CONFLITO (alguém escolhe)

   Este arquivo só faz contas com os dados: não mexe na tela
   nem no banco.
   ============================================================ */

// Cópia independente: mexer na cópia não muda o original
function copiar(dados) {
  return JSON.parse(JSON.stringify(dados));
}

/*
  Os dois valores são iguais? Não dá para comparar os textos do
  JSON direto, porque o banco devolve as chaves em outra ordem.
  Por isso comparamos chave por chave.
*/
function saoIguais(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...chaves].every((chave) => saoIguais(a[chave], b[chave]));
}

/*
  Devolve { dados, conflitos }:
    dados     → a rooming com as mudanças das duas pessoas
    conflitos → nomes do que as duas mudaram de jeitos diferentes
  "ficarComMinha" decide os conflitos (true = minha; false = dela).
*/
function juntarRoomings(base, minha, dela, ficarComMinha) {
  const conflitos = [];

  // A regra explicada no topo. undefined = "não existe" (foi excluído)
  function escolher(b, m, d, nome) {
    if (saoIguais(m, d) || saoIguais(b, m)) return d;
    if (saoIguais(b, d)) return m;
    conflitos.push(nome);
    return ficarComMinha ? m : d;
  }

  // Listas em que cada item tem id: decide item por item
  function juntarLista(chave, nomeDoItem) {
    const achar = (dados, id) => dados[chave].find((item) => item.id === id);
    // A ordem da outra pessoa primeiro; os meus novos vão para o fim
    const ids = new Set([...dela[chave], ...minha[chave]].map((item) => item.id));
    return [...ids]
      .map((id) => {
        const m = achar(minha, id);
        const d = achar(dela, id);
        return escolher(achar(base, id), m, d, nomeDoItem(m || d));
      })
      .filter((item) => item !== undefined);
  }

  const nomes = {
    hotel: 'Nome do hotel',
    quantidade: 'Quantidade de quartos',
    checkin: 'Check-in padrão',
    checkout: 'Check-out padrão',
    idadeChd: 'Idade CHD',
    comissao: 'Comissão do hotel',
    taxas: 'Taxas',
  };

  const dados = {};
  new Set([...Object.keys(dela), ...Object.keys(minha)]).forEach((campo) => {
    if (campo === 'quartos' || campo === 'categorias') return;
    dados[campo] = escolher(base[campo], minha[campo], dela[campo], nomes[campo] || campo);
  });

  dados.categorias = juntarLista('categorias', (c) => `Categoria ${c.nome}`);
  dados.quartos = juntarLista('quartos', (q) => {
    const hospedes = q.hospedes.map((h) => h.nome).filter(Boolean).join(', ');
    return `Quarto de ${hospedes || 'hóspedes ainda sem nome'}`;
  });

  // Uma pessoa removeu a categoria e a outra pôs um quarto nela:
  // a categoria volta, senão o quarto ficaria sem tarifa.
  dados.quartos.forEach((quarto) => {
    if (dados.categorias.some((c) => c.id === quarto.categoriaId)) return;
    const categoria = [...minha.categorias, ...dela.categorias].find((c) => c.id === quarto.categoriaId);
    if (categoria) dados.categorias.push(categoria);
  });

  return { dados: copiar(dados), conflitos };
}
