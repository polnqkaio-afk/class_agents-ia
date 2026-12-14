from dataclasses import asdict
from dataclasses import dataclass
from dataclasses import field


@dataclass
class MemoryRecord:
    text: str
    day: int
    occurred_at: str
    source: str
    importance: int = 1

    @classmethod
    def from_dict(cls, data: dict) -> "MemoryRecord":
        return cls(
            text=str(data["text"]),
            day=int(data["day"]),
            occurred_at=str(data["occurred_at"]),
            source=str(data["source"]),
            importance=int(data.get("importance", 1)),
        )


@dataclass
class AgentGoal:
    description: str
    horizon: str = "current"
    status: str = "active"
    progress: float = 0.0

    @classmethod
    def from_dict(cls, data: dict) -> "AgentGoal":
        return cls(
            description=str(data["description"]),
            horizon=str(data.get("horizon", "current")),
            status=str(data.get("status", "active")),
            progress=float(data.get("progress", 0.0)),
        )


@dataclass
class AgentRelationship:
    npc_id: str
    trust: int = 0
    affinity: int = 0
    rivalry: int = 0
    last_interaction: str | None = None

    @classmethod
    def from_dict(cls, data: dict) -> "AgentRelationship":
        return cls(
            npc_id=str(data["npc_id"]),
            trust=int(data.get("trust", 0)),
            affinity=int(data.get("affinity", 0)),
            rivalry=int(data.get("rivalry", 0)),
            last_interaction=data.get("last_interaction"),
        )


@dataclass
class AgentTask:
    title: str
    action: str
    status: str
    started_day: int
    updated_day: int

    @classmethod
    def from_dict(cls, data: dict) -> "AgentTask":
        return cls(
            title=str(data["title"]),
            action=str(data["action"]),
            status=str(data.get("status", "in_progress")),
            started_day=int(data.get("started_day", 1)),
            updated_day=int(data.get("updated_day", 1)),
        )


@dataclass
class ResearchProject:
    topic: str
    question: str
    progress: int = 0
    status: str = "active"
    findings: list[str] = field(default_factory=list)
    updated_day: int = 1

    @classmethod
    def from_dict(cls, data: dict) -> "ResearchProject":
        return cls(
            topic=str(data["topic"]),
            question=str(data["question"]),
            progress=int(data.get("progress", 0)),
            status=str(data.get("status", "active")),
            findings=[str(item) for item in data.get("findings", [])],
            updated_day=int(data.get("updated_day", 1)),
        )


@dataclass
class AgentMind:
    age: int = 30
    profession: str = "Morador"
    personality: dict[str, float] = field(default_factory=dict)
    short_term_memory: list[MemoryRecord] = field(default_factory=list)
    long_term_memory: list[MemoryRecord] = field(default_factory=list)
    emotion: str = "neutro"
    emotion_intensity: float = 0.0
    current_goals: list[AgentGoal] = field(default_factory=list)
    future_goals: list[AgentGoal] = field(default_factory=list)
    relationships: list[AgentRelationship] = field(default_factory=list)
    current_task: AgentTask | None = None
    task_history: list[AgentTask] = field(default_factory=list)
    inventory: dict[str, int] = field(default_factory=dict)
    thought: str = "Aguardando uma decisão do agente."
    next_action: str = "Observar a vila e avaliar prioridades."
    current_activity: str = "Aguardando decisão do agente."
    research: ResearchProject | None = None
    history: list[str] = field(default_factory=list)
    provider_status: str = "not_checked"
    provider_error: str | None = None
    last_decision_at: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "AgentMind":
        research_data = data.get("research")
        return cls(
            age=int(data.get("age", 30)),
            profession=str(data.get("profession", "Morador")),
            personality={
                str(key): float(value)
                for key, value in data.get("personality", {}).items()
            },
            short_term_memory=[
                MemoryRecord.from_dict(item)
                for item in data.get("short_term_memory", [])
            ],
            long_term_memory=[
                MemoryRecord.from_dict(item)
                for item in data.get("long_term_memory", [])
            ],
            emotion=str(data.get("emotion", "neutro")),
            emotion_intensity=float(data.get("emotion_intensity", 0.0)),
            current_goals=[
                AgentGoal.from_dict(item)
                for item in data.get("current_goals", [])
            ],
            future_goals=[
                AgentGoal.from_dict(item)
                for item in data.get("future_goals", [])
            ],
            relationships=[
                AgentRelationship.from_dict(item)
                for item in data.get("relationships", [])
            ],
            current_task=(
                AgentTask.from_dict(data["current_task"])
                if data.get("current_task")
                else None
            ),
            task_history=[
                AgentTask.from_dict(item)
                for item in data.get("task_history", [])
            ],
            inventory={
                str(key): int(value)
                for key, value in data.get("inventory", {}).items()
            },
            thought=str(data.get("thought", "Aguardando uma decisão do agente.")),
            next_action=str(data.get("next_action", "Observar a vila e avaliar prioridades.")),
            current_activity=str(data.get("current_activity", "Aguardando decisão do agente.")),
            research=ResearchProject.from_dict(research_data) if research_data else None,
            history=[str(item) for item in data.get("history", [])],
            provider_status=str(data.get("provider_status", "not_checked")),
            provider_error=data.get("provider_error"),
            last_decision_at=data.get("last_decision_at"),
        )
