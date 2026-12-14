from app.ai.decision import AgentDecision
from app.ai.memory import MemorySystem
from app.ai.relationships import RelationshipSystem


class DialogueSystem:
    def __init__(
        self,
        memory_system: MemorySystem,
        relationship_system: RelationshipSystem,
    ) -> None:
        self.memory_system = memory_system
        self.relationship_system = relationship_system

    def apply(self, world, npc, decision: AgentDecision) -> None:
        target = world.find_npc(decision.interaction_target_id)
        interaction = f'{npc.name} disse a {target.name}: "{decision.dialogue}"'
        self.memory_system.record(
            npc.mind,
            interaction,
            world.day,
            source="conversation",
            importance=3,
        )
        self.memory_system.record(
            target.mind,
            f'{target.name} ouviu {npc.name}: "{decision.dialogue}"',
            world.day,
            source="conversation",
            importance=3,
        )
        self.relationship_system.record_interaction(
            npc.mind,
            target.mind,
            target.id,
            npc.id,
            world.day,
            decision.relationship_effect,
        )
        world.add_event(
            event_type="conversation",
            description=interaction,
            participants=[npc.id, target.id],
        )
