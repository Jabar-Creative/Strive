"""`POST /v1/interview` — umpan balik wawancara terpandu, Mastery Track (MT-02).

Jalur dikunci `JALUR_AI` di sisi Node (isu #132). `job_id` diterima sebagai
bagian amplop tapi tidak dipakai: penulisan `ai_jobs` hanya di sisi Node
(aturan keras 8).
"""

from collections.abc import Callable
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.auth import butuh_token_core
from app.pipelines.llm import LlmKlien, buat_klien_dari_settings
from app.pipelines.mastery import HasilMastery, MasukanWawancara, feedback_wawancara

router = APIRouter(prefix="/v1", tags=["interview"], dependencies=[Depends(butuh_token_core)])


class InterviewRequest(BaseModel):
    job_id: UUID
    input: MasukanWawancara


def pabrik_klien_llm() -> Callable[[], LlmKlien]:
    # Pabrik, bukan klien jadi — alasan yang sama dengan routers/prompt.py:
    # validasi badan (422) harus mendahului 503 kunci vendor kosong.
    return buat_klien_dari_settings


@router.post("/interview", response_model=HasilMastery)
async def jalankan_interview(
    job: InterviewRequest, pabrik: Callable[[], LlmKlien] = Depends(pabrik_klien_llm)
) -> HasilMastery:
    return await feedback_wawancara(job.input, pabrik())
