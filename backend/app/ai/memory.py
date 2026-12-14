from datetime import datetime
from datetime import timezone

from app.ai.models import AgentMind
from app.ai.models import MemoryRecord


class MemorySystem:
    short_term_limit = 20
    long_term_limit = 100

    def record(
        self,
        mind: AgentMind,
        text: str,
        day: int,
        source: str,
        importance: int = 1,
    ) -> MemoryRecord:
        memory = MemoryRecord(
            text=text,
            day=day,
            occurred_at=datetime.now(timezone.utc).isoformat(),
            source=source,
            importance=max(1, min(5, importance)),
        )
        mind.short_term_memory.insert(0, memory)
        if memory.importance >= 4:
            mind.long_term_memory.insert(0, memory)
        while len(mind.short_term_memory) > self.short_term_limit:
            archived = mind.short_term_memory.pop()
            if archived.importance >= 3:
                mind.long_term_memory.append(archived)
        del mind.long_term_memory[self.long_term_limit :]
        return memory

    def relevant(
        self,
        mind: AgentMind,
        query: str,
        limit: int = 5,
    ) -> list[MemoryRecord]:
        terms = {term.casefold() for term in query.split() if len(term) > 2}
        memories = mind.short_term_memory + mind.long_term_memory
        ranked = sorted(
            enumerate(memories),
            key=lambda item: (
                len(terms.intersection(item[1].text.casefold().split())),
                item[1].importance,
                -item[0],
            ),
            reverse=True,
        )
        return [memory for _, memory in ranked[:limit]]
