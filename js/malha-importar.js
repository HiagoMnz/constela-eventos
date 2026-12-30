/* ============================================================
   CONSTELA EVENTOS — Importar a planilha da Malha Aérea (.xlsx)
   ------------------------------------------------------------
   Lê a planilha no formato que a Constela já usa: uma aba para
   cada sentido e aeroporto (IN SDU, IN GIG, OUT SDU, OUT GIG),
   com os títulos Nome, Grupo, Tipo, Hotel, Cia, Voo, Origem ou
   Destino, Data, Horário... Abas sem esses títulos são ignoradas.

   Um arquivo .xlsx é um ZIP com arquivos XML dentro. Abrimos o
   ZIP com a biblioteca JSZip e lemos o XML com o DOMParser, que
   já vem no navegador. O arquivo NÃO sai do computador: só os
   passageiros vão para o banco, depois do botão Importar.

   O caminho dos dados:
     arquivo → abas com linhas e colunas (lerPlanilha)
             → passageiros (interpretarAbas)
             → comparação com a malha atual (compararComMalha)
             → resumo → botão Importar

   Este arquivo usa funções do malha.js, carregado antes dele.
   ============================================================ */


/* ------------------------------------------------------------
   1. ARQUIVO → ABAS
   ------------------------------------------------------------ */

// Todas as tags com esse nome ('*' = de qualquer "família" de XML)
function tags(elemento, nome) {
  return [...elemento.getElementsByTagNameNS('*', nome)];
}

