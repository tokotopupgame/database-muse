# Database Website Topup Game Indonesia

Website direktori + database tersentralisasi website top up game Indonesia.
Urutan default **A–Z berdasarkan nama website** di semua tampilan.

Live: https://tokotopupgame.github.io/database-muse/

## Isi

- `index.html` + `assets/` — website statis (tanpa framework, tanpa font eksternal).
  Fitur: pencarian, filter per game, filter status (Semua / Verified / Resmi & Partner /
  Terdaftar), daftar urut A–Z dikelompokkan per huruf, badge status per relasi website × game,
  metode pembayaran, dan catatan risiko.
- `data/database.json` — sumber data tunggal. 136 website (135 aktif), 10 kategori game,
  681 relasi website × game dengan status per relasi:
  `Resmi Publisher` (10), `Partner Resmi` (5), `Verified` (508), `Terdaftar` (158).
- `data/websites.csv` — versi tabel dari data yang sama.

Verified berarti datanya terverifikasi detail (situs hidup di domain tercatat, game
terkonfirmasi, pembayaran tertulis di situsnya) — **bukan jaminan aman**. Baca
`catatan_risiko` tiap website sebelum transaksi, dan hindari produk yang meminta
password/OTP. Topup yang aman cukup pakai User ID.

## Admin (edit data tanpa Sheets)

Klik tombol **Admin** di website:

- Tambah / edit / hapus website, atur game + status per game dengan checkbox dan dropdown.
- Tambah / hapus kategori game.
- Semua perubahan langsung tampil di website (urut A–Z otomatis) dan tersimpan sebagai
  draft di browser.
- **Publish ke GitHub** menyimpan `data/database.json` ke repo ini lewat GitHub API.
  Butuh fine-grained personal access token dengan izin **Contents: Read and write**
  yang dibatasi ke repository ini saja (GitHub → Settings → Developer settings →
  Fine-grained tokens). Token hanya dikirim ke `api.github.com` dari browser kamu,
  tidak pernah masuk ke repo. Setelah publish, GitHub Pages otomatis deploy ulang.
- Export / Import JSON dan Reset draft juga tersedia di panel admin.

Panel admin bisa dibuka siapa saja, tapi tanpa token tidak ada yang bisa mengubah
data terpublish — editan orang lain hanya jadi draft di browser mereka sendiri.

## Deploy

GitHub Pages dari branch `main` (Settings → Pages → Deploy from a branch →
`main` / root). Setiap push atau publish dari panel admin otomatis memperbarui
situs live.
