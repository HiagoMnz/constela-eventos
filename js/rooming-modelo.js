/* ============================================================
   CONSTELA EVENTOS — Baixar a planilha modelo da Rooming List
   ------------------------------------------------------------
   O botão "Baixar planilha modelo" entrega o Excel da Constela
   já preenchido com os dados DESTE hotel: evento, hotel, datas
   padrão e as categorias (que viram a lista da coluna Categoria).

   Como o JavaScript mexe num Excel?
   Um .xlsx é um ZIP com vários arquivos XML dentro. Então:
     1. abrimos o ZIP (biblioteca JSZip, em js/vendor)
     2. trocamos o conteúdo de algumas células no XML
     3. fechamos o ZIP e baixamos
   As cores, o logo e as listas ficam como estão no modelo.

   Usa MODELO_ROOMING_BASE64 (modelo-rooming-base64.js) e
   rooming, evento, OCUPACOES e DISPOSICOES_CAMAS (rooming.js).
   ============================================================ */

// As abas do modelo, na ordem em que aparecem no Excel
const ABA_ROOMING = 'xl/worksheets/sheet1.xml';
const ABA_COMO_PREENCHER = 'xl/worksheets/sheet2.xml';
const ABA_USO_INTERNO = 'xl/worksheets/sheet3.xml';
const PASTA_DE_TRABALHO = 'xl/workbook.xml';      // nomes das abas e das listas

const XML_DO_EXCEL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PRIMEIRA_LINHA_DAS_LISTAS = 4;              // na aba "Uso interno"


/* ------------------------------------------------------------
   1. ESCREVER NAS CÉLULAS
   No XML, uma célula de texto é assim:
     <c r="C4" s="5" t="inlineStr"><is><t>Hotel Tal</t></is></c>
   r = endereço, s = estilo (cor, borda...), t = tipo.
   Usamos textContent, que protege sozinho letras especiais
   como & e <.
   ------------------------------------------------------------ */
function escreverTexto(celula, texto) {
  const doc = celula.ownerDocument;
  const t = doc.createElementNS(XML_DO_EXCEL, 't');
  t.textContent = texto;
  const is = doc.createElementNS(XML_DO_EXCEL, 'is');
  is.appendChild(t);
  celula.setAttribute('t', 'inlineStr');
  celula.replaceChildren(is);
}

/*
  Para o Excel, uma data é um NÚMERO: quantos dias se passaram
  desde 30/12/1899. O estilo da célula é que mostra dd/mm/aaaa.
*/
function escreverData(celula, data) {
  const [ano, mes, dia] = data.split('-').map(Number);
  const v = celula.ownerDocument.createElementNS(XML_DO_EXCEL, 'v');
  v.textContent = Math.round((Date.UTC(ano, mes - 1, dia) - Date.UTC(1899, 11, 30)) / UM_DIA);
  celula.setAttribute('t', 'n');
  celula.replaceChildren(v);
}

function buscarCelula(aba, endereco) {
  return aba.querySelector(`c[r="${endereco}"]`);
}


/* ------------------------------------------------------------
   2. PREENCHER CADA ABA
   ------------------------------------------------------------ */
function preencherCabecalho(aba) {
  escreverTexto(buscarCelula(aba, 'C3'), evento.nome || '');
  escreverTexto(buscarCelula(aba, 'C4'), rooming.hotel || '');
  if (rooming.checkin) escreverData(buscarCelula(aba, 'F3'), rooming.checkin);
  if (rooming.checkout) escreverData(buscarCelula(aba, 'F4'), rooming.checkout);
}

// Os exemplos da aba "Como preencher" usam as categorias do hotel
function preencherExemplos(aba, categorias) {
  escreverTexto(buscarCelula(aba, 'B14'), categorias[0]);
  escreverTexto(buscarCelula(aba, 'B15'), categorias[1] || categorias[0]);
  escreverTexto(buscarCelula(aba, 'B16'), categorias[0]);
}