// 'C12' → 2 (a coluna C é a terceira, e contamos a partir do 0)
function numeroDaColuna(referencia) {
  return [...referencia.replace(/\d/g, '')].reduce((n, letra) => n * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

// Junta os pedaços de texto de uma célula
function textoDe(elemento) {
  return tags(elemento, 't').map((t) => t.textContent).join('');
}

async function lerPlanilha(arquivo) {
  const zip = await JSZip.loadAsync(arquivo);
  const abrirXml = async (caminho) => {
    const item = zip.file(caminho);
    return item ? new DOMParser().parseFromString(await item.async('string'), 'application/xml') : null;
  };

  const livro = await abrirXml('xl/workbook.xml');
  const ligacoes = await abrirXml('xl/_rels/workbook.xml.rels');
  if (!livro || !ligacoes) throw new Error('Este arquivo não é uma planilha .xlsx.');

  // Os textos ficam numa lista à parte; as células guardam só a posição
  const xmlTextos = await abrirXml('xl/sharedStrings.xml');
  const textos = xmlTextos ? tags(xmlTextos, 'si').map(textoDe) : [];

  const caminhos = {};
  tags(ligacoes, 'Relationship').forEach((r) => {
    const alvo = r.getAttribute('Target');
    caminhos[r.getAttribute('Id')] = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
  });

  const abas = [];
  for (const aba of tags(livro, 'sheet')) {
    const id = [...aba.attributes].find((a) => a.localName === 'id').value;
    const xml = await abrirXml(caminhos[id]);
    if (!xml) continue;
    const linhas = tags(xml, 'row').map((row) => {
      const valores = [];
      tags(row, 'c').forEach((celula) => {
        valores[numeroDaColuna(celula.getAttribute('r'))] = lerCelula(celula, textos);
      });
      return { numero: Number(row.getAttribute('r')), valores };
    });
    abas.push({ nome: aba.getAttribute('name'), linhas });
  }
  return abas;
}

// Devolve texto, número (datas e horas também são números) ou ''
function lerCelula(celula, textos) {
  const tipo = celula.getAttribute('t');
  if (tipo === 'inlineStr') return textoDe(celula).trim();
  const valor = tags(celula, 'v')[0];
  if (!valor || tipo === 'e') return '';                 // vazia ou com erro (#N/D)
  if (tipo === 's') return textos[Number(valor.textContent)].trim();
  if (tipo === 'str') return valor.textContent.trim();
  return Number(valor.textContent);
}


/* ------------------------------------------------------------
   2. ABAS → PASSAGEIROS
   ------------------------------------------------------------ */

// Título da coluna (sem acento, minúsculo) → campo da malha
const TITULOS_MALHA = {
  nome: 'nome',
  grupo: 'grupo',
  tipo: 'tipo',
  hotel: 'hotel',
  cia: 'companhia',
  voo: 'voo',
  origem: 'cidade',
  destino: 'cidade',
  data: 'data',
  'horario de chegada': 'horario',
  'horario do voo': 'horario',
  'horario de saida do transfer': 'transfer',
  observacao: 'observacao',
};

function interpretarAbas(abas) {
  const passageiros = [];
  const lidas = [];
  const ignoradas = [];
  const problemas = [];

  abas.forEach((aba) => {
    // O cabeçalho é a linha que tem Nome, Voo e Origem ou Destino
    const titulos = (linha) => Array.from(linha.valores, normalizarTexto);
    const posicao = aba.linhas.slice(0, 20).findIndex((linha) => {
      const t = titulos(linha);
      return t.includes('nome') && t.includes('voo') && (t.includes('origem') || t.includes('destino'));
    });
    if (posicao === -1) {
      ignoradas.push(aba.nome);
      return;
    }

    const cabecalho = titulos(aba.linhas[posicao]);
    const sentido = cabecalho.includes('origem') ? 'in' : 'out';
    const aeroporto = (aba.nome.toUpperCase().match(/^(?:IN|OUT)\s+([A-Z]{3})$/) || [])[1] || '';
    let total = 0;

    aba.linhas.slice(posicao + 1).forEach((linha) => {
      const p = { ...PASSAGEIRO_VAZIO, sentido, aeroporto };
      cabecalho.forEach((titulo, coluna) => {
        const campo = TITULOS_MALHA[titulo];
        const valor = linha.valores[coluna] ?? '';
        if (!campo || valor === '') return;
        if (campo === 'data') p.data = lerDataPlanilha(valor);
        else if (campo === 'horario' || campo === 'transfer') p[campo] = lerHoraPlanilha(valor);
        else p[campo] = String(valor);
        if (p[campo] === null) problemas.push(`${aba.nome}, linha ${linha.numero}: não entendi "${valor}" em ${campo}.`);
      });
      if (!p.nome) return;
      passageiros.push(padronizarPassageiro(p));
      total++;
    });
    lidas.push({ nome: aba.nome, total });
  });

  return { passageiros, lidas, ignoradas, problemas };
}

/*
  O Excel guarda datas como "dias desde 30/12/1899" e horas como
  pedaços do dia (0,5 = meio-dia). Também aceitamos texto.
  Devolve null quando não entende.
*/
function lerDataPlanilha(valor) {
  if (typeof valor === 'number') {
    const data = new Date(Date.UTC(1899, 11, 30) + Math.floor(valor) * UM_DIA);
    return data.toISOString().slice(0, 10);
  }
  const [, dia, mes, ano] = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) || [];
  if (!ano || mes > 12 || dia > 31) return null;
  return `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
}

function lerHoraPlanilha(valor) {
  if (typeof valor === 'number') {
    const minutos = Math.round((valor % 1) * 24 * 60) % (24 * 60);
    return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
  }
  const [, hora, minuto] = valor.match(/^(\d{1,2})[:h](\d{2})/i) || [];
  if (!minuto || hora > 23 || minuto > 59) return null;
  return `${hora.padStart(2, '0')}:${minuto}`;
}


/* ------------------------------------------------------------
   3. COMPARAR COM A MALHA ATUAL
   Importar a versão nova da planilha não pode duplicar ninguém.
   Cada linha é ligada a um passageiro do mesmo sentido e nome:
     - tudo igual      → não mexe
     - algo diferente  → atualiza
     - não encontrado  → adiciona
   Célula vazia na planilha não apaga o que já está na malha, e
   quem está só na malha continua lá.
   ------------------------------------------------------------ */
const CAMPOS_MALHA = Object.keys(PASSAGEIRO_VAZIO);

function compararComMalha(importados, atuais) {
  const chave = (p) => `${p.sentido}|${chaveDoNome(p.nome)}`;
  const livres = new Map();       // chave → passageiros ainda sem par
  atuais.forEach((p) => {
    if (!livres.has(chave(p))) livres.set(chave(p), []);
    livres.get(chave(p)).push(p);
  });

  const juntar = (atual, novo) => {
    const junto = {};
    CAMPOS_MALHA.forEach((campo) => { junto[campo] = novo[campo] || atual[campo]; });
    return junto;
  };
  const igual = (atual, novo) => {
    const junto = juntar(atual, novo);
    return CAMPOS_MALHA.every((campo) => junto[campo] === atual[campo]);
  };

  // 1ª volta: os iguais (importa quando há dois com o mesmo nome)
  let iguais = 0;
  const restantes = importados.filter((novo) => {
    const candidatos = livres.get(chave(novo)) || [];
    const posicao = candidatos.findIndex((atual) => igual(atual, novo));
    if (posicao === -1) return true;
    candidatos.splice(posicao, 1);
    iguais++;
    return false;
  });

  // 2ª volta: o que mudou e o que é novo
  const novos = [];
  const mudancas = [];
  restantes.forEach((novo) => {
    const atual = (livres.get(chave(novo)) || []).shift();
    if (atual) mudancas.push({ atual, dados: juntar(atual, novo) });
    else novos.push(novo);
  });

  // Nomes repetidos no mesmo sentido: vale a pessoa conferir
  const vistos = new Set();
  const repetidos = new Set();
  importados.forEach((p) => {
    if (vistos.has(chave(p))) repetidos.add(p.nome);
    vistos.add(chave(p));
  });

  return { novos, mudancas, iguais, repetidos: [...repetidos] };
}


/* ------------------------------------------------------------
   4. A JANELA
   ------------------------------------------------------------ */
const janelaImportar = document.querySelector('#janela-importar');
const campoArquivo = document.querySelector('#importar-arquivo');
const resultadoImportar = document.querySelector('#importar-resultado');
const botaoConfirmar = document.querySelector('#botao-confirmar-importacao');
let importacao = null;      // o que será gravado: { novos, mudancas }

function abrirImportar() {
  importacao = null;
  campoArquivo.value = '';
  resultadoImportar.innerHTML = '';
  botaoConfirmar.disabled = true;
  janelaImportar.showModal();
}

document.querySelector('#botao-importar').addEventListener('click', abrirImportar);
document.querySelector('#botao-cancelar-importacao').addEventListener('click', () => janelaImportar.close());

campoArquivo.addEventListener('change', async () => {
  const arquivo = campoArquivo.files[0];
  importacao = null;
  botaoConfirmar.disabled = true;
  if (!arquivo) return;
  resultadoImportar.textContent = 'Lendo a planilha...';

  let leitura;
  try {
    leitura = interpretarAbas(await lerPlanilha(arquivo));
  } catch (falha) {
    console.error(falha);
    resultadoImportar.textContent = 'Não consegui abrir este arquivo. Ele precisa ser uma planilha .xlsx, sem senha.';
    return;
  }

  try {
    passageiros = await carregarMalha(servico.id);    // compara com o que há agora no banco
  } catch (falha) {
    resultadoImportar.textContent = falha.message;
    return;
  }
  mostrarTudo();
  if (campoArquivo.files[0] !== arquivo) return;      // trocaram o arquivo enquanto lia
  mostrarResumo(leitura);
});

function mostrarResumo({ passageiros: importados, lidas, ignoradas, problemas }) {
  resultadoImportar.innerHTML = '';
  if (importados.length === 0) {
    resultadoImportar.textContent = 'Não encontrei passageiros. Cada aba precisa ter os títulos Nome, Voo e Origem ou Destino.';
    return;
  }

  const comparacao = compararComMalha(importados, passageiros);
  const { novos, mudancas, iguais, repetidos } = comparacao;
  resultadoImportar.append(
    criar('p', 'importar__ok', `${novos.length} para adicionar · ${mudancas.length} para atualizar · ${iguais} sem mudança`),
    criar('p', '', `Abas lidas: ${lidas.map((a) => `${a.nome} (${a.total})`).join(', ')}.`),
  );
  if (ignoradas.length > 0) {
    resultadoImportar.appendChild(criar('p', '', `Abas ignoradas: ${ignoradas.join(', ')}.`));
  }

  const avisos = [
    ...repetidos.map((nome) => `${nome} aparece mais de uma vez no mesmo sentido.`),
    ...problemas,
  ];
  if (avisos.length > 0) {
    resultadoImportar.appendChild(criar('p', 'texto-alerta', 'Para conferir:'));
    const lista = criar('ul', 'importar__problemas');
    avisos.forEach((texto) => lista.appendChild(criar('li', '', texto)));
    resultadoImportar.appendChild(lista);
  }

  importacao = comparacao;
  botaoConfirmar.disabled = novos.length + mudancas.length === 0;
}

document.querySelector('#form-importar').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!importacao) return;
  botaoConfirmar.disabled = true;
  campoArquivo.disabled = true;
  avisar('salvando');
  try {
    await inserirNaMalha(servico.id, importacao.novos);
    // 20 de cada vez: rápido, sem sobrecarregar o banco
    for (let i = 0; i < importacao.mudancas.length; i += 20) {
      await Promise.all(importacao.mudancas.slice(i, i + 20)
        .map(({ atual, dados }) => atualizarNaMalha(atual, dados)));
    }
    avisar('salvo');
    janelaImportar.close();
    await recarregar();
  } catch (falha) {
    // O que já entrou fica. Escolher o arquivo de novo continua dali.
    importacao = null;
    resultadoImportar.textContent = `${falha.message} Parte da planilha pode ter entrado. `
      + 'Escolha o arquivo de novo para continuar: ninguém será duplicado.';
  } finally {
    campoArquivo.disabled = false;
    campoArquivo.value = '';
  }
});
