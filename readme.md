# Vila das Estações

Uma simulação original de comunidade cozy/top-down. O primeiro marco de IA
prioriza habitantes autônomos e observáveis; a arte e os personagens do projeto
são originais.

## Agentes e execução local

Por padrão, as decisões individuais dos NPCs usam o Ollama local por meio do
`OllamaService` do servidor Node.js; nesse modo, nenhum prompt é enviado a
serviços remotos. Se `AI_PROVIDER=copilot`, o contexto do morador é enviado ao
GitHub Copilot para gerar a decisão. Em ambos os modos, o servidor informa erros
e não substitui decisões indisponíveis por respostas roteirizadas.

O modelo padrão é `qwen3:latest`, configurável por `OLLAMA_MODEL`. O endpoint
padrão é `http://127.0.0.1:11434`, configurável por `OLLAMA_BASE_URL` somente
para endereços locais.

Também é possível usar o GitHub Copilot SDK como provedor dos agentes. Configure
`AI_PROVIDER=copilot` no `.env` do back-end e autentique o Copilot localmente
(`copilot login`) ou informe `COPILOT_GITHUB_TOKEN`. O modelo padrão é `auto`,
configurável por `COPILOT_MODEL`; `COPILOT_TIMEOUT_SECONDS` define o tempo limite.
O SDK opera em modo sem ferramentas: as sessões recebem o contexto do morador e
retornam decisões estruturadas, sem acesso a comandos ou arquivos do projeto.
Nesse modo, somente o contexto do morador é enviado ao serviço do Copilot.
`AI_PROVIDER=ollama` preserva o provedor local padrão.

## Agentes personalizados

A central descobre agentes em `.github/agents` e `.claude/agents` do workspace,
além de `agents` dentro de `COPILOT_HOME` (padrão `~/.copilot`) e
`~/.claude/agents` do usuário. Use **Atualizar lista** na central após adicionar
ou editar arquivos `.agent.md`. As instruções do agente selecionado são usadas
nas próximas decisões; a lista de ferramentas declarada nos arquivos não é
executada pela simulação. Agentes com os arquivos-modelo ainda precisam de suas
instruções preenchidas. Com `AI_PROVIDER=copilot`, as instruções selecionadas e
o contexto do morador são enviados ao Copilot; com Ollama, ficam locais.

## Mapa e moradores

O mapa tem limite de 4 casas e 4 fazendas, além de um hotel com 8 quartos. O
agente de Personagens prepara quatro moradores originais, cada qual com idade,
profissão, personalidade, objetivos, memória, emoção, relacionamentos,
inventário e pesquisa. Moradores novos aguardam a escolha manual do controlador;
Claude, o agente existente, permanece automático.

## AI CONTROL CENTER

A aba **AI CONTROL CENTER** lista e filtra moradores, atualiza o estado a cada
três segundos e permite inspecionar pensamentos, atividade, objetivos, tarefas,
memórias, relacionamentos, pesquisa e histórico. O modo observador aciona
decisões em segundo plano; o backend salva snapshots do mundo e das mentes no
banco configurado pela aplicação.

A pesquisa desta etapa usa o contexto do mundo e o conhecimento interno do
modelo configurado; não faz buscas na internet. O ciclo autônomo processa um morador
por intervalo (`AI_TICK_INTERVAL_SECONDS`, padrão 10 segundos). Escala para
populações maiores e pesquisa externa exigem etapas próprias e testes de carga.

## Requisitos

- Node.js 20.19+ (necessário para o Vite 7)
- Ollama local quando `AI_PROVIDER=ollama`
- Autenticação do GitHub Copilot quando `AI_PROVIDER=copilot`
- Prisma CLI para o banco SQLite

## Executar no Windows (PowerShell)

Em um terminal, instale e inicie o back-end Node.js:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run prisma:generate
npx prisma migrate dev --name init
npm run dev
```

Em outro terminal, inicie o front-end:

```powershell
cd frontend
npm install
npm run dev
```

Instale/inicie o Ollama localmente e baixe o modelo configurado:

```powershell
ollama pull qwen3:latest
```

Configure `AI_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`,
`OLLAMA_TIMEOUT_SECONDS`, `COPILOT_MODEL`, `COPILOT_TIMEOUT_SECONDS` e
`AI_TICK_INTERVAL_SECONDS` conforme o provedor no `.env` do back-end. Para usar
Copilot, instale e autentique o Copilot CLI localmente ou configure o token.
Sem o serviço, modelo ou autenticação, a API informa no Centro de Controle que
a IA está indisponível.

Abra <http://localhost:5173>. O servidor Node fica em
<http://localhost:8000>; o diagnóstico de agentes fica em
<http://localhost:8000/debug/health>; o estado do provedor fica em
<http://localhost:8000/ai/status>. Atualizações em tempo real usam Socket.IO.
Durante o desenvolvimento, o Vite encaminha as chamadas `/api` do front-end
para o back-end em `http://127.0.0.1:8000`.
O mapa visual usa dimensões, locais e moradores recebidos da API. Os arquivos
`animaçoes/rpg-run.json` e `rpg-idle.json` fornecem os quadros das animações de
corrida e repouso dos moradores.

## Testes

No servidor Node:

```powershell
cd backend
npm run build
npm test
```

## Organização

- `backend/src/server.ts`: API Express, Socket.IO e ciclo autônomo.
- `backend/src/services/OllamaService.ts`: integração local com Ollama.
- `backend/src/world.ts`: mundo, moradores, memória e relacionamentos.
- `backend/prisma`: modelo SQLite persistido pelo Prisma.
- `frontend/src`: interface e cliente da API.