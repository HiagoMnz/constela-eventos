/* ============================================================
   CONSTELA EVENTOS — Imagens da Estrutura (salas e quartos)
   ------------------------------------------------------------
   Os blocos Salas e Hospedagem podem ter fotos. Elas saem na
   prévia, no PDF e no Excel, logo abaixo da tabela do bloco.

   ONDE FICA CADA PARTE:
     - na estrutura:  bloco.imagens = [{ id, legenda, largura, altura }]
                    (e, se a pessoa mudar: tamanho, encaixe, posicao)
     - no Storage, a área de arquivos (supabase/fotos.sql): a foto em si
   A foto é pesada. Separada, ela só é enviada uma vez, e a cópia
   guardada a cada fase leva só o id, sem repetir a foto.

   1. Diminuir a foto antes de enviar
   2. Buscar as fotos
   3. Tela: a parte "Imagens" do bloco
   4. Tamanho e enquadramento (prévia, PDF e Excel)
   ============================================================ */
const TIPOS_COM_IMAGEM = ['salas', 'hospedagem'];
const MAXIMO_DE_IMAGENS = 10;           // por bloco, para o arquivo não ficar pesado

const imagensDoBloco = (bloco) => bloco.imagens || [];

// As fotos que já chegaram: id → texto da foto ('' = não existe mais)
const fotosCarregadas = new Map();


/* ------------------------------------------------------------
   1. DIMINUIR A FOTO
   Foto de celular tem uns 5 MB. Redesenhamos num <canvas> com no
   máximo 1400 pixels no lado maior e gravamos em JPG: fica com
   umas centenas de KB e continua boa para imprimir.
   ------------------------------------------------------------ */
const LADO_MAXIMO = 1400;