/*
  A aba "Uso interno" guarda as listas que aparecem nas células
  (Categoria, Tipo e Camas). Refazemos as linhas dela com os
  dados do site: assim as listas nunca ficam diferentes daqui.
  As instruções que havia embaixo saem, porque o site já fez
  o que elas pediam.
*/
function preencherListas(aba, listas) {
  const estilos = listas.map(({ coluna }) =>
    buscarCelula(aba, coluna + PRIMEIRA_LINHA_DAS_LISTAS).getAttribute('s'));
  const numeroDaLinha = (endereco) => Number(endereco.match(/\d+/)[0]);

  // Tira as linhas antigas e as células mescladas delas
  aba.querySelectorAll('row').forEach((linha) => {
    if (Number(linha.getAttribute('r')) >= PRIMEIRA_LINHA_DAS_LISTAS) linha.remove();
  });
  aba.querySelectorAll('mergeCell').forEach((mescla) => {
    if (numeroDaLinha(mescla.getAttribute('ref')) >= PRIMEIRA_LINHA_DAS_LISTAS) mescla.remove();
  });
  const mescladas = aba.querySelector('mergeCells');
  if (mescladas) mescladas.setAttribute('count', mescladas.children.length);

  // Escreve uma linha para cada posição da lista mais comprida
  const dados = aba.querySelector('sheetData');
  const total = Math.max(...listas.map((l) => l.itens.length));
  for (let i = 0; i < total; i++) {
    const numero = PRIMEIRA_LINHA_DAS_LISTAS + i;
    const linha = aba.createElementNS(XML_DO_EXCEL, 'row');
    linha.setAttribute('r', numero);
    listas.forEach(({ coluna, itens }, n) => {
      if (i >= itens.length) return;
      const celula = aba.createElementNS(XML_DO_EXCEL, 'c');
      celula.setAttribute('r', coluna + numero);
      celula.setAttribute('s', estilos[n]);
      escreverTexto(celula, itens[i]);
      linha.appendChild(celula);
    });
    dados.appendChild(linha);
  }
}

/*
  Na pasta de trabalho: diz ao Excel onde cada lista começa e
  termina, e oculta a aba "Uso interno" (o cliente não precisa
  dela; a lista continua funcionando com a aba oculta).
*/
function ajustarPastaDeTrabalho(pasta, listas) {
  listas.forEach(({ nome, coluna, itens }) => {
    const fim = PRIMEIRA_LINHA_DAS_LISTAS + itens.length - 1;
    pasta.querySelector(`definedName[name="${nome}"]`).textContent =
      `'Uso interno'!$${coluna}$${PRIMEIRA_LINHA_DAS_LISTAS}:$${coluna}$${fim}`;
  });
  pasta.querySelector('sheet[name="Uso interno"]').setAttribute('state', 'hidden');
}


/* ------------------------------------------------------------
   3. MONTAR O ARQUIVO E BAIXAR
   ------------------------------------------------------------ */
async function montarModelo() {
  const zip = await JSZip.loadAsync(MODELO_ROOMING_BASE64, { base64: true });

  // Abre um XML do ZIP, deixa a função "mudar" mexer nele e guarda de volta
  async function editar(caminho, mudar) {
    const texto = await zip.file(caminho).async('string');
    const doc = new DOMParser().parseFromString(texto, 'application/xml');
    mudar(doc);
    zip.file(caminho, new XMLSerializer().serializeToString(doc));
  }

  const nomes = rooming.categorias.map((c) => c.nome.trim()).filter(Boolean);
  const categorias = nomes.length > 0 ? nomes : ['Standard'];
  const listas = [
    { nome: 'ListaCategorias', coluna: 'B', itens: categorias },
    { nome: 'ListaTipos', coluna: 'D', itens: OCUPACOES.map((o) => o.rotulo) },
    { nome: 'ListaCamas', coluna: 'F', itens: DISPOSICOES_CAMAS },
  ];

  await editar(ABA_ROOMING, preencherCabecalho);
  await editar(ABA_COMO_PREENCHER, (aba) => preencherExemplos(aba, categorias));
  await editar(ABA_USO_INTERNO, (aba) => preencherListas(aba, listas));
  await editar(PASTA_DE_TRABALHO, (pasta) => ajustarPastaDeTrabalho(pasta, listas));

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/*
  Blob = um "arquivo em memória". URL.createObjectURL cria um
  endereço temporário para ele, e um link com o atributo
  download faz o navegador baixar.
*/
async function baixarModelo() {
  try {
    const arquivo = await montarModelo();
    // O Windows não aceita \ / : * ? " < > | em nome de arquivo
    const hotel = (rooming.hotel || 'Hotel').replace(/[\\/:*?"<>|]/g, '-');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(arquivo);
    link.download = `Rooming List - ${hotel}.xlsx`;
    link.click();
    // Libera a memória um pouco depois (dá tempo do download começar)
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (erro) {
    console.error(erro);
    alert('Não foi possível montar a planilha. Atualize a página e tente de novo.');
  }
}

document.querySelector('#botao-modelo').addEventListener('click', baixarModelo);
