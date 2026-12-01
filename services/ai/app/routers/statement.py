"""`POST /v1/statement` — review personal statement, Mastery Track (MT-03).

Jalur dikunci `JALUR_AI` di sisi Node (isu #132). Penulisan `ai_jobs` hanya
di sisi Node (aturan keras 8).
"""

from collections.abc import Callable
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.auth import butuh_token_core
from app.pipelines.llm import LlmKlien, buat_klien_dari_settings
from app.pipelines.mastery import HasilMastery, MasukanStatement, review_statement

router = APIRouter(prefix="/v1", tags=["statement"], dependencies=[Depends(butuh_token_core)])


class StatementRequest(BaseModel):
    job_id: UUID
    input: MasukanStatement


def pabrik_klien_llm() -> Callable[[], LlmKlien]:
    return buat_klien_dari_settings


@router.post("/statement", response_model=HasilMastery)
async def jalankan_statement(
    job: StatementRequest, pabrik: Callable[[], LlmKlien] = Depends(pabrik_klien_llm)
) -> HasilMastery:
    return await review_statement(job.input, pabrik())
