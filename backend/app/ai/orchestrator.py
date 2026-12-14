from datetime import datetime
from datetime import timezone

from app.ai.decision import AgentDecision
from app.ai.dialogue import DialogueSystem
from app.ai.emotion import EmotionSystem
from app.ai.goals import GoalSystem
from app.ai.memory import MemorySystem
from app.ai.models import AgentMind
from app.ai.personality import PersonalitySystem
from app.ai.providers.base import DecisionProvider
from app.ai.relationships import RelationshipSystem
from app.ai.research import ResearchSystem
from app.ai.providers.ollama import OllamaError
from app.ai.providers.ollama import OllamaResponseError
from app.ai.tasks import TaskSystem


class AgentDecisionService:
    def __init__(
        self,
        provider: DecisionProvider,
        memory_system: MemorySystem | None = None,
    ) -> None:
        self.provider = provider
        self.memory_system = memory_system or MemorySystem()
        self.emotion_system = EmotionSystem()
        self.goal_system = GoalSystem()
        self.personality_system = PersonalitySystem()
        self.relationship_system = RelationshipSystem()
        self.dialogue_system = DialogueSystem(
            self.memory_system,
            self.relationship_system,
        )
        self.research_system = ResearchSystem(self.memory_system)
        self.task_system = TaskSystem()

    async def advance(self, world, npc) -> AgentDecision:
        try:
            decision = await self.provider.decide(self._context(world, npc))
            self._validate_decision(world, npc, decision)
        except OllamaError as error:
            npc.mind.provider_status = "unavailable"
            npc.mind.provider_error = str(error)
            raise

        self._apply(world, npc, decision)
        return decision

    async def status(self) -> dict:
        try:
            return await self.provider.status()
        except OllamaError as error:
            return {
                "provider": "ollama",
                "model": self.provider.model,
                "available": False,
                "service_available": False,
                "error": str(error),
            }

    def _context(self, world, npc) -> dict:
        mind: AgentMind = npc.mind
        query = " ".join(
            [goal.description for goal in mind.current_goals]
            + [goal.description for goal in mind.future_goals]
        )
        return {
            "world": {
                "day": world.day,
                "time": f"{world.hour:02d}:00",
                "weather": world.weather,
                "recent_events": world.events[:10],
            },
            "npc": {
                "id": npc.id,
                "name": npc.name,
                "age": mind.age,
                "profession": mind.profession,
                "personality": self.personality_system.traits_for_context(mind.personality),
                "emotion": mind.emotion,
                "emotion_intensity": mind.emotion_intensity,
                "preferred_routine": [
                    {"start": start, "end": end, "suggestion": activity}
                    for start, end, activity in npc.routine
                ],
                "current_goals": [goal.__dict__ for goal in mind.current_goals],
                "future_goals": [goal.__dict__ for goal in mind.future_goals],
                "relationships": [relationship.__dict__ for relationship in mind.relationships],
                "inventory": mind.inventory,
                "memory": [
                    record.__dict__
                    for record in self.memory_system.relevant(mind, query or mind.profession)
                ],
                "research": mind.research.__dict__ if mind.research else None,
                "current_task": mind.current_task.__dict__ if mind.current_task else None,
                "current_activity": mind.current_activity,
                "next_action": mind.next_action,
            },
            "other_residents": [
                {
                    "id": resident.id,
                    "name": resident.name,
                    "profession": resident.mind.profession,
                    "emotion": resident.mind.emotion,
                    "current_activity": resident.mind.current_activity,
                }
                for resident in world.npcs
                if resident.id != npc.id
            ],
        }

    def _validate_decision(self, world, npc, decision: AgentDecision) -> None:
        if decision.action == "talk":
            target_id = decision.interaction_target_id
            if not target_id or target_id == npc.id or not decision.dialogue:
                raise OllamaResponseError(
                    "A decisão de conversa precisa indicar outro morador e uma fala."
                )
            if not any(resident.id == target_id for resident in world.npcs):
                raise OllamaResponseError("A decisão indicou um morador que não existe.")
        if decision.action == "research" and (
            not decision.research_topic or not decision.research_question
        ):
            raise OllamaResponseError(
                "A decisão de pesquisa precisa informar tópico e pergunta."
            )

    def _apply(self, world, npc, decision: AgentDecision) -> None:
        mind = npc.mind
        mind.thought = decision.thought
        self.emotion_system.apply(
            mind,
            decision.emotion,
            decision.emotion_intensity,
        )
        mind.next_action = decision.next_action
        mind.current_activity = self._activity_label(decision)
        mind.provider_status = "online"
        mind.provider_error = None
        mind.last_decision_at = datetime.now(timezone.utc).isoformat()
        self.goal_system.apply(
            mind,
            decision.current_goal,
            decision.future_goal,
        )
        self.task_system.apply(mind, decision, world.day)

        self.memory_system.record(
            mind,
            decision.memory,
            world.day,
            source=decision.action,
            importance=decision.importance,
        )
        mind.history.insert(0, f"Dia {world.day}, {world.hour:02d}:00 — {decision.thought}")
        del mind.history[100:]

        if decision.action == "talk":
            self.dialogue_system.apply(world, npc, decision)
        if decision.action == "research":
            self.research_system.apply(mind, decision, world.day)

        if decision.action != "talk":
            world.add_event(
                event_type=decision.action,
                description=f"{npc.name}: {decision.next_action}",
                participants=[npc.id],
            )

    @staticmethod
    def _activity_label(decision: AgentDecision) -> str:
        if decision.action == "talk":
            return "Conversando com outro morador"
        if decision.action == "research":
            return f"Pesquisando: {decision.research_topic}"
        if decision.action == "work":
            return f"Trabalhando: {decision.next_action}"
        if decision.action == "explore":
            return f"Explorando: {decision.next_action}"
        return "Descansando"
