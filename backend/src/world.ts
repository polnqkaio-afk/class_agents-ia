import type { AiProviderName, AgentDecision } from "./types.js";

interface MemoryRecord {
  text: string;
  day: number;
  occurred_at: string;
  source: string;
  importance: number;
}

interface Goal {
  description: string;
  horizon: "current" | "future";
  status: "active";
  progress: number;
}

interface Relationship {
  npc_id: string;
  trust: number;
  affinity: number;
  rivalry: number;
  last_interaction: string | null;
}

export interface AgentCatalogEntry {
  id: string;
  name: string;
  role: string;
  description: string;
  scope: "project" | "user" | "workspace";
  source: string;
  can_control: boolean;
  configured: boolean;
}

export interface Npc {
  id: string;
  name: string;
  provider: AiProviderName;
  role: string;
  controller_agent_id: string | null;
  manually_integrated: boolean;
  home_id: string | null;
  routine: Array<[number, number, string]>;
  mind: {
    age: number;
    profession: string;
    personality: Record<string, number>;
    short_term_memory: MemoryRecord[];
    long_term_memory: MemoryRecord[];
    relationships: Relationship[];
    current_goals: Goal[];
    future_goals: Goal[];
    inventory: Record<string, number>;
    emotion: string;
    emotion_intensity: number;
    thought: string;
    next_action: string;
    current_activity: string;
    current_task: null | { title: string; action: string; status: string; started_day: number; updated_day: number };
    task_history: Array<{ title: string; action: string; status: string; started_day: number; updated_day: number }>;
    research: null | { topic: string; question: string; progress: number; status: string; findings: string[]; updated_day: number };
    history: string[];
    provider_status: "unknown" | "online" | "unavailable";
    provider_error: string | null;
    last_decision_at: string | null;
  };
  current_task_id: string | null;
}

export class FarmWorld {
  constructor(private readonly provider: AiProviderName = "ollama") {}

  private readonly builtInAgents: AgentCatalogEntry[] = [
    {
      id: "claude",
      name: "Claude",
      role: "Agente existente da fazenda.",
      description: "Agente existente da fazenda.",
      scope: "project",
      source: "Projeto",
      can_control: true,
      configured: true,
    },
    {
      id: "map-agent",
      name: "Agente Cartografo",
      role: "Organiza o mapa da vila.",
      description: "Organiza o mapa da vila.",
      scope: "project",
      source: "Projeto",
      can_control: false,
      configured: true,
    },
    {
      id: "character-agent",
      name: "Agente de Personagens",
      role: "Cria moradores originais.",
      description: "Cria moradores originais.",
      scope: "project",
      source: "Projeto",
      can_control: true,
      configured: true,
    },
  ];

  day = 1;
  hour = 9;
  weather = "Ensolarado";
  coins = 30;
  seeds = 5;
  observer_enabled = true;
  npc_cursor = 0;
  notice = "Um novo dia comeca. Integre os moradores e observe suas decisoes.";
  next_task_number = 1;
  next_event_number = 1;
  agents: AgentCatalogEntry[] = this.builtInAgents.map((agent) => ({ ...agent }));
  controller_options: AgentCatalogEntry[] = this.builtInAgents
    .filter((agent) => agent.can_control)
    .map((agent) => ({ ...agent }));
  village_map = {
    width: 3,
    height: 3,
    designer: "Agente Cartografo",
    limits: { houses: 4, farms: 4, hotel_rooms: 8 },
    locations: [
      { id: "house-1", name: "Casa do Carvalho", type: "house", x: 1, y: 1 },
      { id: "house-2", name: "Casa do Arroio", type: "house", x: 2, y: 1 },
      { id: "house-3", name: "Casa da Colina", type: "house", x: 3, y: 1 },
      { id: "house-4", name: "Casa do Prado", type: "house", x: 1, y: 2 },
      { id: "farm-1", name: "Fazenda do Vale", type: "farm", x: 2, y: 2 },
      { id: "farm-2", name: "Fazenda das Pedras", type: "farm", x: 3, y: 2 },
      { id: "farm-3", name: "Fazenda do Bosque", type: "farm", x: 1, y: 3 },
      { id: "farm-4", name: "Fazenda das Flores", type: "farm", x: 2, y: 3 },
      { id: "hotel", name: "Hotel das Estacoes", type: "hotel", x: 3, y: 3, rooms: 8 },
    ],
  };
  plots = ["plot-1", "plot-2", "plot-3"].map((id) => ({
    id,
    crop: null as string | null,
    days_to_harvest: null as number | null,
    watered_today: false,
  }));
  tasks: Array<{ id: string; title: string; npc_id: string; status: "in_progress" | "done" }> = [];
  events: Array<{ id: string; day: number; time: string; type: string; description: string; participants: string[] }> = [];

