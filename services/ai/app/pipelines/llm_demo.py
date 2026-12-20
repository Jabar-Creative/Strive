"""Klien LLM MODE DEMO — `docs/PLAN-RAMPUNG.md` §"Mode demo".

Site demo harus bisa dicoba tanpa kunci vendor apa pun. Klien ini memenuhi
protokol `LlmKlien` yang SAMA dengan `KlienOpenAI`, jadi seluruh jalur di
sekelilingnya tetap berjalan apa adanya: cache, validasi skema, batas
token, `validasi_keterlacakan`, skor ATS deterministik, render PDF, dan
pembukuan `ai_jobs` + hold koin di sisi Node (aturan keras 8 tetap: Node
memanggil layanan AI, layanan AI memanggil "model").

── Keluarannya disusun DARI masukan ──

Untuk CV, JSON disusun dengan heuristik dari teks sumber yang tertanam di
permintaan — bukan template berisi nama karangan. Alasannya dua: (1) setiap
item yang tidak bisa dilacak ke sumber akan DIBUANG `validasi_keterlacakan`,
jadi template karangan menghasilkan CV kosong; (2) pengguna demo yang
mengunggah CV-nya sendiri melihat CV-NYA, bukan CV orang lain.

Untuk teks bebas (Prompt Lab, Mastery), keluarannya selalu diawali penanda
DEMO yang jelas, supaya tidak ada yang mengira ini jawaban model sungguhan.
"""

from __future__ import annotations

import json
import re

from app.pipelines.llm import PemakaianLlm

MODEL_DEMO = "demo"
PENANDA_DEMO = "[DEMO — contoh keluaran, bukan jawaban model AI]"

_PENANDA_SUMBER = "Sumber (teks mentah hasil ekstraksi):\n"
_HEADER = {
    "pengalaman": re.compile(r"^(pengalaman|experience|work experience)\b", re.I),
    "pendidikan": re.compile(r"^(pendidikan|education)\b", re.I),
    "keterampilan": re.compile(r"^(keterampilan|skills?|keahlian)\b\s*:?\s*", re.I),
}
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_TELEPON = re.compile(r"\+?\d[\d \-]{7,}\d")
_LINKEDIN = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/\S+", re.I)
# "posisi, perusahaan (mulai - selesai). deskripsi" — bentuk `susun_dari_profil`.
# Pemisah rentang WAJIB berspasi (" - "): tanggal seperti "2024-01" memuat
# tanda hubung sendiri, dan pemisah tanpa spasi memotongnya di tengah.
_BARIS_PENGALAMAN = re.compile(r"^(.+?),\s*(.+?)\s*\((.+?)\s+-\s+(.+?)\)(?:\.\s*(.*))?$")
# "gelar, institusi (mulai - selesai)" — tahun opsional.
_BARIS_PENDIDIKAN = re.compile(r"^(.+?),\s*(.+?)(?:\s*\((.+?)\))?$")
_TANGGAL_AWAL = re.compile(r"^\d{4}-\d{2}\b")


