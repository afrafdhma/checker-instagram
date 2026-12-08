# Instagram Friendship Analyzer

Script JavaScript ringan berbasis browser console untuk menganalisis daftar **Followers**, **Following**, **Mutual**, **Tidak Follow Balik**, dan **Belum Di-follow Balik** di Instagram tanpa ekstensi pihak ketiga dan tanpa perlu login ulang.

---

## Fitur

* **Zero Extra Request untuk User ID** — Membaca `ds_user_id` langsung dari cookie sesi aktif (dengan fallback via username).
* **Pagination Optimal** — Mengambil hingga 100 akun per request untuk menekan jumlah panggilan API.
* **Auto-Resume & Stage Caching** — Progres disimpan otomatis di `localStorage` (valid 1 jam). Jika terputus atau terkena rate-limit saat mengambil `following`, data `followers` yang sudah selesai tidak perlu di-fetch ulang.
* **Rate-Limit & Network Protection** — Dilengkapi jeda acak antar-halaman, mini-break berkala, request timeout (`AbortSignal.timeout`), dan exponential backoff untuk HTTP `429` / `5xx`.
* **Auto-Export JSON** — Hasil analisis otomatis diunduh sebagai `ig_result.json` dan disimpan di objek global `window._ig`.
* **Clean Console Output** — Menggunakan simbol Unicode monokrom tanpa emoji.

---

## Cara Penggunaan

1. Buka [https://www.instagram.com](https://www.instagram.com) di browser desktop dan pastikan sudah login.
2. Buka **Developer Tools** (`F12` atau `Ctrl + Shift + I` / `Cmd + Option + I`).
3. Masuk ke tab **Console**.
4. Salin seluruh isi script dari repositori ini, lalu tempel (paste) ke Console.
   * *Catatan:* Jika browser memblokir paste untuk pertama kali, ketik `allow pasting` lalu tekan `Enter`.
5. Tekan `Enter` untuk menjalankan script dan tunggu hingga proses selesai.
6. Setelah selesai, file `ig_result.json` akan otomatis terunduh dan ringkasan daftar akun akan tampil di Console.

---

## Konfigurasi

Pengaturan dapat disesuaikan pada objek `CFG` di bagian atas script:

| Parameter | Default | Keterangan |
| :--- | :--- | :--- |
| `USERNAME` | `"afrafdhma"` | Username fallback jika cookie `ds_user_id` tidak ditemukan. |
| `PAGE_SIZE` | `100` | Jumlah akun yang diambil per halaman request. |
| `MIN_D` / `MAX_D` | `1200` / `2600` | Rentang jeda acak antar-request (dalam milidetik). |
| `BREAK_EVERY` | `8` | Frekuensi jeda panjang (mini-break) setiap N halaman. |
| `BREAK_MIN` / `BREAK_MAX` | `6000` / `12000` | Durasi acak mini-break (dalam milidetik). |
| `SAVE_EVERY` | `4` | Interval penyimpanan progres ke `localStorage` setiap N halaman. |
| `TIMEOUT_MS` | `15000` | Batas waktu tunggu per request sebelum dianggap timeout. |
| `MAX_RETRY` | `4` | Jumlah percobaan ulang maksimal saat terjadi error jaringan atau rate-limit. |
| `RESUME_TTL` | `3600000` | Masa berlaku cache progres di `localStorage` (default: 1 jam). |

---

## Format Output

Selain ditampilkan di Console, hasil analisis disimpan ke `window._ig` dan diunduh sebagai `ig_result.json` dengan struktur berikut:

```json
{
  "uid": "1234567890",
  "followers": ["user_a", "user_b"],
  "following": ["user_a", "user_c"],
  "mutual": ["user_a"],
  "notBack": ["user_c"],
  "notFollow": ["user_b"]
}