  npcs: Npc[] = [
    this.createNpc("claude", "Claude", "Planejamento e apoio a fazenda", "Organizador comunitario", 38,
      "Conhecer as necessidades dos moradores", "Ajudar a comunidade a planejar projetos coletivos", true, "claude", null),
    this.createNpc("liora", "Liora Vento", "Observadora do ceu que mapeia trilhas.", "Cartografa", 27,
      "Registrar mudancas no ceu e no terreno", "Compartilhar conhecimentos sobre cartografia", true, null, "house-1"),
    this.createNpc("bento", "Bento Raiz", "Cuida de sementes e aprende sobre o solo.", "Agricultor e pesquisador do solo", 41,
      "Descobrir como a qualidade do solo afeta as colheitas", "Compartilhar conhecimentos sobre solo", true, null, "house-2"),
    this.createNpc("nemi", "Nemi Caldeira", "Inventa mecanismos e conserta ferramentas.", "Inventora", 23,
      "Criar uma ferramenta que reduza o desperdicio de agua", "Compartilhar conhecimentos sobre inventos", true, null, "house-3"),
    this.createNpc("dara", "Dara Junco", "Cozinheira viajante que acolhe quem chega.", "Cozinheira e anfitria", 34,
      "Reunir receitas e historias de viajantes", "Compartilhar conhecimentos sobre hospitalidade", true, null, "house-4"),
  ];

  configureCustomAgents(
    customAgents: Array<Omit<AgentCatalogEntry, "role" | "can_control">>,
  ) {
    const builtInAgents = this.builtInAgents.map((agent) => ({ ...agent }));
    const discoveredAgents = customAgents.map((agent) => ({
      ...agent,
      role: agent.description,
      can_control: true,
    }));
    this.agents = [...builtInAgents, ...discoveredAgents];
    this.controller_options = this.agents
      .filter((agent) => agent.can_control)
      .map((agent) => ({ ...agent }));
  }

  private createNpc(
    id: string,
    name: string,
    role: string,
    profession: string,
    age: number,
    currentGoal: string,
    futureGoal: string,
    manuallyIntegrated: boolean,
    controllerAgentId: string | null,
    homeId: string | null,
  ): Npc {
    return {
      id, name, role, provider: this.provider,
      controller_agent_id: controllerAgentId,
      manually_integrated: manuallyIntegrated,
      home_id: homeId,
      current_task_id: null,
      routine: [[6, 9, "Observando a vila"], [9, 12, "Trabalhando"], [12, 14, "Almocando"], [14, 17, "Pesquisando"], [17, 21, "Conversando na praca"], [21, 24, "Descansando"]],
      mind: {
        age, profession,
        personality: { curiosidade: 0.7, sociabilidade: 0.6, cautela: 0.5 },
        short_term_memory: [],
        long_term_memory: [],
        relationships: [],
        current_goals: [{ description: currentGoal, horizon: "current", status: "active", progress: 0 }],
        future_goals: [{ description: futureGoal, horizon: "future", status: "active", progress: 0 }],
        inventory: { caderno: 1 },
        emotion: "curioso",
        emotion_intensity: 0.5,
        thought: "Estou observando a vila e decidindo meus proximos passos.",
        next_action: "Observar o que acontece ao redor",
        current_activity: "Observando a vila",
        current_task: null,
        task_history: [],
        research: null,
        history: [],
        provider_status: "unknown",
        provider_error: null,
        last_decision_at: null,
      },
    };
  }

  findNpc(id: string): Npc | undefined {
    return this.npcs.find((npc) => npc.id === id);
  }

  context(npc: Npc) {
    return {
      world: { day: this.day, time: `${String(this.hour).padStart(2, "0")}:00`, weather: this.weather, recent_events: this.events.slice(0, 10) },
      npc: {
        id: npc.id, name: npc.name, age: npc.mind.age, profession: npc.mind.profession,
        personality: npc.mind.personality, emotion: npc.mind.emotion, emotion_intensity: npc.mind.emotion_intensity,
        preferred_routine: npc.routine.map(([start, end, suggestion]) => ({ start, end, suggestion })),
        current_goals: npc.mind.current_goals, future_goals: npc.mind.future_goals,
        relationships: npc.mind.relationships, inventory: npc.mind.inventory,
        memory: npc.mind.short_term_memory.slice(0, 12), research: npc.mind.research,
        current_task: npc.mind.current_task, current_activity: npc.mind.current_activity, next_action: npc.mind.next_action,
      },
      other_residents: this.npcs.filter((item) => item.id !== npc.id).map((item) => ({
        id: item.id, name: item.name, profession: item.mind.profession, emotion: item.mind.emotion, current_activity: item.mind.current_activity,
      })),
    };
  }