async function diminuirFoto(arquivo) {
  let foto;
  try {
    foto = await createImageBitmap(arquivo);       // já respeita a foto virada do celular
  } catch {
    throw new Error(`Não deu para abrir "${arquivo.name}". Use uma foto JPG, PNG ou WebP.`);
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(foto.width, foto.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(foto.width * escala));
  tela.height = Math.max(1, Math.round(foto.height * escala));
  const pincel = tela.getContext('2d');
  pincel.fillStyle = '#FFFFFF';                    // PNG transparente fica com fundo branco
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.drawImage(foto, 0, 0, tela.width, tela.height);
  foto.close();
  return { arquivo: tela.toDataURL('image/jpeg', 0.82), largura: tela.width, altura: tela.height };
}


/* ------------------------------------------------------------
   2. BUSCAR AS FOTOS
   ------------------------------------------------------------ */
// Busca as que faltam. Depois disso, estão em fotosCarregadas
async function carregarFotos(ids) {
  const faltam = [...new Set(ids)].filter((id) => !fotosCarregadas.has(id));
  if (faltam.length === 0) return;
  const achadas = await buscarFotos(servico.id, faltam);
  faltam.forEach((id) => fotosCarregadas.set(id, achadas[id] || ''));
}

// As fotos de um documento inteiro (o PDF e o Excel esperam por elas)
async function carregarFotosDoDocumento(dados) {
  await carregarFotos(dados.blocos.flatMap(imagensDoBloco).map((i) => i.id));
  for (const bloco of dados.blocos) {
    const existentes = imagensDoBloco(bloco).filter((i) => fotosCarregadas.get(i.id));
    for (const { proporcao, imagens } of separarFotosEmLinhas(existentes)) {
      for (const imagem of imagens) {
        if (imagem.encaixe !== 'inteira') await cortarFoto(imagem, proporcao);
      }
    }
  }
}

/*
  Os <img> nascem vazios, só com o id. Esta função busca as fotos e
  preenche todos os que estão na página (tela, consulta e prévia).
*/
async function preencherFotos() {
  const vazios = () => [...document.querySelectorAll('img[data-foto]:not([src])')];
  try {
    await carregarFotos(vazios().map((img) => img.dataset.foto));
  } catch {
    return;                                        // o aviso de erro já está na tela
  }
  vazios().forEach((img) => {
    const foto = fotosCarregadas.get(img.dataset.foto);
    if (foto) img.src = foto;
    else img.replaceWith(criar('span', 'foto__falta', 'Imagem não encontrada'));
  });
}

function criarFoto(imagem, proporcao) {
  const img = criar('img', 'foto__imagem');
  img.dataset.foto = imagem.id;
  img.alt = imagem.legenda || 'Imagem sem legenda';
  img.width = imagem.largura;                      // reserva o espaço antes de a foto chegar
  img.height = imagem.altura;
  enquadrarNaTela(img, imagem, proporcao);
  const foto = fotosCarregadas.get(imagem.id);
  if (foto) img.src = foto;
  return img;
}

// Só para leitura: prévia e consulta de uma fase
function criarGaleria(bloco) {
  const galeria = criar('div', 'galeria');
  separarFotosEmLinhas(imagensDoBloco(bloco)).forEach(({ porLinha, proporcao, imagens }) => {
    const linha = criar('div', 'galeria__linha');
    linha.style.setProperty('--por-linha', porLinha);
    imagens.forEach((imagem) => {
      const figura = criar('figure', 'foto');
      figura.appendChild(criarFoto(imagem, proporcao));
      if (imagem.legenda.trim()) figura.appendChild(criar('figcaption', 'foto__legenda', imagem.legenda.trim()));
      linha.appendChild(figura);
    });
    galeria.appendChild(linha);
  });
  return galeria;
}

/*
  Tirar uma foto do bloco não apaga o arquivo na hora: uma fase
  anterior pode estar usando. Ao abrir a página, apagamos as que
  ninguém usa mais. As de menos de um dia ficam, porque outra
  pessoa pode ter acabado de enviar e ainda não salvou.
*/
async function limparFotosSemUso() {
  const emUso = new Set([estrutura, ...estrutura.versoes]
    .flatMap((dados) => dados.blocos.flatMap(imagensDoBloco)).map((i) => i.id));
  try {
    await apagarFotosSemUso(servico.id, emUso);
    await copiarFotosAntigas();
  } catch (falha) {
    console.error(falha);                          // é só faxina: não atrapalha a pessoa
  }
}


/* ------------------------------------------------------------
   3. TELA
   ------------------------------------------------------------ */
async function acrescentarFotos(bloco, arquivos, botao) {
  const cabem = MAXIMO_DE_IMAGENS - imagensDoBloco(bloco).length;
  if (arquivos.length > cabem) {
    alert(`Cada bloco aceita até ${MAXIMO_DE_IMAGENS} imagens. ${cabem > 0 ? `Ainda cabem ${cabem}.` : 'Remova alguma antes.'}`);
    return;
  }
  botao.disabled = true;
  botao.textContent = 'Enviando...';
  const novas = [];
  let problema = '';
  for (const arquivo of arquivos) {
    try {
      const { arquivo: foto, largura, altura } = await diminuirFoto(arquivo);
      avisar('salvando');
      const id = crypto.randomUUID();
      await enviarFoto(servico.id, id, foto);
      fotosCarregadas.set(id, foto);
      novas.push({ id, legenda: '', largura, altura });
    } catch (falha) {
      problema = falha.message;
      break;                                       // as que já foram enviadas ficam
    }
  }
  // Enquanto enviava, o bloco pode ter sido trocado (juntarComOBanco)
  const atual = estrutura.blocos.find((b) => b.id === bloco.id);
  if (atual && novas.length > 0) {
    atual.imagens = [...imagensDoBloco(atual), ...novas];
    mudouForma();
    listaBlocos.querySelector(`[data-chave="${novas[0].id}:legenda"]`)?.focus();
  } else {
    mostrarTudo();                                 // devolve o botão ao normal
  }
  if (problema) alert(problema);
}

// Uma lista de opções ligada a imagem[campo]; a opção vazia é o padrão
function criarEscolhaDaFoto(imagem, campo, rotulo, opcoes) {
  const caixa = criar('label', 'foto__opcao', rotulo);
  const lista = criar('select', 'celula');
  lista.dataset.chave = `${imagem.id}:${campo}`;
  Object.entries(opcoes).forEach(([valor, texto]) => {
    const opcao = criar('option', '', texto);
    opcao.value = valor;
    lista.appendChild(opcao);
  });
  lista.value = imagem[campo] || '';
  lista.addEventListener('change', () => {
    imagem[campo] = lista.value;
    mudouForma();
  });
  caixa.appendChild(lista);
  return caixa;
}

// Tamanho, encaixe e, quando há sobra para cortar, que parte aparece
function criarAjustesDaFoto(imagem, img, proporcao) {
  const ajustes = criar('div', 'foto__ajustes');
  ajustes.append(
    criarEscolhaDaFoto(imagem, 'tamanho', 'Tamanho', {
      '': 'Automático',
      ...Object.fromEntries(Object.entries(TAMANHOS_DE_FOTO).map(([id, { rotulo }]) => [id, rotulo])),
    }),
    criarEscolhaDaFoto(imagem, 'encaixe', 'Encaixe', { '': 'Preencher', inteira: 'Foto inteira' }),
  );
  if (imagem.encaixe !== 'inteira' && fotoTemSobra(imagem, proporcao)) {
    const caixa = criar('label', 'foto__opcao foto__opcao--larga', 'Enquadrar: arraste para escolher a parte que aparece');
    const barra = criar('input');
    barra.type = 'range';
    barra.min = 0;
    barra.max = 100;
    barra.value = posicaoDaFoto(imagem);
    barra.dataset.chave = `${imagem.id}:posicao`;
    barra.addEventListener('input', () => {
      imagem.posicao = Number(barra.value);
      enquadrarNaTela(img, imagem, proporcao);
      salvarDaquiAPouco();
    });
    caixa.appendChild(barra);
    ajustes.appendChild(caixa);
  }
  return ajustes;
}

function criarParteDeImagens(bloco) {
  const parte = criar('div', 'bloco__imagens');
  const ehSala = bloco.tipo === 'salas';
  parte.appendChild(criar('h3', 'bloco__subtitulo', ehSala ? 'Imagens das salas' : 'Imagens dos quartos'));

  if (imagensDoBloco(bloco).length > 0) {
    const fotos = criar('div', 'fotos');
    // O quadro de cada foto depende das vizinhas (no tamanho automático)
    const proporcoes = new Map(separarFotosEmLinhas(bloco.imagens)
      .flatMap(({ proporcao, imagens }) => imagens.map((imagem) => [imagem, proporcao])));
    bloco.imagens.forEach((imagem, i) => {
      const caixa = criar('div', 'foto');
      const legenda = criarCampo({
        objeto: imagem, campo: 'legenda', formato: 'texto', chave: `${imagem.id}:legenda`,
        rotulo: `Legenda da imagem ${i + 1} de ${bloco.titulo}`, sugestoes: ehSala ? 'sugestoes-salas' : undefined,
      });
      legenda.placeholder = ehSala ? 'Legenda: nome da sala' : 'Legenda: tipo do quarto';
      const linha = criar('div', 'foto__acoes');
      linha.append(legenda, criarBotaoIcone(ICONE_EXCLUIR, `Remover imagem ${i + 1}`, 'botao-icone--perigo', () => {
        if (!confirm('Remover esta imagem?')) return;
        bloco.imagens = bloco.imagens.filter((outra) => outra !== imagem);
        mudouForma();
      }));
      const proporcao = proporcoes.get(imagem);
      const img = criarFoto(imagem, proporcao);
      caixa.append(img, linha, criarAjustesDaFoto(imagem, img, proporcao));
      fotos.appendChild(caixa);
    });
    parte.appendChild(fotos);
    if (bloco.itens.length === 0) {
      parte.appendChild(criar('p', 'janela__dica', 'Este bloco só sai na prévia e nos arquivos quando tiver pelo menos uma linha.'));
    }
  }

  // O campo de arquivo fica escondido: o botão abre a escolha
  const campo = criar('input');
  campo.type = 'file';
  campo.accept = 'image/*';
  campo.multiple = true;
  campo.hidden = true;
  const botao = criarBotaoTexto(ehSala ? '+ Adicionar imagem da sala' : '+ Adicionar imagem do quarto', () => campo.click());
  campo.addEventListener('change', () => {
    if (campo.files.length > 0) acrescentarFotos(bloco, [...campo.files], botao);
  });
  parte.append(campo, botao);
  return parte;
}


/* ------------------------------------------------------------
   4. TAMANHO E ENQUADRAMENTO
   A prévia, o PDF e o Excel usam as mesmas contas: o que aparece
   na prévia é o que sai nos arquivos.
     imagem.tamanho  'pequena' | 'media' | 'grande' (vazio = automático)
     imagem.encaixe  'inteira' (vazio = preencher o quadro, cortando as sobras)
     imagem.posicao  0 a 100: que parte fica no quadro (vazio = 50, o meio)
   A foto guardada continua inteira: dá para mudar de ideia depois.
   ------------------------------------------------------------ */
// proporcao = largura do quadro dividida pela altura
const TAMANHOS_DE_FOTO = {
  pequena: { rotulo: 'Pequena (3 por linha)', porLinha: 3, proporcao: 3 / 2 },
  media: { rotulo: 'Média (2 por linha)', porLinha: 2, proporcao: 3 / 2 },
  grande: { rotulo: 'Grande (linha inteira)', porLinha: 1, proporcao: 2 },
};

/*
  Separa as fotos em linhas: [{ porLinha, proporcao, imagens }].
  No automático, elas vão de duas em duas, e a que sobra fica grande.
*/
function separarFotosEmLinhas(imagens) {
  const comTamanho = [];
  let sozinhas = [];                               // automáticas seguidas
  const resolver = () => {
    sozinhas.forEach((imagem, i) => {
      const sobra = i === sozinhas.length - 1 && i % 2 === 0;
      comTamanho.push({ imagem, tamanho: sobra ? 'grande' : 'media' });
    });
    sozinhas = [];
  };
  imagens.forEach((imagem) => {
    if (!TAMANHOS_DE_FOTO[imagem.tamanho]) {
      sozinhas.push(imagem);
      return;
    }
    resolver();
    comTamanho.push({ imagem, tamanho: imagem.tamanho });
  });
  resolver();

  const linhas = [];
  comTamanho.forEach(({ imagem, tamanho }) => {
    const ultima = linhas[linhas.length - 1];
    const { porLinha, proporcao } = TAMANHOS_DE_FOTO[tamanho];
    if (ultima && ultima.tamanho === tamanho && ultima.imagens.length < porLinha) ultima.imagens.push(imagem);
    else linhas.push({ tamanho, porLinha, proporcao, imagens: [imagem] });
  });
  return linhas;
}

const posicaoDaFoto = (imagem) => imagem.posicao ?? 50;

// A foto tem sobra para cortar? (quase igual ao quadro não conta)
function fotoTemSobra(imagem, proporcao) {
  return Math.abs(imagem.largura / imagem.altura / proporcao - 1) > 0.02;
}

// Na página, quem corta é o CSS (object-fit); nada é redesenhado
function enquadrarNaTela(img, imagem, proporcao) {
  img.style.aspectRatio = proporcao;
  img.style.objectFit = imagem.encaixe === 'inteira' ? 'contain' : 'cover';
  img.style.objectPosition = `${posicaoDaFoto(imagem)}% ${posicaoDaFoto(imagem)}%`;
}

/*
  No PDF e no Excel não existe object-fit: a foto precisa chegar já
  cortada. O <canvas> copia só a parte que aparece no quadro.
*/
const fotosCortadas = new Map();
const chaveDoCorte = (imagem, proporcao) => `${imagem.id}|${proporcao}|${posicaoDaFoto(imagem)}`;

async function cortarFoto(imagem, proporcao) {
  const chave = chaveDoCorte(imagem, proporcao);
  const foto = fotosCarregadas.get(imagem.id);
  if (!foto || fotosCortadas.has(chave)) return;
  const original = new Image();
  original.src = foto;
  await original.decode();                         // espera a foto abrir
  const { naturalWidth: largura, naturalHeight: altura } = original;
  const larguraDoCorte = Math.min(largura, altura * proporcao);
  const alturaDoCorte = Math.min(altura, largura / proporcao);
  const parte = posicaoDaFoto(imagem) / 100;
  const tela = document.createElement('canvas');
  tela.width = Math.round(larguraDoCorte);
  tela.height = Math.round(alturaDoCorte);
  tela.getContext('2d').drawImage(original,
    (largura - larguraDoCorte) * parte, (altura - alturaDoCorte) * parte, larguraDoCorte, alturaDoCorte,
    0, 0, tela.width, tela.height);
  fotosCortadas.set(chave, tela.toDataURL('image/jpeg', 0.88));
}

/*
  As fotos de um bloco com as medidas prontas para o PDF e o Excel.
  larguraDoQuadro(porLinha) diz quanto cada quadro pode ter.
  Devolve [{ porLinha, altura, fotos: [{ foto, legenda, largura, altura }] }]
*/
function organizarFotos(bloco, larguraDoQuadro) {
  const existentes = imagensDoBloco(bloco).filter((i) => fotosCarregadas.get(i.id));
  return separarFotosEmLinhas(existentes).map(({ porLinha, proporcao, imagens }) => {
    const quadro = { largura: larguraDoQuadro(porLinha), altura: larguraDoQuadro(porLinha) / proporcao };
    const fotos = imagens.map((imagem) => {
      const legenda = imagem.legenda.trim();
      const cortada = imagem.encaixe !== 'inteira' && fotosCortadas.get(chaveDoCorte(imagem, proporcao));
      if (cortada) return { foto: cortada, legenda, ...quadro };
      // Inteira: o máximo que cabe no quadro, SEM esticar
      const escala = Math.min(quadro.largura / imagem.largura, quadro.altura / imagem.altura);
      return { foto: fotosCarregadas.get(imagem.id), legenda, largura: imagem.largura * escala, altura: imagem.altura * escala };
    });
    return { porLinha, altura: Math.max(...fotos.map((f) => f.altura)), fotos };
  });
}
