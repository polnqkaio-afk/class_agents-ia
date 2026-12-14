from fastapi import APIRouter
from fastapi import HTTPException
from fastapi import Request

from app.game.world import GameRuleError
from app.game.world import world
from app.schemas.game import ControllerAssignment
from app.schemas.game import ObserverModeUpdate
from app.schemas.game import TaskCreate


router = APIRouter(prefix="/game", tags=["game"])


def _run(action, repository):
    try:
        state = action()
        repository.save(world.snapshot())
        return state
    except GameRuleError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.get("/state")
async def get_game_state():
    return world.state()


@router.post("/time/advance")
async def advance_time(request: Request):
    return _run(world.advance_time, request.app.state.world_repository)


@router.post("/plots/{plot_id}/plant")
async def plant(plot_id: str, request: Request):
    return _run(lambda: world.plant(plot_id), request.app.state.world_repository)


@router.post("/plots/{plot_id}/water")
async def water(plot_id: str, request: Request):
    return _run(lambda: world.water(plot_id), request.app.state.world_repository)


@router.post("/plots/{plot_id}/harvest")
async def harvest(plot_id: str, request: Request):
    return _run(lambda: world.harvest(plot_id), request.app.state.world_repository)


@router.post("/npcs/{npc_id}/tasks")
async def assign_task(npc_id: str, body: TaskCreate, request: Request):
    return _run(
        lambda: world.assign_task(npc_id, body.title),
        request.app.state.world_repository,
    )


@router.put("/npcs/{npc_id}/controller")
async def assign_controller(npc_id: str, body: ControllerAssignment, request: Request):
    return _run(
        lambda: world.assign_controller(npc_id, body.agent_id),
        request.app.state.world_repository,
    )


@router.put("/observer")
async def set_observer_mode(body: ObserverModeUpdate, request: Request):
    return _run(
        lambda: world.set_observer_mode(body.enabled),
        request.app.state.world_repository,
    )


@router.post("/tasks/{task_id}/complete")
async def complete_task(task_id: str, request: Request):
    return _run(
        lambda: world.complete_task(task_id),
        request.app.state.world_repository,
    )
