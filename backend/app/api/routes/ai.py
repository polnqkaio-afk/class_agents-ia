from fastapi import APIRouter
from fastapi import HTTPException
from fastapi import Request

from app.ai.providers.ollama import OllamaError
from app.game.world import GameRuleError
from app.game.world import world


router = APIRouter(prefix="/ai", tags=["AI Control Center"])


@router.get("/status")
async def get_ai_status(request: Request):
    return await request.app.state.ai_decision_service.status()


@router.get("/npcs")
async def list_npc_agents():
    return world.state()["npcs"]


@router.get("/npcs/{npc_id}")
async def get_npc_agent(npc_id: str):
    npc = next((item for item in world.state()["npcs"] if item["id"] == npc_id), None)
    if npc is None:
        raise HTTPException(status_code=404, detail="NPC não encontrado.")
    return npc


@router.get("/events")
async def list_agent_events():
    return world.events[:100]


@router.post("/npcs/{npc_id}/think")
async def advance_npc_agent(npc_id: str, request: Request):
    try:
        return await request.app.state.autonomy_runner.advance_npc(npc_id)
    except GameRuleError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    except OllamaError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