  applyDecision(npc: Npc, decision: AgentDecision) {
    if (!decision?.thought || !decision.action) throw new Error("A decisao do provedor de IA nao corresponde ao formato esperado.");
    if (decision.action === "talk") {
      if (!decision.interaction_target_id || decision.interaction_target_id === npc.id ||
          !decision.dialogue || !this.findNpc(decision.interaction_target_id)) {
        throw new Error("A decisao de conversa precisa indicar outro morador e uma fala.");
      }
    }
    if (decision.action === "research" && (!decision.research_topic || !decision.research_question)) {
      throw new Error("A decisao de pesquisa precisa informar topico e pergunta.");
    }

    const mind = npc.mind;
    mind.thought = decision.thought;
    mind.emotion = decision.emotion || mind.emotion;
    mind.emotion_intensity = Math.max(0, Math.min(1, Number(decision.emotion_intensity) || 0));
    mind.next_action = decision.next_action;
    mind.provider_status = "online";
    mind.provider_error = null;
    mind.last_decision_at = new Date().toISOString();
    if (decision.current_goal) mind.current_goals.unshift({ description: decision.current_goal, horizon: "current", status: "active", progress: 0 });
    if (decision.future_goal && !mind.future_goals.some((goal) => goal.description === decision.future_goal)) {
      mind.future_goals.unshift({ description: decision.future_goal, horizon: "future", status: "active", progress: 0 });
    }
    mind.current_goals = mind.current_goals.slice(0, 20);
    mind.future_goals = mind.future_goals.slice(0, 20);

    const memory: MemoryRecord = {
      text: decision.memory || decision.thought,
      day: this.day,
      occurred_at: new Date().toISOString(),
      source: decision.action,
      importance: Math.max(1, Math.min(5, Number(decision.importance) || 3)),
    };
    mind.short_term_memory.unshift(memory);
    mind.short_term_memory = mind.short_term_memory.slice(0, 30);
    if (memory.importance >= 4) mind.long_term_memory.unshift(memory);
    mind.long_term_memory = mind.long_term_memory.slice(0, 100);
    mind.history.unshift(`Dia ${this.day}, ${String(this.hour).padStart(2, "0")}:00 - ${decision.thought}`);
    mind.history = mind.history.slice(0, 100);

    if (decision.action === "talk") {
      const target = this.findNpc(decision.interaction_target_id!)!;
      this.addRelationship(mind.relationships, target.id, decision.relationship_effect);
      this.addRelationship(target.mind.relationships, npc.id, decision.relationship_effect);
      const interaction = `${npc.name}: "${decision.dialogue}"`;
      mind.short_term_memory.unshift({ text: `Conversei com ${target.name}: ${decision.dialogue}`, day: this.day, occurred_at: new Date().toISOString(), source: "conversation", importance: 3 });
      target.mind.short_term_memory.unshift({ text: `${npc.name} disse: "${decision.dialogue}"`, day: this.day, occurred_at: new Date().toISOString(), source: "conversation", importance: 3 });
      mind.current_activity = `Conversando com ${target.name}`;
      this.addEvent("conversation", `${npc.name} conversou com ${target.name}. ${interaction}`, [npc.id, target.id]);
    } else if (decision.action === "research") {
      mind.research = {
        topic: decision.research_topic!,
        question: decision.research_question!,
        progress: Math.max(0, Math.min(1, Number(decision.research_progress) || 0)),
        status: "in_progress",
        findings: decision.research_finding ? [decision.research_finding] : [],
        updated_day: this.day,
      };
      mind.current_task = { title: `Pesquisar ${decision.research_topic}`, action: "research", status: "in_progress", started_day: this.day, updated_day: this.day };
      mind.current_activity = `Pesquisando: ${decision.research_topic}`;
      this.addEvent("research", `${npc.name}: ${decision.next_action}`, [npc.id]);
    } else {
      mind.current_activity = decision.action === "work" ? `Trabalhando: ${decision.next_action}` :
        decision.action === "explore" ? `Explorando: ${decision.next_action}` :
        decision.action === "rest" ? "Descansando" : decision.next_action;
      this.addEvent(decision.action, `${npc.name}: ${decision.next_action}`, [npc.id]);
    }
  }

  private addRelationship(list: Relationship[], npcId: string, effect: "positive" | "neutral" | "negative") {
    let relationship = list.find((item) => item.npc_id === npcId);
    if (!relationship) {
      relationship = { npc_id: npcId, trust: 0, affinity: 0, rivalry: 0, last_interaction: null };
      list.push(relationship);
    }
    if (effect === "positive") relationship.affinity += 2;
    if (effect === "negative") relationship.rivalry += 2;
    relationship.trust += effect === "positive" ? 1 : effect === "negative" ? -1 : 0;
    relationship.last_interaction = new Date().toISOString();
  }

