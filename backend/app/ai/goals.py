from app.ai.models import AgentGoal
from app.ai.models import AgentMind


class GoalSystem:
    def apply(
        self,
        mind: AgentMind,
        description: str,
        future_description: str | None = None,
    ) -> None:
        active_goal = next(
            (goal for goal in mind.current_goals if goal.status == "active"),
            None,
        )
        if active_goal and active_goal.description == description:
            return
        if active_goal:
            active_goal.status = "paused"
        mind.current_goals.insert(0, AgentGoal(description=description))
        del mind.current_goals[5:]
        if future_description and not any(
            goal.description == future_description and goal.status == "active"
            for goal in mind.future_goals
        ):
            mind.future_goals.insert(
                0,
                AgentGoal(description=future_description, horizon="future"),
            )
            del mind.future_goals[10:]
