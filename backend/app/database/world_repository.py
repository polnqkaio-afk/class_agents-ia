from sqlalchemy.orm import sessionmaker
from sqlalchemy.exc import SQLAlchemyError

from app.database.models import GameWorldSnapshot
from app.database.session import SessionLocal


class WorldRepository:
    def __init__(self, session_factory: sessionmaker = SessionLocal) -> None:
        self.session_factory = session_factory

    def load(self) -> dict | None:
        session = self.session_factory()
        try:
            snapshot = session.get(GameWorldSnapshot, "main")
            return snapshot.payload if snapshot else None
        finally:
            session.close()

    def save(self, payload: dict) -> None:
        session = self.session_factory()
        try:
            snapshot = session.get(GameWorldSnapshot, "main")
            if snapshot is None:
                snapshot = GameWorldSnapshot(id="main", payload=payload)
                session.add(snapshot)
            else:
                snapshot.payload = payload
            session.commit()
        except SQLAlchemyError:
            session.rollback()
            raise
        finally:
            session.close()
