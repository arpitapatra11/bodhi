from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings

settings = Settings.from_env()
app = FastAPI(title="Bodhi")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.allowed_origin],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-Admin-Token"],
)


def get_llm():
    raise NotImplementedError  # wired up with the first model endpoint (Task 5)


def get_event_store():
    raise NotImplementedError  # Task 8


@app.get("/health")
def health():
    return {"status": "ok"}