  addEvent(type: string, description: string, participants: string[]) {
    this.events.unshift({ id: `event-${this.next_event_number++}`, day: this.day, time: `${String(this.hour).padStart(2, "0")}:00`, type, description, participants });
    this.events = this.events.slice(0, 1000);
  }

  advanceTime() {
    this.hour += 1;
    if (this.hour >= 24) {
      this.hour = 6;
      this.day += 1;
      for (const plot of this.plots) {
        if (plot.crop && plot.watered_today && plot.days_to_harvest) plot.days_to_harvest -= 1;
        plot.watered_today = false;
      }
      this.notice = `Dia ${this.day}: a horta foi atualizada.`;
    } else {
      this.notice = "O tempo passou uma hora.";
    }
    this.addEvent("time", this.notice, []);
  }

  snapshot() {
    return JSON.stringify({
      schemaVersion: 1, day: this.day, hour: this.hour, weather: this.weather, coins: this.coins, seeds: this.seeds,
      plots: this.plots, npcs: this.npcs, tasks: this.tasks, map: this.village_map, agents: this.agents,
      controllerOptions: this.controller_options, events: this.events, nextTaskNumber: this.next_task_number,
      nextEventNumber: this.next_event_number, observerEnabled: this.observer_enabled, npcCursor: this.npc_cursor, notice: this.notice,
    });
  }

  restore(payload: string) {
    const snapshot = JSON.parse(payload);
    if (snapshot.schemaVersion !== 1) throw new Error("Versao de snapshot nao suportada.");
    this.day = snapshot.day; this.hour = snapshot.hour; this.weather = snapshot.weather;
    this.coins = snapshot.coins; this.seeds = snapshot.seeds; this.plots = snapshot.plots;
    this.npcs = snapshot.npcs; this.tasks = snapshot.tasks; this.village_map = snapshot.map;
    for (const npc of this.npcs) npc.provider = this.provider;
    this.agents = snapshot.agents; this.controller_options = snapshot.controllerOptions;
    this.events = snapshot.events; this.next_task_number = snapshot.nextTaskNumber;
    this.next_event_number = snapshot.nextEventNumber; this.observer_enabled = snapshot.observerEnabled;
    this.npc_cursor = snapshot.npcCursor; this.notice = snapshot.notice;
  }

  state() {
    const tasksById = new Map(this.tasks.map((task) => [task.id, task]));
    const agentNames = new Map(this.agents.map((agent) => [agent.id, agent.name]));
    return {
      day: this.day, time: `${String(this.hour).padStart(2, "0")}:00`, weather: this.weather, coins: this.coins, seeds: this.seeds,
      plots: this.plots, map: this.village_map, agents: this.agents, controller_options: this.controller_options,
      events: this.events.slice(0, 100), observer_enabled: this.observer_enabled,
      npcs: this.npcs.map((npc) => ({
        id: npc.id, name: npc.name, provider: npc.provider, role: npc.role,
        activity: npc.current_task_id ? tasksById.get(npc.current_task_id)?.title : npc.mind.current_activity,
        available: Boolean(npc.controller_agent_id) && this.hour >= 9 && this.hour < 17 && !npc.current_task_id,
        current_task: npc.current_task_id ? tasksById.get(npc.current_task_id)?.title ?? null : null,
        controller_agent_id: npc.controller_agent_id,
        controller_agent_name: npc.controller_agent_id ? agentNames.get(npc.controller_agent_id) ?? null : null,
        integration_status: !npc.manually_integrated ? "automatic" : npc.controller_agent_id ? "integrated" : "pending",
        home_id: npc.home_id, age: npc.mind.age, profession: npc.mind.profession, personality: npc.mind.personality,
        short_term_memory: npc.mind.short_term_memory, long_term_memory: npc.mind.long_term_memory,
        emotion: npc.mind.emotion, emotion_intensity: npc.mind.emotion_intensity,
        current_goals: npc.mind.current_goals, future_goals: npc.mind.future_goals,
        relationships: npc.mind.relationships, inventory: npc.mind.inventory,
        agent_task: npc.mind.current_task, task_history: npc.mind.task_history,
        thought: npc.mind.thought, next_action: npc.mind.next_action, current_activity: npc.mind.current_activity,
        research: npc.mind.research, history: npc.mind.history, provider_status: npc.mind.provider_status,
        provider_error: npc.mind.provider_error, last_decision_at: npc.mind.last_decision_at,
        integration: npc.mind.provider_status, live_execution_enabled: npc.mind.provider_status === "online",
      })),
      tasks: this.tasks, notice: this.notice,
    };
  }
}
