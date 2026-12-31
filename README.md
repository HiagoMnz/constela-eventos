# Constela Eventos

Sistema web para organizar a operação de eventos corporativos: calendário, pastas por evento e **rooming list** (a lista de quem dorme em qual quarto de hotel).

**[Abrir a demonstração](https://hiagomnz.github.io/constela-eventos/)** · abre direto no sistema, sem conta e com dados fictícios. Veja também a [página de apresentação](https://hiagomnz.github.io/constela-eventos/apresentacao.html).

Trabalho com logística de eventos e criei este projeto a partir de um problema da minha rotina: as informações de hospedagem costumam ficar espalhadas em planilhas, com conferência manual e risco de versões diferentes.

![Tela de uma rooming list, com o resumo do hotel e os cartões dos quartos](docs/telas/rooming.png)

> Todas as telas usam dados fictícios.

## O que o sistema faz

- **Calendário** com os dias de evento marcados e link para cada evento.
- **Lista de eventos** com busca, filtros por cliente e status, e aviso de proximidade da data.
- **Rooming list** por hotel, com quartos, hóspedes, disposição das camas, diárias, tarifas, taxas e isenção de crianças.
- **Pagamentos de terceiros**: registra quando o hóspede ou outro cliente paga diárias ou a diferença de tipo do quarto, tira da cobrança do cliente final e gera um PDF para o financeiro.
- **Importação de planilha**: o usuário copia as linhas do Excel, cola no site e vê o que será importado antes de confirmar.
- **Estrutura do evento**: hospedagem, salas, A&B, equipamentos e outros serviços, com valores de cliente e de fornecedor, da proposta ao fechamento, e comparação entre as fases. Um evento pode ter várias, por exemplo um orçamento por hotel.
- **Malha aérea**: chegadas e saídas dos hóspedes, e uma visão geral com as duas juntas, com hotel puxado da rooming list, tipos e grupos criados em cada evento, filtros, e prévia, PDF e Excel da lista filtrada.
- **Lista de transfer**: feita com os voos da malha aérea, sem digitar de novo. Junta quem chega ou sai em horários próximos e define quem vai em cada veículo, com horário, motorista e ponto de encontro. Os tipos de veículo e os lugares são criados em cada evento, e o sistema avisa quando passa da lotação ou quando o horário não combina com o voo. Sai em prévia, PDF e Excel.
- **Registro de contatos**: quem procurou a equipe em cada evento, com atendente, interesse e situação. Os tipos de participante são editáveis em cada evento. Quando a pessoa compra, um botão leva os dados para a lista de vendas.
- **Lista de vendas**: produtos de cada evento com preço por idade, informações pedidas de cada participante definidas no produto, vários participantes por venda, pagamento dividido ou parcelado, e resumo por produto e por grupo. A lista filtrada sai em prévia, PDF e Excel.
- **Credenciamento**: lista de quem está para chegar, digitada, puxada da Rooming List e da Malha Aérea do evento (por hotel ou lugar do voo) ou importada de uma planilha com uma ou várias abas. No dia, a equipe busca por nome ou CPF e marca a chegada e o que ela pegou. No lugar da assinatura, gera um QR Code: a pessoa lê no celular dela, sem login, confere os dados e dá o OK de que recebeu. A equipe também pode confirmar na mão, escrevendo o motivo. Os itens são criados em cada evento, e o estoque baixa sozinho. A lista sai em prévia, PDF e Excel, conforme os filtros da tela. Vários balcões atendem ao mesmo tempo.
- **Exportação em PDF e em Excel**, com a marca da agência. No Excel, datas e valores são editáveis e os totais são fórmulas.
- **Planilha modelo** da rooming list para enviar ao cliente.
- **Login com aprovação**: um administrador libera ou bloqueia cada pessoa da equipe.
- **Várias agências**: cada agência tem equipe, eventos, logo e cores próprios, e o banco impede que uma veja os dados da outra.
- **Simulação**: `simulacao.html` abre o sistema com dados inventados, sem tocar no banco.
- **Edição simultânea**: se duas pessoas alteram a mesma rooming list, o sistema junta as mudanças e só pergunta quando há conflito.

| Página inicial | Lista de eventos |
| --- | --- |
| ![Página inicial com calendário](docs/telas/inicio.png) | ![Lista de eventos com filtros](docs/telas/eventos.png) |

| Malha aérea | Estrutura do evento |
| --- | --- |
| ![Malha aérea com filtros e lista de chegadas](docs/telas/malha.png) | ![Estrutura do evento com fases, serviços e valores](docs/telas/estrutura.png) |

| Lista de vendas | Credenciamento |
| --- | --- |
| ![Lista de vendas com resumo e pagamentos](docs/telas/vendas.png) | ![Credenciamento com chegada e itens entregues](docs/telas/credenciamento.png) |

| Lista de transfer |
| --- |
| ![Lista de transfer com passageiros por veículo](docs/telas/transfer.png) |

## Tecnologias

- **Front-end:** HTML, CSS e JavaScript puro, sem framework e sem etapa de build
- **Banco de dados e login:** Supabase (PostgreSQL)
- **Bibliotecas:** supabase-js, jsPDF, jsPDF-AutoTable, ExcelJS, JSZip e qrcode-generator

## Decisões do projeto

- **Sem framework**, para praticar a base: DOM, eventos, `async/await` e organização do código.
- **Segurança no banco**: as permissões usam Row Level Security. Esconder um botão na tela não protege os dados, por isso a regra fica no PostgreSQL ([`supabase/esquema.sql`](supabase/esquema.sql)).
- **Acessibilidade**: HTML semântico, rótulos para leitores de tela e controles que funcionam pelo teclado.
- **Código comentado em português**, porque o projeto também é meu material de estudo.

## Como rodar

**Modo demonstração:** baixe o projeto e abra `index.html` no navegador. Enquanto `js/config.js` não tiver um projeto Supabase, o site usa um banco simulado no próprio navegador ([`js/simulacao.js`](js/simulacao.js)), com os dados fictícios de [`js/demo.js`](js/demo.js). Eles somem ao fechar a aba.

**Com banco de dados e login de verdade:**

1. Crie um projeto no [Supabase](https://supabase.com).
2. No SQL Editor, rode os arquivos da pasta [`supabase`](supabase), nesta ordem: `esquema.sql`, `estrutura.sql`, `malha.sql`, `tipos-e-grupos.sql`, `agencias.sql`, `contatos-vendas.sql`, `participantes.sql`, `fotos.sql`, `credenciamento.sql`, `confirmacao.sql`, `recebimento.sql`, `links-das-pastas.sql` e `transfer.sql`. (O `imagens.sql` é da primeira versão das fotos, quando elas ficavam no banco: em um banco novo, não precisa.) Para ter eventos fictícios de teste, rode também `exemplos.sql`.
3. Em [`js/config.js`](js/config.js), coloque a URL e a chave **pública** do seu projeto. Nunca use a chave secreta.
4. Abra `login.html` no navegador e crie uma conta. A primeira conta criada vira administradora.

## Organização

| Pasta ou arquivo | Conteúdo |
| --- | --- |
| `*.html` | Uma página por tela |
| `css/style.css` | Estilos do site |
| `js/dados.js` | Leitura e gravação no banco |
| `js/sessao.js` | Conexão, login e avisos |
| `js/rooming*.js` | Rooming list, importação, planilha modelo, PDF e Excel |
| `js/rooming-calculos.js` | Contas da Rooming List, usadas também pela Estrutura e pelo resumo do evento |
| `js/estrutura-imagens.js` | Fotos das salas e dos quartos na Estrutura, na prévia, no PDF e no Excel |
| `js/estrutura-rooming.js` | Puxa os quartos da Rooming List para a Hospedagem e confere se continuam iguais |
| `js/resumo-financeiro.js` | Resumo financeiro do evento e da hospedagem: markup, comissão e lucro |
| `js/estrutura*.js` | Estrutura do evento: contas, tela, PDF e Excel |
| `js/contatos.js`, `js/vendas.js` | Registro de contatos e lista de vendas |
| `js/lista-exportar.js` | Prévia, PDF e Excel da lista de vendas e do credenciamento |
| `js/vendas-exportar.js`, `js/credenciamento-exportar.js` | O que sai em cada um deles |
| `confirmar.html`, `js/confirmar.js` | A tela que a pessoa abre no celular para confirmar o credenciamento |
| `js/credenciamento*.js` | Credenciamento: lista, itens e estoque, QR Code e importação |
| `js/planilha-comum.js` | Leitura de planilhas (Excel, CSV e texto colado), datas e CPF |
| `js/lista-evento.js` | O que as três listas têm em comum: tabela, filtros, janelas e produtos |
| `js/juntar-*.js` | Junção de edições simultâneas |
| `js/agencia.js` | Logo e cores de cada agência |
| `js/simulacao.js` | Banco simulado no navegador |
| `js/demo.js` | Dados fictícios da demonstração |
| `supabase/` | Tabelas e regras de acesso, com testes em `supabase/testes/` |

## Uso de IA

Desenvolvi o projeto com o apoio do Claude, da Anthropic, para escrever e testar código. As necessidades e as regras do sistema vêm da minha experiência com eventos.

## Próximos passos

- Malha aérea: importar planilhas e os relatórios dos portais de passagens

## Autor

**Hiago** · [@HiagoMnz](https://github.com/HiagoMnz)
