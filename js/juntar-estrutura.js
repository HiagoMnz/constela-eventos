/* ============================================================
   CONSTELA EVENTOS — Juntar duas versões da mesma Estrutura
   ------------------------------------------------------------
   Mesma ideia do juntar-rooming.js (a explicação completa está
   lá): "base" é como estava, "minha" tem as minhas mudanças e
   "dela" é o que a outra pessoa gravou. Aqui a comparação desce
   até cada LINHA de cada bloco, então duas pessoas podem mexer
   em linhas diferentes da mesma tabela.

   Usa copiar() e saoIguais(), do juntar-rooming.js.
   ============================================================ */
function juntarEstruturas(base, minha, dela, ficarComMinha) {
  const conflitos = [];

  // undefined = "não existe" (foi excluído)
  function escolher(b, m, d, nome) {
    if (saoIguais(m, d) || saoIguais(b, m)) return d;
    if (saoIguais(b, d)) return m;
    conflitos.push(nome);
    return ficarComMinha ? m : d;
  }

  // Junta campo por campo, menos os que estão em "pular"
  function juntarCampos(b, m, d, pular, nomeDoCampo) {
    const juntos = {};
    new Set([...Object.keys(d), ...Object.keys(m)]).forEach((campo) => {
      if (!pular.includes(campo)) juntos[campo] = escolher(b[campo], m[campo], d[campo], nomeDoCampo(campo));
    });
    return juntos;
  }

  // Junta duas listas de itens com id. "juntarItem" decide cada um
  function juntarLista(b, m, d, juntarItem) {
    const achar = (lista, id) => lista.find((item) => item.id === id);
    const ids = new Set([...d, ...m].map((item) => item.id));
    return [...ids]
      .map((id) => juntarItem(achar(b, id), achar(m, id), achar(d, id)))
      .filter((item) => item !== undefined);
  }

  function juntarBloco(b, m, d) {
    // Se alguém criou ou excluiu o bloco inteiro, decide o bloco inteiro
    if (!b || !m || !d) return escolher(b, m, d, `Bloco ${(m || d).titulo}`);
    const bloco = juntarCampos(b, m, d, ['itens', 'imagens'], () => `Dados de ${m.titulo}`);
    bloco.itens = juntarLista(b.itens, m.itens, d.itens, (bi, mi, di) =>
      escolher(bi, mi, di, `${m.titulo}: ${(mi || di).descricao || 'linha sem descrição'}`));
    // As fotos também se juntam uma a uma (blocos antigos não têm a lista)
    if (b.imagens || m.imagens || d.imagens) {
      bloco.imagens = juntarLista(b.imagens || [], m.imagens || [], d.imagens || [], (bi, mi, di) =>
        escolher(bi, mi, di, `${m.titulo}: imagem ${(mi || di).legenda || 'sem legenda'}`));
    }
    return bloco;
  }

  const dados = juntarCampos(base, minha, dela, ['blocos', 'versoes'],
    (campo) => (campo === 'fase' ? 'Fase (proposta, estrutura ou fechamento)' : 'Dados gerais'));
  dados.blocos = juntarLista(base.blocos, minha.blocos, dela.blocos, juntarBloco);
  // As versões guardadas acompanham a fase escolhida
  dados.versoes = dados.fase === dela.fase ? dela.versoes : minha.versoes;

  // [...new Set()] tira nomes repetidos da pergunta
  return { dados: copiar(dados), conflitos: [...new Set(conflitos)] };
}
