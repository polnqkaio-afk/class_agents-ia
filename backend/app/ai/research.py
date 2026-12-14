from app.ai.decision import AgentDecision
from app.ai.memory import MemorySystem
from app.ai.models import AgentMind
from app.ai.models import ResearchProject


class ResearchSystem:
    def __init__(self, memory_system: MemorySystem) -> None:
        self.memory_system = memory_system

    def apply(self, mind: AgentMind, decision: AgentDecision, day: int) -> None:
        topic = decision.research_topic
        question = decision.research_question
        if not mind.research or mind.research.topic != topic:
            mind.research = ResearchProject(
                topic=topic,
                question=question,
                updated_day=day,
            )
        research = mind.research
        research.question = question
        research.progress = min(100, research.progress + decision.research_progress * 20)
        research.updated_day = day
        if decision.research_finding:
            research.findings.insert(0, decision.research_finding)
            del research.findings[20:]
        if research.progress >= 100:
            research.status = "completed"
            if research.findings:
                self.memory_system.record(
                    mind,
                    f"Pesquisa concluída sobre {research.topic}: {research.findings[0]}",
                    day,
                    source="research",
                    importance=5,
                )
