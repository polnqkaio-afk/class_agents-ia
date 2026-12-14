export interface PlotState {
  id: string
  crop: string | null
  days_to_harvest: number | null
  watered_today: boolean
  harvestable: boolean
}

export interface NpcState {
  id: string
  name: string
  provider: string
  role: string
  activity: string
  available: boolean
  current_task: string | null
  integration: string
  live_execution_enabled: boolean
}

export interface WorkTask {
  id: string
  title: string
  npc_id: string
  status: "in_progress" | "done"
}

export interface GameState {
  day: number
  time: string
  weather: string
  coins: number
  seeds: number
  plots: PlotState[]
  npcs: NpcState[]
  tasks: WorkTask[]
  notice: string
}

export class FarmGameClient {
  private readonly baseUrl: string

  constructor(baseUrl = "http://localhost:8000") {
    this.baseUrl = baseUrl.replace(/\/$/, "")
  }

  getState(): Promise<GameState> {
    return this.request<GameState>("/game/state")
  }

  advanceTime(): Promise<GameState> {
    return this.request<GameState>("/game/time/advance", "POST")
  }

  plant(plotId: string): Promise<GameState> {
    return this.request<GameState>(`/game/plots/${plotId}/plant`, "POST")
  }

  water(plotId: string): Promise<GameState> {
    return this.request<GameState>(`/game/plots/${plotId}/water`, "POST")
  }

  harvest(plotId: string): Promise<GameState> {
    return this.request<GameState>(`/game/plots/${plotId}/harvest`, "POST")
  }

  assignTask(npcId: string, title: string): Promise<GameState> {
    return this.request<GameState>(`/game/npcs/${npcId}/tasks`, "POST", { title })
  }

  completeTask(taskId: string): Promise<GameState> {
    return this.request<GameState>(`/game/tasks/${taskId}/complete`, "POST")
  }

  private async request<T>(
    path: string,
    method = "GET",
    body?: unknown,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })

    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      const message =
        typeof payload?.detail === "string"
          ? payload.detail
          : `Falha na API (${response.status}).`
      throw new Error(message)
    }

    return response.json() as Promise<T>
  }
}
