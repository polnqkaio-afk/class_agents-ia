# Vila das Estações

Uma simulação original de vida na fazenda: plante nabos, regue a horta, acompanhe
o passar dos dias e atribua tarefas aos NPCs de IA durante o expediente.

## Agentes de IA encontrados no projeto

O projeto contém um adaptador chamado `ClaudeAdapter`, mas seus métodos ainda
são stubs. Por isso, Claude aparece como NPC e aceita tarefas simuladas no jogo;
nenhuma solicitação é enviada a um provedor externo. Não há outros provedores
de IA configurados neste código.

## Requisitos

- Python 3.10+
- Node.js 20.19+ (necessário para o Vite 7)

## Executar no Windows (PowerShell)

Em um terminal, inicie o back-end:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Em outro terminal, inicie o front-end:

```powershell
cd frontend
npm install
npm run dev
```

Abra <http://localhost:5173>. A API e a documentação interativa ficam em
<http://localhost:8000/docs>; o diagnóstico de agentes fica em
<http://localhost:8000/debug/health>.

## Testes

Na raiz do projeto:

```powershell
cd backend
python -m unittest discover -s tests
```

## Organização

- `backend/app/game`: regras e objetos do mundo da fazenda.
- `frontend/src`: interface e cliente da API.
- `backend/tests`: testes automatizados das regras do jogo.
- `backend/app/api/routes/debug.py`: endpoint de diagnóstico sem expor segredos.