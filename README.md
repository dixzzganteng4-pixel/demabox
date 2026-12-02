# MovieBox App

## Menjalankan di Termux

```bash
pkg update
pkg install nodejs-lts curl
cd moviebox-app
npm start
```

Buka di browser:

- `http://127.0.0.1:3104/moviebox/`

Untuk membuka dari perangkat lain di jaringan Wi-Fi yang sama, server sudah bind ke `0.0.0.0`.

## Konfigurasi

- `PORT` — default `3104`
- `HOST` — default `0.0.0.0`
- `BASE_PATH` — default `/moviebox`

Untuk menjalankan dari root URL `http://127.0.0.1:3104/`, set `BASE_PATH` kosong:

```bash
BASE_PATH='' npm start
```

Tidak membutuhkan `npm install`; server memakai modul bawaan Node.js dan perintah `curl`.
# demabox
