from app.ai.decision import AgentDecision
from app.ai.models import AgentMind
from app.ai.models import AgentTask


class TaskSystem:
    def apply(self, mind: AgentMind, decision: AgentDecision, day: int) -> None:
        current = mind.current_task
        if current and current.title == decision.next_action and current.action == decision.action:
            current.updated_day = day
            return
        if current:
            current.status = "paused"
            mind.task_history.insert(0, current)
        mind.current_task = AgentTask(
            title=decision.next_action,
            action=decision.action,
            status="in_progress",
            started_day=day,
            updated_day=day,
        )
        del mind.task_history[100:]
