import { useEffect, useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  FarmGameClient,
  type AgentOption,
  type AiProviderStatus,
  type GameState,
  type NpcState,
  type PlotState,
} from "./game/api"
import VillageScene from "./game/VillageScene"
import "./style.css"

function App() {
  const game = useMemo(() => new FarmGameClient(), [])
  const [state, setState] = useState<GameState | null>(null)
  const [taskTitle, setTaskTitle] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [activeTab, setActiveTab] = useState<"world" | "control">("world")
  const [aiStatus, setAiStatus] = useState<AiProviderStatus | null>(null)

  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const [nextState, nextAiStatus] = await Promise.all([
          game.getState(),
          game.getAiStatus(),
        ])
        if (active) {
          setState(nextState)
          setAiStatus(nextAiStatus)
          setError("")
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Não foi possível carregar o jogo.")
      }
    }

    void refresh()
    const intervalId = window.setInterval(() => void refresh(), 3000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [game])

  async function perform(action: () => Promise<GameState>) {
    setBusy(true)
    setError("")
    try {
      setState(await action())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A ação não foi concluída.")
    } finally {
      setBusy(false)
    }
  }

  function submitTask(event: FormEvent<HTMLFormElement>, npc: NpcState) {
    event.preventDefault()
    const title = taskTitle.trim()
    if (!title) {
      setError("Escreva uma tarefa antes de enviar.")
      return
    }
    void perform(async () => {
      const nextState = await game.assignTask(npc.id, title)
      setTaskTitle("")
      return nextState
    })
  }

  if (!state) {
    return (
      <main className="loading-screen">
        <p className="eyebrow">Vila das Estações</p>
        <h1>Preparando a fazenda...</h1>
        {error && <p className="error-banner">{error}</p>}
      </main>
    )
  }

  return (
    <main className="game-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Vila das Estações">
          <span className="brand-mark">✿</span>
          <span>Vila das Estações</span>
        </a>
        <div className="day-label">Dia {state.day} <span>·</span> {state.weather}</div>
      </header>

      <nav className="main-tabs" aria-label="Seções do jogo">
        <button
          className={activeTab === "world" ? "selected" : ""}
          aria-pressed={activeTab === "world"}
          onClick={() => setActiveTab("world")}
        >
          Mundo
        </button>
        <button
          className={activeTab === "control" ? "selected" : ""}
          aria-pressed={activeTab === "control"}
          onClick={() => setActiveTab("control")}
        >
          AI CONTROL CENTER
        </button>
      </nav>
      {error && <p className="error-banner" role="alert">{error}</p>}

      {activeTab === "world" ? (
        <>
      <section className="welcome">
        <div>
          <p className="eyebrow">Sua pequena propriedade</p>
          <h1>Um dia de cada vez.</h1>
          <p className="welcome-copy">
            Cultive a horta, conheça a rotina da vila e chame sua equipe quando precisar.
          </p>
        </div>
        <div className="clock-card">
          <span className="clock-icon">◷</span>
          <div><small>HORÁRIO</small><strong>{state.time}</strong></div>
          <button className="button button-light" onClick={() => void perform(() => game.advanceTime())} disabled={busy}>
            Passar 1 hora
          </button>
        </div>
      </section>

      <p className="notice" role="status">{state.notice}</p>

      <section className="panel map-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{state.map.designer}</p>
            <h2>Mapa da vila</h2>
          </div>
          <span className="team-count">Mapa criado pelo agente</span>
        </div>
        <div className="map-limits" aria-label="Limites da vila">
          <span>Casas: {state.map.locations.filter((location) => location.type === "house").length}/{state.map.limits.houses}</span>
          <span>Fazendas: {state.map.locations.filter((location) => location.type === "farm").length}/{state.map.limits.farms}</span>
          <span>Hotel: {state.map.locations.find((location) => location.type === "hotel")?.rooms ?? 0}/{state.map.limits.hotel_rooms} quartos</span>
        </div>
        <VillageScene map={state.map} npcs={state.npcs} time={state.time} />
      </section>

      <div className="dashboard">
        <section className="panel farm-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Mãos à terra</p>
              <h2>Sua horta</h2>
            </div>
            <span className="seed-count">🌱 {state.seeds} sementes</span>
          </div>
          <div className="plot-grid">
            {state.plots.map((plot) => (
              <PlotCard
                key={plot.id}
                plot={plot}
                busy={busy}
                onPlant={() => void perform(() => game.plant(plot.id))}
                onWater={() => void perform(() => game.water(plot.id))}
                onHarvest={() => void perform(() => game.harvest(plot.id))}
              />
            ))}
          </div>
          <div className="farm-footer">
            <span>☀️ {state.weather}</span>
            <span>🪙 {state.coins} moedas</span>
          </div>
        </section>

        <section className="panel team-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Gente da vila</p>
              <h2>Moradores e agentes</h2>
            </div>
            <span className="team-count">{state.npcs.length} moradores</span>
          </div>
          <div className="character-agent-note">
            <strong>Agente de Personagens</strong>
            <span>Preparou moradores originais. Escolha um controlador para cada um; Claude permanece automático.</span>
          </div>
          <div className="npc-list">
            {state.npcs.map((npc) => (
              <NpcCard
                key={npc.id}
                npc={npc}
                homeName={state.map.locations.find((location) => location.id === npc.home_id)?.name}
                taskTitle={taskTitle}
                busy={busy}
                onTaskTitleChange={setTaskTitle}
                onSubmit={(event) => submitTask(event, npc)}
                onComplete={(taskId) => void perform(() => game.completeTask(taskId))}
                controllerOptions={state.controller_options}
                onControllerChange={(agentId) => void perform(() => game.assignController(npc.id, agentId))}
                task={state.tasks.find((item) => item.npc_id === npc.id && item.status === "in_progress")}
              />
            ))}
          </div>
          <p className="integration-note">
            O raciocínio autônomo usa {aiStatus
              ? aiStatus.provider === "copilot" ? "GitHub Copilot" : "Ollama local"
              : "o provedor de IA configurado"}. A interface de tarefas manuais continua
            disponível; as decisões dos agentes ficam observáveis na central de controle.
          </p>
        </section>
      </div>

      <section className="panel task-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Registro da equipe</p><h2>Tarefas recentes</h2></div>
        </div>
        {state.tasks.length === 0 ? (
          <p className="empty-state">Ainda não há tarefas. Convide um NPC para ajudar durante o expediente.</p>
        ) : (
          <ul className="task-list">
            {state.tasks.map((task) => (
              <li key={task.id}>
                <span className={task.status === "done" ? "task-check done" : "task-check"}>
                  {task.status === "done" ? "✓" : "·"}
                </span>
                <span>{task.title}</span>
                <small>{task.status === "done" ? "Concluída" : "Em andamento"}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
      <footer className="footer-note">Uma simulação original de vida na fazenda · `/debug/health` mostra o estado dos agentes</footer>
        </>
      ) : (
        <AIControlCenter
          state={state}
          providerStatus={aiStatus}
          busy={busy}
          onObserverChange={(enabled) => void perform(() => game.setObserverMode(enabled))}
          onReloadAgents={() => void perform(() => game.reloadAgents())}
          onThink={(npcId) => void perform(() => game.think(npcId))}
          onControllerChange={(npcId, agentId) => void perform(() => game.assignController(npcId, agentId))}
        />
      )}
    </main>
  )
}

interface AIControlCenterProps {
  state: GameState
  providerStatus: AiProviderStatus | null
  busy: boolean
  onObserverChange: (enabled: boolean) => void
  onReloadAgents: () => void
  onThink: (npcId: string) => void
  onControllerChange: (npcId: string, agentId: string) => void
}

function AIControlCenter({
  state,
  providerStatus,
  busy,
  onObserverChange,
  onReloadAgents,
  onThink,
  onControllerChange,
}: AIControlCenterProps) {
  const [search, setSearch] = useState("")
  const [professionFilter, setProfessionFilter] = useState("all")
  const [selectedId, setSelectedId] = useState(state.npcs[0]?.id ?? "")
  const selectedNpc = state.npcs.find((npc) => npc.id === selectedId) ?? state.npcs[0]
  const professions = Array.from(new Set(state.npcs.map((npc) => npc.profession))).sort()
  const providerLabel = !providerStatus
    ? "Verificando"
    : providerStatus.available
      ? "Conectado"
      : providerStatus.service_available
        ? providerStatus.provider === "copilot" ? "Autenticação pendente" : "Modelo indisponível"
        : "Desconectado"
  const providerName = !providerStatus
    ? "Provedor de IA"
    : providerStatus.provider === "copilot" ? "GitHub Copilot" : "Ollama local"
  const filteredNpcs = state.npcs.filter((npc) => {
    const matchesSearch = `${npc.name} ${npc.profession} ${npc.emotion}`
      .toLocaleLowerCase()
      .includes(search.toLocaleLowerCase())
    return matchesSearch && (professionFilter === "all" || npc.profession === professionFilter)
  })

  return (
    <section className="control-center">
      <header className="control-header">
        <div>
          <p className="eyebrow">Mentes da comunidade</p>
          <h1>AI CONTROL CENTER</h1>
          <p className="welcome-copy">Observe decisões, memórias, relações e pesquisas dos moradores.</p>
        </div>
        <div className={`provider-card${providerStatus?.available ? " connected" : " disconnected"}`}>
          <div className="provider-title">
            <strong>{providerName}</strong>
            <span>{providerLabel}</span>
          </div>
          <small>Modelo: {providerStatus?.model ?? "verificando..."}</small>
          {!providerStatus?.available && (
            <p role="status">
              {providerStatus?.error ?? "Verificando o provedor de IA."}
            </p>
          )}
        </div>
      </header>

      <section className="observer-toolbar panel">
        <div>
          <strong>Modo observador</strong>
          <p>
            {state.observer_enabled
              ? "Os agentes tentam decidir automaticamente em segundo plano."
              : "A simulação autônoma está pausada; memórias e estado foram preservados."}
          </p>
        </div>
        <button
          className={state.observer_enabled ? "button button-soft" : "button button-green"}
          onClick={() => onObserverChange(!state.observer_enabled)}
          disabled={busy}
        >
          {state.observer_enabled ? "Pausar observação" : "Ativar observação"}
        </button>
      </section>

      <section className="agent-catalog panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Projeto, perfil e workspace</p>
            <h2>Agentes disponíveis</h2>
          </div>
          <button
            className="button button-soft agent-refresh"
            onClick={onReloadAgents}
            disabled={busy}
          >
            Atualizar lista
          </button>
        </div>
        <div className="agent-catalog-list">
          {state.agents.map((agent) => (
            <article className="agent-catalog-card" key={agent.id}>
              <div className="agent-catalog-heading">
                <strong>{agent.name}</strong>
                <span>{agent.scope === "user" ? "Usuário" : agent.scope === "workspace" ? "Workspace" : "Projeto"}</span>
              </div>
              <p>{agent.description}</p>
              <small>{agent.source}</small>
              <small className={agent.configured ? "agent-ready" : "agent-needs-setup"}>
                {!agent.can_control
                  ? "Agente de apoio"
                  : agent.configured
                    ? "Pronto para atribuir"
                    : "Personalização pendente: complete as instruções do arquivo."}
              </small>
            </article>
          ))}
          {state.agents.length === 0 && (
            <p className="empty-state">Nenhum agente encontrado no projeto, perfil ou workspace.</p>
          )}
        </div>
      </section>

      <div className="control-layout">
        <aside className="control-directory panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Agentes independentes</p>
              <h2>Moradores</h2>
            </div>
            <span className="team-count">{filteredNpcs.length}/{state.npcs.length}</span>
          </div>
          <label className="directory-search">
            Pesquisar
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nome, profissão ou emoção"
            />
          </label>
          <label className="directory-search">
            Filtrar por profissão
            <select value={professionFilter} onChange={(event) => setProfessionFilter(event.target.value)}>
              <option value="all">Todas as profissões</option>
              {professions.map((profession) => (
                <option key={profession} value={profession}>{profession}</option>
              ))}
            </select>
          </label>
          <div className="agent-directory-list">
            {filteredNpcs.map((npc) => (
              <button
                className={`agent-directory-item${selectedNpc?.id === npc.id ? " selected" : ""}`}
                key={npc.id}
                onClick={() => setSelectedId(npc.id)}
              >
                <span className="agent-initial">{npc.name.slice(0, 1)}</span>
                <span className="agent-directory-copy">
                  <strong>{npc.name}</strong>
                  <small>{npc.profession}</small>
                  <small>Emoção: {npc.emotion}</small>
                </span>
                <span className={`mini-status ${npc.provider_status}`}>
                  {npc.provider_status === "online" ? "IA ativa" : npc.provider_status === "unavailable" ? "Offline" : "Pendente"}
                </span>
              </button>
            ))}
            {filteredNpcs.length === 0 && <p className="empty-state">Nenhum morador corresponde ao filtro.</p>}
          </div>
        </aside>

        {selectedNpc ? (
          <section className="agent-observation panel">
            <div className="agent-profile">
              <div className="agent-profile-avatar">{selectedNpc.name.slice(0, 1)}</div>
              <div>
                <p className="eyebrow">{selectedNpc.profession} · {selectedNpc.age} anos</p>
                <h2>{selectedNpc.name}</h2>
                <p>{selectedNpc.role}</p>
              </div>
              <span className={`emotion-chip ${selectedNpc.provider_status}`}>
                {selectedNpc.emotion} · {Math.round(selectedNpc.emotion_intensity * 100)}%
              </span>
            </div>

            {selectedNpc.provider_error && (
              <p className="error-banner" role="alert">{selectedNpc.provider_error}</p>
            )}

            <label className="controller-picker">
              Agente controlador
              <select
                aria-label={`Agente controlador de ${selectedNpc.name}`}
                value={selectedNpc.controller_agent_id ?? ""}
                onChange={(event) => onControllerChange(selectedNpc.id, event.target.value)}
                disabled={busy}
              >
                <option value="" disabled>Escolha um agente</option>
                {selectedNpc.controller_agent_id &&
                  !state.controller_options.some((agent) => agent.id === selectedNpc.controller_agent_id) && (
                    <option value={selectedNpc.controller_agent_id}>
                      Agente indisponível: {selectedNpc.controller_agent_id}
                    </option>
                  )}
                {state.controller_options.map((agent) => (
                  <option key={agent.id} value={agent.id}>{agent.name} · {agent.source}</option>
                ))}
              </select>
            </label>

            <section className="thought-panel">
              <p className="eyebrow">Pensamento atual</p>
              <p>“{selectedNpc.thought}”</p>
            </section>

            <div className="observation-actions">
              <div>
                <span className="observation-label">Atividade</span>
                <strong>{selectedNpc.current_activity}</strong>
              </div>
              <div>
                <span className="observation-label">Próxima ação</span>
                <strong>{selectedNpc.next_action}</strong>
              </div>
              <button
                className="button button-green"
                onClick={() => onThink(selectedNpc.id)}
                disabled={busy || !providerStatus?.available || selectedNpc.integration_status === "pending"}
                title={!providerStatus?.available ? `Verifique a conexão com ${providerName} e o modelo configurado.` : undefined}
              >
                Pedir decisão agora
              </button>
            </div>

            <div className="observation-columns">
              <section className="detail-card">
                <h3>Objetivos atuais</h3>
                <DetailList items={selectedNpc.current_goals.map((goal) => `${goal.description} · ${goal.status}`)} empty="Sem objetivos atuais." />
              </section>
              <section className="detail-card">
                <h3>Objetivos futuros</h3>
                <DetailList items={selectedNpc.future_goals.map((goal) => goal.description)} empty="Nenhum objetivo futuro registrado." />
              </section>
              <section className="detail-card">
                <h3>Pesquisa</h3>
                {selectedNpc.research ? (
                  <>
                    <strong>{selectedNpc.research.topic}</strong>
                    <p>{selectedNpc.research.question}</p>
                    <div className="research-progress"><span style={{ width: `${selectedNpc.research.progress}%` }} /></div>
                    <small>{selectedNpc.research.progress}% · {selectedNpc.research.status}</small>
                    <DetailList items={selectedNpc.research.findings} empty="Ainda sem descobertas." />
                  </>
                ) : <p className="empty-state">Nenhuma pesquisa em andamento.</p>}
              </section>
              <section className="detail-card">
                <h3>Personalidade</h3>
                <DetailList
                  items={Object.entries(selectedNpc.personality).map(([trait, value]) => `${trait}: ${Math.round(value * 100)}%`)}
                  empty="Sem traços registrados."
                />
              </section>
              <section className="detail-card">
                <h3>Memória recente</h3>
                <MemoryList memories={selectedNpc.short_term_memory} />
              </section>
              <section className="detail-card">
                <h3>Memória de longo prazo</h3>
                <MemoryList memories={selectedNpc.long_term_memory} />
              </section>
              <section className="detail-card">
                <h3>Relacionamentos</h3>
                <DetailList
                  items={selectedNpc.relationships.map((relation) => {
                    const other = state.npcs.find((npc) => npc.id === relation.npc_id)
                    return `${other?.name ?? relation.npc_id} · afinidade ${relation.affinity} · confiança ${relation.trust} · rivalidade ${relation.rivalry}`
                  })}
                  empty="Ainda não há relações registradas."
                />
              </section>
              <section className="detail-card">
                <h3>Inventário</h3>
                <DetailList items={Object.entries(selectedNpc.inventory).map(([item, quantity]) => `${item} × ${quantity}`)} empty="Inventário vazio." />
              </section>
              <section className="detail-card">
                <h3>Tarefas em execução</h3>
                <DetailList
                  items={[
                    ...(selectedNpc.agent_task ? [`${selectedNpc.agent_task.action}: ${selectedNpc.agent_task.title}`] : []),
                    ...state.tasks
                      .filter((task) => task.npc_id === selectedNpc.id && task.status === "in_progress")
                      .map((task) => task.title),
                  ]}
                  empty="Nenhuma tarefa atribuída."
                />
              </section>
              <section className="detail-card">
                <h3>Tarefas anteriores</h3>
                <DetailList
                  items={selectedNpc.task_history.map((task) => `${task.title} · ${task.status} · dia ${task.started_day}`)}
                  empty="Nenhuma tarefa anterior registrada."
                />
              </section>
            </div>

            <section className="detail-card history-card">
              <h3>Histórico de decisões e eventos</h3>
              <DetailList
                items={[
                  ...selectedNpc.history,
                  ...state.events
                    .filter((event) => event.participants.includes(selectedNpc.id))
                    .map((event) => `Dia ${event.day}, ${event.time} · ${event.description}`),
                ].slice(0, 20)}
                empty="As decisões e eventos aparecerão aqui."
              />
            </section>
            <p className="agent-update-time">
              Última decisão: {selectedNpc.last_decision_at ?? "ainda não executada"}
            </p>
          </section>
        ) : (
          <p className="empty-state">Não há moradores para observar.</p>
        )}
      </div>
    </section>
  )
}

function DetailList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="empty-state">{empty}</p>
  return (
    <ul className="detail-list">
      {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
    </ul>
  )
}

function MemoryList({ memories }: { memories: NpcState["short_term_memory"] }) {
  if (memories.length === 0) return <p className="empty-state">Nenhuma memória registrada.</p>
  return (
    <ul className="memory-list">
      {memories.map((memory, index) => (
        <li key={`${memory.day}-${memory.occurred_at}-${index}`}>
          <span>{memory.text}</span>
          <small>Dia {memory.day} · importância {memory.importance}</small>
        </li>
      ))}
    </ul>
  )
}

interface PlotCardProps {
  plot: PlotState
  busy: boolean
  onPlant: () => void
  onWater: () => void
  onHarvest: () => void
}

function PlotCard({ plot, busy, onPlant, onWater, onHarvest }: PlotCardProps) {
  return (
    <article className={`plot-card${plot.crop ? " planted" : ""}`}>
      <div className="plot-art" aria-hidden="true">
        {plot.crop ? (plot.harvestable ? "🥬" : plot.days_to_harvest === 1 ? "🌿" : "🌱") : "＋"}
      </div>
      <strong>{plot.crop ?? "Canteiro livre"}</strong>
      {plot.crop ? (
        <p>{plot.harvestable ? "Pronto para colher" : `${plot.days_to_harvest} dias para colher`}</p>
      ) : <p>Prepare um novo plantio</p>}
      {plot.crop ? (
        plot.harvestable ? (
          <button className="button button-green" onClick={onHarvest} disabled={busy}>Colher</button>
        ) : (
          <button className="button button-soft" onClick={onWater} disabled={busy || plot.watered_today}>
            {plot.watered_today ? "Regado hoje" : "Regar"}
          </button>
        )
      ) : (
        <button className="button button-soft" onClick={onPlant} disabled={busy}>Plantar nabo</button>
      )}
    </article>
  )
}

interface NpcCardProps {
  npc: NpcState
  homeName?: string
  controllerOptions: AgentOption[]
  taskTitle: string
  busy: boolean
  onTaskTitleChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onComplete: (taskId: string) => void
  onControllerChange: (agentId: string) => void
  task: GameState["tasks"][number] | undefined
}

function NpcCard({
  npc,
  homeName,
  controllerOptions,
  taskTitle,
  busy,
  onTaskTitleChange,
  onSubmit,
  onComplete,
  onControllerChange,
  task,
}: NpcCardProps) {
  const statusLabel = npc.integration_status === "pending"
    ? "Integração pendente"
    : npc.available
      ? "Disponível"
      : "Ocupado"
  return (
    <article className="npc-card">
      <div className="npc-avatar" aria-hidden="true">✦</div>
      <div className="npc-info">
        <div className="npc-title">
          <strong>{npc.name}</strong>
          <span className={`status-pill${npc.available ? " available" : ""}`}>{statusLabel}</span>
        </div>
        <p>{npc.role}</p>
        {homeName && <p className="resident-home">Moradia: {homeName}</p>}
        <p className="activity">Agora: {npc.activity}</p>
        <label className="controller-picker">
          Agente controlador
          <select
            aria-label={`Agente controlador de ${npc.name}`}
            value={npc.controller_agent_id ?? ""}
            onChange={(event) => onControllerChange(event.target.value)}
            disabled={busy || Boolean(task)}
          >
            <option value="" disabled>Escolha um agente</option>
            {npc.controller_agent_id &&
              !controllerOptions.some((agent) => agent.id === npc.controller_agent_id) && (
                <option value={npc.controller_agent_id}>
                  Agente indisponível: {npc.controller_agent_id}
                </option>
              )}
            {controllerOptions.map((agent) => (
              <option key={agent.id} value={agent.id}>{agent.name} · {agent.source}</option>
            ))}
          </select>
        </label>
        {task ? (
          <button className="button button-green full-button" onClick={() => onComplete(task.id)} disabled={busy}>
            Marcar tarefa como concluída
          </button>
        ) : (
          <>
            {npc.integration_status === "pending" && (
              <p className="pending-copy">Integre o morador para liberar tarefas.</p>
            )}
            <form className="task-form" onSubmit={onSubmit}>
              <input
                aria-label={`Tarefa para ${npc.name}`}
                placeholder="Ex.: planejar a horta"
                maxLength={160}
                value={taskTitle}
                onChange={(event) => onTaskTitleChange(event.target.value)}
                disabled={busy || !npc.available}
              />
              <button className="button button-green" type="submit" disabled={busy || !npc.available}>
                Atribuir
              </button>
            </form>
          </>
        )}
      </div>
    </article>
  )
}

export default App
