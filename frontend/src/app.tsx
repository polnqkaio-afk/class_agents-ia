import { useEffect, useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  FarmGameClient,
  type GameState,
  type NpcState,
  type PlotState,
} from "./game/api"
import "./style.css"

function App() {
  const game = useMemo(() => new FarmGameClient(), [])
  const [state, setState] = useState<GameState | null>(null)
  const [taskTitle, setTaskTitle] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    game.getState()
      .then((nextState) => {
        if (active) setState(nextState)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Não foi possível carregar o jogo.")
      })
    return () => {
      active = false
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

      {error && <p className="error-banner" role="alert">{error}</p>}
      <p className="notice" role="status">{state.notice}</p>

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
              <h2>Equipe de IA</h2>
            </div>
            <span className="team-count">{state.npcs.length} NPC</span>
          </div>
          <div className="npc-list">
            {state.npcs.map((npc) => (
              <NpcCard
                key={npc.id}
                npc={npc}
                taskTitle={taskTitle}
                busy={busy}
                onTaskTitleChange={setTaskTitle}
                onSubmit={(event) => submitTask(event, npc)}
                onComplete={(taskId) => void perform(() => game.completeTask(taskId))}
                task={state.tasks.find((item) => item.npc_id === npc.id && item.status === "in_progress")}
              />
            ))}
          </div>
          <p className="integration-note">
            As tarefas são simuladas no jogo. O projeto tem um adaptador Claude incompleto;
            nenhuma solicitação é enviada a serviços externos.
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
    </main>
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
  taskTitle: string
  busy: boolean
  onTaskTitleChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onComplete: (taskId: string) => void
  task: GameState["tasks"][number] | undefined
}

function NpcCard({ npc, taskTitle, busy, onTaskTitleChange, onSubmit, onComplete, task }: NpcCardProps) {
  return (
    <article className="npc-card">
      <div className="npc-avatar" aria-hidden="true">✦</div>
      <div className="npc-info">
        <div className="npc-title">
          <strong>{npc.name}</strong>
          <span className={npc.available ? "status-pill available" : "status-pill"}>
            {npc.available ? "Disponível" : "Ocupado"}
          </span>
        </div>
        <p>{npc.role}</p>
        <p className="activity">Agora: {npc.activity}</p>
        {task ? (
          <button className="button button-green full-button" onClick={() => onComplete(task.id)} disabled={busy}>
            Marcar tarefa como concluída
          </button>
        ) : (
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
        )}
      </div>
    </article>
  )
}

export default App
