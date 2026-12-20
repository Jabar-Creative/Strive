"""Klien LLM mode demo — `docs/PLAN-RAMPUNG.md` §"Mode demo".

Yang dijaga: CV demo disusun DARI masukan sehingga lolos
`validasi_keterlacakan` utuh (tidak ada yang dibuang), keluaran teks bebas
selalu bertanda DEMO, dan mode demo tidak bisa bercampur kunci vendor asli.
"""

import asyncio

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.pipelines.extract import Kontak, Pendidikan, Pengalaman, ProfilCv, susun_dari_profil
from app.pipelines.llm_demo import PENANDA_DEMO, KlienDemo, susun_cv_demo
from app.pipelines.structur import StructuredCV, susun_cv, validasi_keterlacakan


def _profil() -> ProfilCv:
    return ProfilCv(
        nama="Rani Pratiwi",
        headline="Analis Data Junior",
        ringkasan="Lulusan statistika yang suka membersihkan data berantakan.",
        kontak=Kontak(email="rani@contoh.id", telepon="+62 812 3456 7890"),
        pengalaman=[
            Pengalaman(
                posisi="Data Analyst Intern",
                perusahaan="PT Maju Jaya",
                mulai="2025-02",
                selesai="2025-08",
                deskripsi="Membuat dasbor penjualan mingguan dengan SQL.",
            ),
            Pengalaman(posisi="Asisten Lab", perusahaan="Universitas Padjadjaran", mulai="2024-01"),
        ],
        pendidikan=[
            Pendidikan(gelar="S1", jurusan="Statistika", institusi="Universitas Padjadjaran")
        ],
        keterampilan=["SQL", "Python", "Tableau"],
    )


def test_cv_demo_dari_profil_lolos_keterlacakan_utuh() -> None:
    sumber = susun_dari_profil(_profil())
    cv = StructuredCV.model_validate(susun_cv_demo(sumber))
    bersih, temuan = validasi_keterlacakan(sumber, cv)

    assert temuan == []
    assert bersih.nama == "Rani Pratiwi"
    assert bersih.headline == "Analis Data Junior"
    assert bersih.kontak.email == "rani@contoh.id"
    assert [p.posisi for p in bersih.pengalaman] == ["Data Analyst Intern", "Asisten Lab"]
    assert bersih.pengalaman[1].selesai is None  # "sekarang"
    assert [d.institusi for d in bersih.pendidikan] == ["Universitas Padjadjaran"]
    assert bersih.keterampilan == ["SQL", "Python", "Tableau"]
    assert bersih.saran is True


def test_susun_cv_ujung_ke_ujung_dengan_klien_demo() -> None:
    sumber = susun_dari_profil(_profil())
    hasil = asyncio.run(susun_cv(sumber, KlienDemo(), target_role="Data Analyst"))
    assert hasil.model == "demo"
    assert hasil.cv.nama == "Rani Pratiwi"
    assert hasil.temuan == []
    assert hasil.pemakaian is not None and hasil.pemakaian.output_tokens > 0


def test_pendidikan_rentang_jadi_tahun_lulus_dan_bukan_telepon() -> None:
    # QA 15 Des #9: rentang "mulai - selesai" dulu masuk utuh ke `tahun`
    # (aturan ATS format-tanggal −4), dan tanpa telepon, rentang itu
    # terbaca sebagai nomor telepon.
    profil = ProfilCv(
        nama="Rani Pratiwi",
        ringkasan="Lulusan statistika yang suka membersihkan data berantakan.",
        kontak=Kontak(email="rani@contoh.id"),
        pendidikan=[
            Pendidikan(
                gelar="S1", institusi="Universitas Padjadjaran", mulai="2021-08", selesai="2025-07"
            )
        ],
    )
    sumber = susun_dari_profil(profil)
    cv = StructuredCV.model_validate(susun_cv_demo(sumber))
    bersih, temuan = validasi_keterlacakan(sumber, cv)

    assert temuan == []
    assert [d.tahun for d in bersih.pendidikan] == ["2025-07"]
    assert bersih.kontak.telepon is None


def test_deterministik() -> None:
    sumber = susun_dari_profil(_profil())
    assert susun_cv_demo(sumber) == susun_cv_demo(sumber)


def test_teks_bebas_unggahan_tetap_menghasilkan_nama_tanpa_karangan() -> None:
    sumber = "Budi Santoso\nbudi@contoh.id\nSaya suka menulis.\nSKILLS: Menulis, Riset"
    cv = StructuredCV.model_validate(susun_cv_demo(sumber))
    bersih, temuan = validasi_keterlacakan(sumber, cv)
    assert temuan == []
    assert bersih.nama == "Budi Santoso"
    assert bersih.keterampilan == ["Menulis", "Riset"]


def test_sumber_kosong_tidak_meledak() -> None:
    cv = StructuredCV.model_validate(susun_cv_demo(""))
    assert cv.nama is None and cv.pengalaman == []


def test_teks_bebas_selalu_bertanda_demo_dan_menghormati_batas_token() -> None:
    teks, pakai = asyncio.run(
        KlienDemo().teks("sys", "Tugas (task):\nTulis email lamaran\n\n", 0.2, 1000, 30.0)
    )
    assert teks.startswith(PENANDA_DEMO)
    assert "Tulis email lamaran" in teks
    assert pakai.model == "demo"

    pendek, _ = asyncio.run(KlienDemo().teks("s", "u", 0.2, 5, 30.0))
    assert len(pendek) <= 20


def test_demo_ditolak_bersama_kunci_vendor_asli() -> None:
    with pytest.raises(ValidationError):
        Settings(LLM_PROVIDER="demo", OPENAI_API_KEY="sk-asli")
    with pytest.raises(ValidationError):
        Settings(LLM_PROVIDER="demo", GEMINI_API_KEY="kunci")


def test_pabrik_klien_memilih_demo(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core import config
    from app.pipelines.llm import buat_klien_dari_settings

    monkeypatch.setenv("LLM_PROVIDER", "demo")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    config.get_settings.cache_clear()
    try:
        assert isinstance(buat_klien_dari_settings(), KlienDemo)
    finally:
        config.get_settings.cache_clear()
