export interface PlotState {
  id: string
  crop: string | null
  days_to_harvest: number | null
  watered_today: boolean
  harvestable: boolean
}

export interface MapLocation {
  id: string
  name: string
  type: "house" | "farm" | "hotel"
  x: number
  y: number
  rooms?: number
}

export interface VillageMap {
  width: number
  height: number
  designer: string
  limits: {
    houses: number
    farms: number
    hotel_rooms: number
  }
  locations: MapLocation[]
}

export interface AgentOption {
  id: string
  name: string
  role: string
  description: string
  scope: "project" | "user" | "workspace"
  source: string
  can_control: boolean
  configured: boolean
}

export interface AgentMemory {
  text: string
  day: number
  occurred_at: string
  source: string
  importance: number
}

export interface AgentGoal {
  description: string
  horizon: string
  status: string
  progress: number
}

export interface AgentRelationship {
  npc_id: string
  trust: number
  affinity: number
  rivalry: number
  last_interaction: string | null
}

export interface AgentTask {
  title: string
  action: string
  status: string
  started_day: number
  updated_day: number
}

export interface ResearchState {
  topic: string
  question: string
  progress: number
  status: string
  findings: string[]
  updated_day: number
}

export interface AgentEvent {
  id: string
  day: number
  time: string
  type: string
  description: string
  participants: string[]
}

export interface AiProviderStatus {
  provider: "ollama" | "copilot"
  base_url?: string
  model: string
  available: boolean
  service_available: boolean
  error: string | null
}

export interface NpcState {
  id: string
  name: string
  provider: string
  role: string
  activity: string
  available: boolean
  current_task: string | null
  controller_agent_id: string | null
  controller_agent_name: string | null
  integration_status: "automatic" | "integrated" | "pending"
  home_id: string | null
  age: number
  profession: string
  personality: Record<string, number>
  short_term_memory: AgentMemory[]
  long_term_memory: AgentMemory[]
  emotion: string
  emotion_intensity: number
  current_goals: AgentGoal[]
  future_goals: AgentGoal[]
  relationships: AgentRelationship[]
  inventory: Record<string, number>
  agent_task: AgentTask | null
  task_history: AgentTask[]
  thought: string
  next_action: string
  current_activity: string
  research: ResearchState | null
  history: string[]
  provider_status: string
  provider_error: string | null
  last_decision_at: string | null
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
  map: VillageMap
  agents: AgentOption[]
  controller_options: AgentOption[]
  events: AgentEvent[]
  observer_enabled: boolean
  npcs: NpcState[]
  tasks: WorkTask[]
  notice: string
}

export class FarmGameClient {
  private readonly baseUrl: string

  constructor(baseUrl = "/api") {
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

  assignController(npcId: string, agentId: string): Promise<GameState> {
    return this.request<GameState>(
      `/game/npcs/${npcId}/controller`,
      "PUT",
      { agent_id: agentId },
    )
  }

  completeTask(taskId: string): Promise<GameState> {
    return this.request<GameState>(`/game/tasks/${taskId}/complete`, "POST")
  }

  setObserverMode(enabled: boolean): Promise<GameState> {
    return this.request<GameState>("/game/observer", "PUT", { enabled })
  }

  think(npcId: string): Promise<GameState> {
    return this.request<GameState>(`/ai/npcs/${npcId}/think`, "POST")
  }

  getAiStatus(): Promise<AiProviderStatus> {
    return this.request<AiProviderStatus>("/ai/status")
  }

  reloadAgents(): Promise<GameState> {
    return this.request<GameState>("/agents/reload", "POST")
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