def _perkiraan_token(teks: str) -> int:
    # Kasar dan cukup: demo tidak membayar siapa pun, tapi kolom token
    # `ai_jobs` tetap diisi angka masuk akal supaya laporan biaya tidak
    # menampilkan nol yang terbaca seperti galat pencatatan.
    return max(1, len(teks) // 4)


def _ambil_sumber(permintaan: str) -> str:
    i = permintaan.find(_PENANDA_SUMBER)
    return permintaan[i + len(_PENANDA_SUMBER) :] if i >= 0 else permintaan


def susun_cv_demo(sumber: str) -> dict[str, object]:
    """Heuristik deterministik: teks sumber → bentuk `StructuredCV`."""
    baris = [b.strip() for b in sumber.splitlines() if b.strip()]
    cv: dict[str, object] = {
        "nama": None,
        "headline": None,
        "ringkasan": None,
        "kontak": {"email": None, "telepon": None, "linkedin": None},
        "pengalaman": [],
        "pendidikan": [],
        "keterampilan": [],
        "saran": True,
    }
    if not baris:
        return cv

    teks = "\n".join(baris)
    kontak = cv["kontak"]
    assert isinstance(kontak, dict)
    if m := _EMAIL.search(teks):
        kontak["email"] = m.group(0)
    if m := _LINKEDIN.search(teks):
        kontak["linkedin"] = m.group(0)
    # Rentang tanggal "2021-08 - 2025-07" juga cocok pola telepon; tanpa
    # penyaring ini CV tanpa nomor telepon mendapat nomor karangan dari
    # tanggal pendidikannya.
    for m in _TELEPON.finditer(teks):
        if not _TANGGAL_AWAL.match(m.group(0)):
            kontak["telepon"] = m.group(0).strip()
            break

    cv["nama"] = baris[0][:120]
    bagian = "awal"
    awal_lain: list[str] = []
    pengalaman: list[dict[str, object]] = []
    pendidikan: list[dict[str, object]] = []
    keterampilan: list[str] = []

    for b in baris[1:]:
        if _HEADER["keterampilan"].match(b):
            bagian = "keterampilan"
            sisa = _HEADER["keterampilan"].sub("", b, count=1)
            if sisa:
                keterampilan.extend(_pisah_keterampilan(sisa))
            continue
        if _HEADER["pengalaman"].match(b):
            bagian = "pengalaman"
            continue
        if _HEADER["pendidikan"].match(b):
            bagian = "pendidikan"
            continue

        if bagian == "pengalaman" and (m := _BARIS_PENGALAMAN.match(b)):
            selesai = m.group(4).strip()
            pengalaman.append(
                {
                    "posisi": m.group(1).strip(),
                    "perusahaan": m.group(2).strip(),
                    "mulai": m.group(3).strip(),
                    "selesai": None if selesai.lower() == "sekarang" else selesai,
                    "deskripsi": (m.group(5) or "").strip() or None,
                }
            )
        elif bagian == "pendidikan" and (m := _BARIS_PENDIDIKAN.match(b)):
            # `StructuredCV` punya SATU `tahun`; dari rentang "mulai - selesai"
            # yang diambil tahun lulus. Rentang utuh tidak lolos aturan ATS
            # `format-tanggal` (−4), jadi CV profil yang benar dihukum.
            tahun = (m.group(3) or "").strip()
            if " - " in tahun:
                tahun = tahun.rsplit(" - ", 1)[1].strip()
            pendidikan.append(
                {
                    "gelar": m.group(1).strip(),
                    "institusi": m.group(2).strip(),
                    "tahun": None if tahun.lower() in ("", "sekarang") else tahun,
                }
            )
        elif bagian == "keterampilan":
            keterampilan.extend(_pisah_keterampilan(b))
        elif bagian == "awal":
            awal_lain.append(b)

    # Baris pembuka setelah nama: yang bukan kontak jadi headline, sisanya
    # ringkasan — urutan yang sama dengan `susun_dari_profil`.
    tanpa_kontak = [b for b in awal_lain if not (_EMAIL.search(b) or _LINKEDIN.search(b))]
    if tanpa_kontak:
        cv["headline"] = tanpa_kontak[0][:200]
    if len(tanpa_kontak) > 1:
        cv["ringkasan"] = " ".join(tanpa_kontak[1:])[:1500]

    cv["pengalaman"] = pengalaman
    cv["pendidikan"] = pendidikan
    cv["keterampilan"] = keterampilan[:40]
    return cv


def _pisah_keterampilan(teks: str) -> list[str]:
    return [s.strip() for s in re.split(r"[,;•·|]", teks) if s.strip()][:40]


class KlienDemo:
    """`LlmKlien` tanpa vendor. Deterministik: masukan sama → keluaran sama."""

    @property
    def model_nama(self) -> str:
        return MODEL_DEMO

    async def json(self, system: str, user: str, temperature: float) -> tuple[str, PemakaianLlm]:
        # Baris `Jenis: …` di awal permintaan memilih skema (app/prompts/mastery.py);
        # tanpa penanda, permintaan adalah penyusunan CV.
        if user.startswith("Jenis: interview_feedback"):
            isi: object = feedback_wawancara_demo(user)
        elif user.startswith("Jenis: statement_review"):
            isi = review_statement_demo(user)
        else:
            isi = susun_cv_demo(_ambil_sumber(user))
        keluaran = json.dumps(isi, ensure_ascii=False)
        return keluaran, PemakaianLlm(
            model=MODEL_DEMO,
            input_tokens=_perkiraan_token(system + user),
            output_tokens=_perkiraan_token(keluaran),
        )

    async def teks(
        self,
        system: str,
        user: str,
        temperature: float,
        maks_token: int,
        timeout_detik: float,
    ) -> tuple[str, PemakaianLlm]:
        tugas = _bagian(user, "Tugas (task):") or "permintaan Anda"
        keluaran = (
            f"{PENANDA_DEMO}\n\n"
            f"Di mode demo tidak ada model AI yang dipanggil. Untuk tugas “{tugas[:300]}”, "
            "model sungguhan akan menjawab di sini mengikuti peran, konteks, bentuk keluaran, "
            "dan batasan yang Anda tulis. Coba ubah salah satu bagian prompt lalu jalankan "
            "lagi untuk melihat alurnya: koin ditahan, kuota harian berkurang, dan riwayat "
            "run tercatat persis seperti dengan model sungguhan."
        )
        # `maks_token` tetap dihormati — kenop biaya berlaku juga untuk demo.
        keluaran = keluaran[: max(1, maks_token) * 4]
        return keluaran, PemakaianLlm(
            model=MODEL_DEMO,
            input_tokens=_perkiraan_token(system + user),
            output_tokens=_perkiraan_token(keluaran),
        )


def _bagian(teks: str, label: str) -> str | None:
    i = teks.find(label)
    if i < 0:
        return None
    sisa = teks[i + len(label) :].lstrip("\n")
    return sisa.split("\n\n", 1)[0].strip() or None


# ── Mastery (MT-02/MT-03): umpan balik heuristik DARI isi jawaban ──────────

_KATA_PROGRAM = {
    "Chevening": ("leader", "network", "uk", "britain", "return"),
    "LPDP": ("indonesia", "kontribusi", "pulang", "masyarakat", "negara"),
    "Fulbright": ("culture", "exchange", "us", "america", "ambassador"),
}


def _program(user: str) -> str:
    m = re.search(r"^Program: (\w+)", user, re.M)
    return m.group(1) if m else ""


def _umpan_balik_satu(jawaban: str, program: str) -> dict[str, list[str]]:
    kata = jawaban.split()
    kecil = jawaban.lower()
    kekuatan: list[str] = []
    perbaikan: list[str] = []
    if re.search(r"\d", jawaban):
        kekuatan.append("Menyebut angka atau waktu konkret — pewawancara bisa menilai skalanya.")
    else:
        perbaikan.append("Tambahkan satu angka konkret (jumlah orang, persentase, durasi) untuk menunjukkan skala.")
    if len(kata) >= 80:
        kekuatan.append("Panjang jawaban cukup untuk menjelaskan konteks dan tindakan.")
    else:
        perbaikan.append("Kembangkan dengan pola situasi–tindakan–hasil; jawaban ini masih di bawah 80 kata.")
    if any(k in kecil for k in _KATA_PROGRAM.get(program, ())):
        kekuatan.append(f"Sudah dikaitkan dengan nilai program {program}.")
    else:
        perbaikan.append(f"Kaitkan jawaban dengan tujuan program {program} secara eksplisit di kalimat penutup.")
    if not kekuatan:
        kekuatan.append("Jawaban langsung menjawab pertanyaan tanpa berputar-putar.")
    return {"kekuatan": kekuatan[:3], "perbaikan": perbaikan[:3] or ["Tutup dengan rencana atau pelajaran yang ingin kamu bawa."]}


def feedback_wawancara_demo(user: str) -> dict[str, object]:
    program = _program(user)
    jawaban = re.findall(r"Jawaban \d+:\n(.*?)(?=\n\nPertanyaan \d+:|\Z)", user, re.S)
    return {
        "per_jawaban": [_umpan_balik_satu(j.strip(), program) for j in jawaban],
        "ringkasan": f"{PENANDA_DEMO} Umpan balik disusun aturan sederhana dari jawabanmu, bukan model AI.",
    }


def review_statement_demo(user: str) -> dict[str, object]:
    program = _program(user)
    teks = user.split("Draf personal statement:\n", 1)[-1]
    paragraf = [p for p in teks.split("\n\n") if p.strip()]
    kata = teks.split()
    ada_angka = bool(re.search(r"\d", teks))
    return {
        "struktur": {
            "catatan": f"{PENANDA_DEMO} Draf terdiri dari {len(paragraf)} paragraf dan sekitar {len(kata)} kata.",
            "saran": ["Pastikan paragraf pertama langsung menyebut tujuan studimu."],
        },
        "kejelasan": {
            "catatan": "Kalimat panjang lebih sulit diikuti pembaca seleksi.",
            "saran": ["Pecah kalimat yang lebih dari 30 kata menjadi dua."],
        },
        "bukti": {
            "catatan": "Ada angka konkret di draf." if ada_angka else "Belum ada angka konkret yang mendukung klaim.",
            "saran": ["Dukung setiap klaim capaian dengan satu fakta yang bisa diperiksa."],
        },
        "kesesuaian_program": {
            "catatan": f"Program sasaran: {program or 'tidak disebut'}.",
            "saran": [f"Sebutkan secara eksplisit mengapa {program or 'program ini'} cocok dengan rencanamu."],
        },
    }
