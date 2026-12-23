# Ubuntu: jalankan booth tanpa terminal

Ikon **Kelana Photobooth** di menu aplikasi dan desktop Ubuntu. Diklik, muncul
jendela kecil:

| Pilihan | Yang terjadi |
|---|---|
| **Jalankan Booth** | Build otomatis kalau kode atau `.env` berubah sejak build terakhir, lalu booth terbuka (mode produksi) bersama jendela admin. |
| **Update dari GitHub lalu jalankan** | `git pull` branch yang sedang dipakai, pasang dependensi, build, lalu jalankan. Dibatalkan kalau ada perubahan lokal, supaya tidak hilang. |
| **Build ulang lalu jalankan** | Paksa build ulang (kalau tampilan terasa tidak ikut berubah). |
| **Lihat log terakhir** | Log jalan sebelumnya, untuk dikirim ke developer saat ada masalah. |

Ada juga ikon terpisah **Kelana Photobooth — Update** di menu aplikasi.

Tidak perlu lagi `corepack pnpm dev`. Mode produksi memakai hasil build, jadi
lebih ringan dan tidak bergantung pada server Vite.

## Pasang (sekali saja)

Dari terminal di folder project, di terminal yang bisa menjalankan `node`:

```bash
bash scripts/ubuntu/install-launcher.sh
```

Script ini memasang `zenity` kalau belum ada (minta password sudo), mencatat
lokasi project dan Node.js di `~/.config/kelana-booth/launcher.env`, lalu
membuat ikon di menu aplikasi dan desktop.

Jalankan ulang perintah yang sama kalau folder project dipindah atau Node.js
dipasang ulang. Untuk menghapus ikon:

```bash
bash scripts/ubuntu/install-launcher.sh --uninstall
```

## Catatan

- Build pertama 1-2 menit. Setelah itu booth langsung terbuka selama tidak ada
  perubahan kode.
- Nilai `VITE_*` (Supabase, galeri) diambil dari file `.env` di root project
  saat build. Mengubah `.env` otomatis memicu build ulang.
- Jendela admin ikut terbuka. Kalau tertutup, buka lagi dengan `Ctrl+Shift+A`.
- Log: `~/.local/state/kelana-booth/launcher.log` (jalan sebelumnya:
  `launcher.log.1`).
- Dari terminal juga bisa: `scripts/ubuntu/kelana-launcher.sh run`
  (`update`, `build`, `log`).
