import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    gemini_model: str
    allowed_origin: str
    admin_token: str
    supabase_url: str
    supabase_key: str

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ.get
        return cls(
            gemini_api_key=env("GEMINI_API_KEY", ""),
            gemini_model=env("GEMINI_MODEL", ""),
            allowed_origin=env("ALLOWED_ORIGIN", "http://localhost:5173"),
            admin_token=env("ADMIN_TOKEN", ""),
            supabase_url=env("SUPABASE_URL", ""),
            supabase_key=env("SUPABASE_KEY", ""),
        )
