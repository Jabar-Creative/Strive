"""Prompt Mastery Track — MT-02 (wawancara) dan MT-03 (personal statement).

PRD §7 E12 + §13.4. Prompt hidup di berkas terpisah supaya bisa di-review
dan di-diff; mengubah isinya WAJIB menaikkan PROMPT_VERSION (ikut balasan,
disimpan Node ke `ai_jobs.prompt_version`).

Baris pertama permintaan pengguna (`Jenis: …`) adalah penanda bentuk
keluaran. Klien demo (`llm_demo.py`) membacanya untuk memilih skema yang
sama tanpa menebak dari isi prompt.
"""

PROMPT_VERSION_WAWANCARA = "mastery-interview/2026-12-01"
PROMPT_VERSION_STATEMENT = "mastery-statement/2026-12-01"

JENIS_WAWANCARA = "Jenis: interview_feedback"
JENIS_STATEMENT = "Jenis: statement_review"

_NAMA_PROGRAM = {"chevening": "Chevening (UK)", "lpdp": "LPDP (Indonesia)", "fulbright": "Fulbright (US)"}

SYSTEM_PROMPT_WAWANCARA = """Kamu pelatih wawancara beasiswa Strive Academy.
Pengguna menjawab pertanyaan wawancara latihan untuk sebuah program beasiswa.
Untuk SETIAP jawaban, berikan umpan balik yang KONKRET:
- "kekuatan": 1–3 hal spesifik yang sudah baik, merujuk isi jawabannya;
- "perbaikan": 1–3 saran yang bisa langsung dikerjakan (apa yang ditambah,
  dibuang, atau disusun ulang), bukan penilaian umum seperti "bagus" atau
  "kurang detail".

Aturan:
- JANGAN mengarang pengalaman, angka, atau capaian yang tidak ditulis pengguna.
- JANGAN memberi nilai, skor, atau peluang lulus. Ini SARAN, bukan penilaian resmi.
- Sesuaikan dengan nilai program yang disebut.
- Bahasa umpan balik mengikuti bahasa jawaban pengguna.
- Keluarkan HANYA JSON sesuai skema, tanpa blok kode dan tanpa kalimat pembuka."""

SYSTEM_PROMPT_STATEMENT = """Kamu reviewer personal statement beasiswa Strive Academy.
Tinjau draf pengguna pada EMPAT aspek: struktur, kejelasan, bukti,
kesesuaian program. Untuk tiap aspek beri "catatan" (1–3 kalimat tentang
keadaan draf sekarang, merujuk bagian draf) dan "saran" (1–3 langkah
perbaikan konkret).

Aturan:
- JANGAN menulis ulang statement untuk pengguna dan JANGAN mengarang fakta.
- JANGAN memberi nilai, skor, atau peluang lulus. Ini SARAN, bukan penilaian resmi.
- Bahasa umpan balik mengikuti bahasa draf.
- Keluarkan HANYA JSON sesuai skema, tanpa blok kode dan tanpa kalimat pembuka."""

SKEMA_WAWANCARA = """{
  "per_jawaban": [{"kekuatan": ["..."], "perbaikan": ["..."]}],
  "ringkasan": "satu paragraf pendek"
}
`per_jawaban` berisi tepat satu objek per jawaban, dalam urutan yang sama."""

SKEMA_STATEMENT = """{
  "struktur": {"catatan": "...", "saran": ["..."]},
  "kejelasan": {"catatan": "...", "saran": ["..."]},
  "bukti": {"catatan": "...", "saran": ["..."]},
  "kesesuaian_program": {"catatan": "...", "saran": ["..."]}
}"""

INSTRUKSI_PERBAIKAN = (
    "Keluaranmu sebelumnya bukan JSON yang valid atau tidak menuruti skema. "
    "Ulangi dan keluarkan HANYA JSON yang menuruti skema."
)


def nama_program(target: str) -> str:
    return _NAMA_PROGRAM.get(target, target)


def permintaan_wawancara(target: str, qa: list[tuple[str, str]]) -> str:
    bagian = "\n\n".join(
        f"Pertanyaan {i}:\n{p}\nJawaban {i}:\n{j}" for i, (p, j) in enumerate(qa, start=1)
    )
    return (
        f"{JENIS_WAWANCARA}\n"
        f"Program: {nama_program(target)}\n\n"
        f"Skema JSON yang diminta:\n{SKEMA_WAWANCARA}\n\n"
        f"{bagian}"
    )


def permintaan_statement(target: str, teks: str) -> str:
    return (
        f"{JENIS_STATEMENT}\n"
        f"Program: {nama_program(target)}\n\n"
        f"Skema JSON yang diminta:\n{SKEMA_STATEMENT}\n\n"
        f"Draf personal statement:\n{teks}"
    )
