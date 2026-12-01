"""Mastery Track — MT-02 (feedback wawancara), MT-03 (review statement).

AC: feedback menyebut kekuatan DAN perbaikan konkret per jawaban; review
terstruktur empat aspek; semua keluaran ditandai saran (MT-5).
"""

import asyncio

import pytest
from fastapi.testclient import TestClient

from app.core.errors import GalatLayanan
from app.main import app
from app.pipelines.llm import PemakaianLlm
from app.pipelines.llm_demo import KlienDemo
from app.pipelines.mastery import (
    MasukanStatement,
    MasukanWawancara,
    feedback_wawancara,
    review_statement,
)

QA = [
    {"pertanyaan": "Why the UK?", "jawaban": "I want to lead a network of 30 teachers after I return."},
    {"pertanyaan": "Tell us about a failure.", "jawaban": "Saya gagal mengelola proyek pertama."},
]
STATEMENT = (
    "Saya ingin belajar kebijakan publik karena di daerah saya 40% anak putus sekolah. "
    * 4
)


class KlienPalsu:
    """Mengembalikan keluaran berurutan — untuk menguji percobaan ulang."""

    def __init__(self, keluaran: list[str]) -> None:
        self._keluaran = list(keluaran)
        self.panggilan = 0

    @property
    def model_nama(self) -> str:
        return "palsu"

    async def json(self, system: str, user: str, temperature: float):
        self.panggilan += 1
        return self._keluaran.pop(0), PemakaianLlm(model="palsu", input_tokens=10, output_tokens=5)

    async def teks(self, *a, **k):  # pragma: no cover - tidak dipakai
        raise AssertionError


def test_wawancara_demo_satu_feedback_per_jawaban_dengan_kekuatan_dan_perbaikan() -> None:
    m = MasukanWawancara(session_id="s", target="chevening", qa=QA)
    hasil = asyncio.run(feedback_wawancara(m, KlienDemo()))
    o = hasil.output
    assert o["saran"] is True
    assert len(o["per_jawaban"]) == 2
    for fb in o["per_jawaban"]:
        assert fb["kekuatan"] and fb["perbaikan"]
    # Jawaban tanpa angka mendapat saran angka konkret — umpan balik merujuk isi.
    assert any("angka" in p for p in o["per_jawaban"][1]["perbaikan"])
    assert hasil.prompt_version.startswith("mastery-interview/")


def test_statement_demo_empat_aspek_bertanda_saran() -> None:
    m = MasukanStatement(session_id="s", target="lpdp", teks=STATEMENT)
    o = asyncio.run(review_statement(m, KlienDemo())).output
    assert o["saran"] is True
    for aspek in ("struktur", "kejelasan", "bukti", "kesesuaian_program"):
        assert o[aspek]["catatan"] and o[aspek]["saran"]


def test_keluaran_rusak_diulang_sekali_lalu_422() -> None:
    m = MasukanWawancara(session_id="s", target="lpdp", qa=QA)
    palsu = KlienPalsu(["bukan json", '{"per_jawaban": []}'])
    with pytest.raises(GalatLayanan) as e:
        asyncio.run(feedback_wawancara(m, palsu))
    assert e.value.status == 422 and e.value.code == "LLM_OUTPUT_INVALID"
    assert palsu.panggilan == 2


def test_percobaan_ulang_yang_berhasil_dipakai_dan_token_diakumulasi() -> None:
    m = MasukanWawancara(session_id="s", target="lpdp", qa=QA[:1])
    sah = '{"per_jawaban":[{"kekuatan":["a"],"perbaikan":["b"]}],"ringkasan":"r"}'
    hasil = asyncio.run(feedback_wawancara(m, KlienPalsu(["{rusak", sah])))
    assert hasil.input_tokens == 20 and hasil.output_tokens == 10


def test_jumlah_feedback_meleset_ditolak() -> None:
    m = MasukanWawancara(session_id="s", target="lpdp", qa=QA)
    satu = '{"per_jawaban":[{"kekuatan":["a"],"perbaikan":["b"]}],"ringkasan":"r"}'
    with pytest.raises(GalatLayanan):
        asyncio.run(feedback_wawancara(m, KlienPalsu([satu])))


def test_butir_kosong_tidak_dianggap_feedback() -> None:
    m = MasukanWawancara(session_id="s", target="lpdp", qa=QA[:1])
    kosong = '{"per_jawaban":[{"kekuatan":["  "],"perbaikan":["b"]}],"ringkasan":"r"}'
    with pytest.raises(GalatLayanan):
        asyncio.run(feedback_wawancara(m, KlienPalsu([kosong, kosong])))


def test_rute_interview_ujung_ke_ujung_dengan_demo(
    token_terpasang: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.routers import interview

    app.dependency_overrides[interview.pabrik_klien_llm] = lambda: KlienDemo
    try:
        r = TestClient(app).post(
            "/v1/interview",
            json={
                "job_id": "11111111-1111-4111-8111-111111111111",
                "input": {"session_id": "s", "target": "fulbright", "qa": QA},
            },
            headers={"Authorization": f"Bearer {token_terpasang}"},
        )
    finally:
        app.dependency_overrides.clear()
    assert r.status_code == 200
    b = r.json()
    assert b["output"]["saran"] is True and b["model"] == "demo"
    assert set(b) == {"output", "model", "prompt_version", "input_tokens", "output_tokens", "cost_usd"}


def test_statement_terlalu_pendek_422(token_terpasang: str) -> None:
    r = TestClient(app).post(
        "/v1/statement",
        json={
            "job_id": "11111111-1111-4111-8111-111111111111",
            "input": {"session_id": "s", "target": "lpdp", "teks": "pendek"},
        },
        headers={"Authorization": f"Bearer {token_terpasang}"},
    )
    assert r.status_code == 422
