from pydantic import BaseModel
from pydantic import Field


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
