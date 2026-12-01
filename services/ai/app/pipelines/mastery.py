"""Pipeline Mastery Track — MT-02 (feedback wawancara), MT-03 (review statement).

Pola `structur.py`: JSON mode, validasi skema pydantic, satu percobaan ulang
dengan instruksi perbaikan, lalu 422 `LLM_OUTPUT_INVALID`. Token percobaan
yang gagal tetap diakumulasi (akuntansi biaya utuh, temuan audit AI-03).

Tanpa cache, dan itu disengaja (alasan yang sama dengan Prompt Lab): setiap
percobaan ditahan koin dan dihitung kuota oleh Node, jadi menjawab dari cache
berarti memberi hasil tanpa memotong.

Keluaran SELALU membawa `saran: true` (MT-5) — ditambahkan di sini, bukan
diminta dari model: penanda yang dijamin kode tidak bisa dilupakan model.
"""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError, field_validator

from app.core.errors import GalatLayanan
from app.pipelines.llm import LlmKlien, PemakaianLlm
from app.prompts.mastery import (
    INSTRUKSI_PERBAIKAN,
    PROMPT_VERSION_STATEMENT,
    PROMPT_VERSION_WAWANCARA,
    SYSTEM_PROMPT_STATEMENT,
    SYSTEM_PROMPT_WAWANCARA,
    permintaan_statement,
    permintaan_wawancara,
)

TEMPERATURE_MASTERY = 0.3
COST_USD_BELUM_DIHITUNG = 0.0

Program = Literal["chevening", "lpdp", "fulbright"]


def _daftar_teks(nilai: list[str]) -> list[str]:
    bersih = [x.strip() for x in nilai if isinstance(x, str) and x.strip()]
    if not bersih:
        raise ValueError("minimal satu butir")
    return bersih[:3]


class FeedbackJawaban(BaseModel):
    kekuatan: list[str]
    perbaikan: list[str]

    @field_validator("kekuatan", "perbaikan")
    @classmethod
    def _butir(cls, v: list[str]) -> list[str]:
        return _daftar_teks(v)


class FeedbackWawancara(BaseModel):
    per_jawaban: list[FeedbackJawaban]
    ringkasan: str = Field(min_length=1)


class AspekStatement(BaseModel):
    catatan: str = Field(min_length=1)
    saran: list[str]

    @field_validator("saran")
    @classmethod
    def _butir(cls, v: list[str]) -> list[str]:
        return _daftar_teks(v)


class ReviewStatement(BaseModel):
    struktur: AspekStatement
    kejelasan: AspekStatement
    bukti: AspekStatement
    kesesuaian_program: AspekStatement


class Tanya(BaseModel):
    pertanyaan: str = Field(min_length=1, max_length=500)
    jawaban: str = Field(min_length=1, max_length=3_000)


class MasukanWawancara(BaseModel):
    session_id: str
    target: Program
    qa: list[Tanya] = Field(min_length=1, max_length=10)


class MasukanStatement(BaseModel):
    session_id: str
    target: Program
    teks: str = Field(min_length=200, max_length=10_000)


class HasilMastery(BaseModel):
    """Amplop DATAR untuk `bacaHasil` Node — sama dengan `HasilPromptLab`."""

    output: dict[str, Any]
    model: str
    prompt_version: str
    input_tokens: int
    output_tokens: int
    cost_usd: float


async def _panggil_json(
    llm: LlmKlien, system: str, permintaan: str, skema: type[BaseModel]
) -> tuple[BaseModel, PemakaianLlm]:
    pemakaian: PemakaianLlm | None = None
    for tambahan in ("", "\n\n" + INSTRUKSI_PERBAIKAN):
        teks, pakai = await llm.json(system, permintaan + tambahan, TEMPERATURE_MASTERY)
        pemakaian = (
            pakai
            if pemakaian is None
            else PemakaianLlm(
                model=pakai.model,
                input_tokens=pemakaian.input_tokens + pakai.input_tokens,
                output_tokens=pemakaian.output_tokens + pakai.output_tokens,
            )
        )
        try:
            return skema.model_validate(json.loads(teks)), pemakaian
        except (ValidationError, ValueError):
            continue
    raise GalatLayanan(
        422,
        "LLM_OUTPUT_INVALID",
        "Model tidak menghasilkan umpan balik yang sesuai skema setelah 1 percobaan ulang.",
    )


async def feedback_wawancara(masukan: MasukanWawancara, llm: LlmKlien) -> HasilMastery:
    qa = [(t.pertanyaan, t.jawaban) for t in masukan.qa]
    hasil, pakai = await _panggil_json(
        llm, SYSTEM_PROMPT_WAWANCARA, permintaan_wawancara(masukan.target, qa), FeedbackWawancara
    )
    assert isinstance(hasil, FeedbackWawancara)
    if len(hasil.per_jawaban) != len(qa):
        # Satu feedback per jawaban adalah kontrak UI; jumlah yang meleset
        # membuat feedback menempel ke pertanyaan yang salah.
        raise GalatLayanan(
            422,
            "LLM_OUTPUT_INVALID",
            f"Model memberi {len(hasil.per_jawaban)} feedback untuk {len(qa)} jawaban.",
        )
    return HasilMastery(
        output={"saran": True, **hasil.model_dump()},
        model=pakai.model,
        prompt_version=PROMPT_VERSION_WAWANCARA,
        input_tokens=pakai.input_tokens,
        output_tokens=pakai.output_tokens,
        cost_usd=COST_USD_BELUM_DIHITUNG,
    )


async def review_statement(masukan: MasukanStatement, llm: LlmKlien) -> HasilMastery:
    hasil, pakai = await _panggil_json(
        llm,
        SYSTEM_PROMPT_STATEMENT,
        permintaan_statement(masukan.target, masukan.teks),
        ReviewStatement,
    )
    return HasilMastery(
        output={"saran": True, **hasil.model_dump()},
        model=pakai.model,
        prompt_version=PROMPT_VERSION_STATEMENT,
        input_tokens=pakai.input_tokens,
        output_tokens=pakai.output_tokens,
        cost_usd=COST_USD_BELUM_DIHITUNG,
    )
