from app.ai.models import AgentMind
from app.ai.models import AgentRelationship


class RelationshipSystem:
    def record_interaction(
        self,
        first: AgentMind,
        second: AgentMind,
        second_id: str,
        first_id: str,
        day: int,
        effect: str,
    ) -> None:
        first_relation = self._get_or_create(first, second_id)
        second_relation = self._get_or_create(second, first_id)
        first_relation.last_interaction = str(day)
        second_relation.last_interaction = str(day)

        if effect == "positive":
            first_relation.affinity = min(100, first_relation.affinity + 2)
            second_relation.affinity = min(100, second_relation.affinity + 2)
            first_relation.trust = min(100, first_relation.trust + 1)
            second_relation.trust = min(100, second_relation.trust + 1)
        elif effect == "negative":
            first_relation.affinity = max(-100, first_relation.affinity - 2)
            second_relation.affinity = max(-100, second_relation.affinity - 2)
            first_relation.rivalry = min(100, first_relation.rivalry + 2)
            second_relation.rivalry = min(100, second_relation.rivalry + 2)

    @staticmethod
    def _get_or_create(mind: AgentMind, other_id: str) -> AgentRelationship:
        relationship = next(
            (item for item in mind.relationships if item.npc_id == other_id),
            None,
        )
        if relationship is None:
            relationship = AgentRelationship(npc_id=other_id)
            mind.relationships.append(relationship)
        return relationship
