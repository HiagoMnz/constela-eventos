# Constela Eventos

Sistema web para organizar a operação de eventos corporativos: calendário, pastas por evento, **rooming list** (a lista de quem dorme em qual quarto de hotel), **malha aérea** e **estrutura do evento**, com custos da proposta ao fechamento.

**[Abrir a demonstração](https://hiagomnz.github.io/constela-eventos/)** · abre direto no sistema, sem conta e com dados fictícios.

Trabalho com logística de eventos e criei este projeto a partir de um problema da minha rotina: as informações de hospedagem, voos e custos costumam ficar espalhadas em planilhas, com conferência manual e risco de versões diferentes.

![Tela de uma rooming list, com o resumo do hotel e os cartões dos quartos](docs/telas/rooming.png)

> Todas as telas usam dados fictícios.

## O que o sistema faz

- **Calendário** com os dias de evento marcados e link para cada evento.
- **Lista de eventos** com busca, filtros por cliente e status, e aviso de proximidade da data.
- **Rooming list** por hotel, com quartos, hóspedes, disposição das camas, diárias, tarifas, taxas e isenção de crianças.
- **Importação de planilha**: o usuário copia as linhas do Excel, cola no site e vê o que será importado antes de confirmar.
- **Malha aérea**: chegadas e saídas dos passageiros, com o hotel puxado da rooming list, filtros, tipos e grupos por evento, importação de planilha, prévia e PDF.
- **Estrutura do evento**: hospedagem, alimentação, salas, equipamentos e outros serviços, com valores de cliente e de fornecedor. Passa por proposta, estrutura e fechamento, e mostra o que mudou em cada fase.
- **Exportação em PDF** e planilha modelo para enviar ao cliente.
- **Login com aprovação**: um administrador libera ou bloqueia cada pessoa da equipe.
- **Edição simultânea**: se duas pessoas alteram a mesma rooming list ou estrutura, o sistema junta as mudanças e só pergunta quando há conflito.

| Página inicial | Lista de eventos |
| --- | --- |
| ![Página inicial com calendário](docs/telas/inicio.png) | ![Lista de eventos com filtros](docs/telas/eventos.png) |

| Malha aérea | Estrutura do evento |
| --- | --- |
| ![Malha aérea com filtros e lista de chegadas](docs/telas/malha.png) | ![Estrutura do evento com fases, serviços e valores](docs/telas/estrutura.png) |

## Tecnologias

- **Front-end:** HTML, CSS e JavaScript puro, sem framework e sem etapa de build
- **Banco de dados e login:** Supabase (PostgreSQL)
- **Bibliotecas:** supabase-js, jsPDF, jsPDF-AutoTable e JSZip

## Decisões do projeto

- **Sem framework**, para praticar a base: DOM, eventos, `async/await` e organização do código.
- **Segurança no banco**: as permissões usam Row Level Security. Esconder um botão na tela não protege os dados, por isso a regra fica no PostgreSQL ([`supabase/esquema.sql`](supabase/esquema.sql)).
- **Acessibilidade**: HTML semântico, rótulos para leitores de tela e controles que funcionam pelo teclado.
- **Código comentado em português**, porque o projeto também é meu material de estudo.

## Como rodar

**Modo demonstração:** baixe o projeto e abra `index.html` no navegador. Enquanto `js/config.js` não tiver um projeto Supabase, o site usa um banco simulado no próprio navegador ([`js/demo.js`](js/demo.js)). Os dados são fictícios e somem ao fechar a aba.

**Com banco de dados e login de verdade:**

1. Crie um projeto no [Supabase](https://supabase.com).
2. No SQL Editor, rode os arquivos da pasta [`supabase`](supabase), nesta ordem: `esquema.sql`, `estrutura.sql`, `malha.sql` e `tipos-e-grupos.sql`. Para ter eventos fictícios de teste, rode também [`supabase/exemplos.sql`](supabase/exemplos.sql).
3. Em [`js/config.js`](js/config.js), coloque a URL e a chave **pública** do seu projeto. Nunca use a chave secreta.
4. Abra `login.html` no navegador e crie uma conta. A primeira conta criada vira administradora.

## Organização

| Pasta ou arquivo | Conteúdo |
| --- | --- |
| `*.html` | Uma página por tela |
| `css/style.css` | Estilos do site |
| `js/dados.js` | Leitura e gravação no banco |
| `js/sessao.js` | Conexão, login e avisos |
| `js/demo.js` | Banco simulado do modo demonstração |
| `js/rooming*.js` | Rooming list, importação, planilha modelo e PDF |
| `js/malha*.js` | Malha aérea: lista, importação, prévia e PDF |
| `js/estrutura*.js` | Estrutura do evento: contas, tela, prévia e PDF |
| `js/juntar-*.js` | Junção de edições simultâneas |
| `supabase/` | Tabelas e regras de acesso |

## Uso de IA

Desenvolvi o projeto com o apoio do Claude, da Anthropic, para escrever e testar código. As necessidades e as regras do sistema vêm da minha experiência com eventos.

## Próximos passos

- Malha aérea: importar os relatórios dos portais de passagens

## Autor

**Hiago** · [@HiagoMnz](https://github.com/HiagoMnz)
