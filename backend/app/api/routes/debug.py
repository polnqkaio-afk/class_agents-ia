from fastapi import APIRouter

from app.game.world import world


router = APIRouter(prefix="/debug", tags=["debug"])


@router.get("/health")
async def health():
    state = world.state()
    return {
        "status": "ok",
        "game": "running",
        "configured_ai_providers": [
            {
                "id": npc["id"],
                "provider": npc["provider"],
                "integration": npc["integration"],
                "live_execution_enabled": npc["live_execution_enabled"],
            }
            for npc in state["npcs"]
        ],
    }
