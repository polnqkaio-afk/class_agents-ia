from fastapi import APIRouter
from fastapi import HTTPException

from app.game.world import GameRuleError
from app.game.world import world
from app.schemas.game import TaskCreate


router = APIRouter(prefix="/game", tags=["game"])


def _run(action):
    try:
        return action()
    except GameRuleError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.get("/state")
async def get_game_state():
    return world.state()


@router.post("/time/advance")
async def advance_time():
    return world.advance_time()


@router.post("/plots/{plot_id}/plant")
async def plant(plot_id: str):
    return _run(lambda: world.plant(plot_id))


@router.post("/plots/{plot_id}/water")
async def water(plot_id: str):
    return _run(lambda: world.water(plot_id))


@router.post("/plots/{plot_id}/harvest")
async def harvest(plot_id: str):
    return _run(lambda: world.harvest(plot_id))


@router.post("/npcs/{npc_id}/tasks")
async def assign_task(npc_id: str, request: TaskCreate):
    return _run(lambda: world.assign_task(npc_id, request.title))


@router.post("/tasks/{task_id}/complete")
async def complete_task(task_id: str):
    return _run(lambda: world.complete_task(task_id))
