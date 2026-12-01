"""Konfigurasi AI service.

Hanya membaca variabel yang BENAR-BENAR dipakai service ini, sesuai
docs/PRD.md §19.2. Kredensial datang HANYA dari environment variable —
tidak pernah di kode, tidak pernah di log (docs/PRD.md §12 aturan 2).
"""

from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BAWAAN_LLM_BASE_URL = "https://api.openai.com/v1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    # ── Core ────────────────────────────────────────────────────────────
    NODE_ENV: Literal["development", "production"] = "development"
    APP_URL: str = "http://localhost:3000"
    API_URL: str = "http://localhost:3001"

    # Cache hasil LLM: SHA-256(sumber + parameter + prompt_version), TTL 7 hari
    # (docs/PRD.md §12.3, §9.4 kunci `ai:cache:{sha256}`).
    REDIS_URL: str = "redis://localhost:6379"

    # ── LLM ─────────────────────────────────────────────────────────────
    # `demo` = mode demo (docs/PLAN-RAMPUNG.md): tanpa vendor, keluaran
    # disusun dari masukan. Ditolak bersamaan dengan kunci vendor asli —
    # pagar yang sama dengan `pastikanDemoTidakBercampur` di sisi Node.
    LLM_PROVIDER: Literal["openai", "gemini", "demo"] = "openai"
    OPENAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    LLM_MODEL: str = "gpt-4o"
    # Titik akhir API kompatibel chat/completions. Bawaan tetap OpenAI
    # resmi; variabel ini untuk verifikasi lokal ujung-ke-ujung TANPA
    # kunci vendor (stub yang menjawab bentuk yang sama), bukan untuk
    # produksi — jalur produksi tidak menyetelnya. Salah konfigurasi di
    # produksi berarti OPENAI_API_KEY dikirim sebagai Bearer ke URL itu,
    # jadi nilainya selain bawaan DI TOLAK KERAS saat NODE_ENV=production
    # (audit AI-07 C1).
    LLM_BASE_URL: str = _BAWAAN_LLM_BASE_URL

    @model_validator(mode="after")
    def _demo_tidak_bercampur(self) -> "Settings":
        if self.LLM_PROVIDER == "demo" and (self.OPENAI_API_KEY or self.GEMINI_API_KEY):
            raise ValueError(
                "LLM_PROVIDER=demo tidak boleh bersamaan dengan OPENAI_API_KEY/GEMINI_API_KEY: "
                "kosongkan kuncinya, atau pilih provider sungguhan."
            )
        return self

    @model_validator(mode="after")
    def _llm_base_url_produksi(self) -> "Settings":
        if (
            self.NODE_ENV == "production"
            and self.LLM_BASE_URL.rstrip("/") != _BAWAAN_LLM_BASE_URL
        ):
            raise ValueError(
                "LLM_BASE_URL non-bawaan ditolak di production: nilai ini hanya "
                "untuk verifikasi lokal, dan kunci API akan dikirim ke titik akhir itu."
            )
        return self

    # ── Auth service-to-service ─────────────────────────────────────────
    # HANYA Core API yang boleh memanggil service ini (item AI-01).
    AI_SERVICE_URL: str = "http://localhost:8000"
    AI_SERVICE_TOKEN: str = ""

    # ── Storage ─────────────────────────────────────────────────────────
    S3_ENDPOINT: str = "http://localhost:9000"
    S3_BUCKET_DOCUMENTS: str = "strive-documents"
    S3_BUCKET_ASSETS: str = "strive-assets"
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""

    # ── Observability ───────────────────────────────────────────────────
    SENTRY_DSN: str = ""
    LOG_LEVEL: str = "info"

    # ── Feature flag ────────────────────────────────────────────────────
    FEATURE_MASTERY_ENABLED: bool = True


@lru_cache
def get_settings() -> Settings:
    """Dibaca sekali per proses."""
    return Settings()
