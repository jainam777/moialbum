# MoiAlbum

Fast, private, offline-capable family photo & video album for cPanel hosting (no SSH required).

## Architecture
- **Frontend (`apps/web`)**: Preact + TypeScript + Vite + Service Worker (`< 40 KB` gzipped JS, `< 8 KB` gzipped CSS).
- **Auth & Media Gate (`apps/gate`)**: PHP 8.x Email OTP (`mail()`) + `.env` Family Member Name check + protected media proxy with HTTP `Range` video streaming and `?download=1` originals.
- **Media CLI (`tools/media-cli`)**: Incremental `sharp` + `ffmpeg` + `exifr` + `thumbhash` pipeline producing MessagePack catalogs and publishing over FTPS.
- **Schema (`packages/schema`)**: Shared v1 catalog types and MessagePack codec.

## 1. Server Setup (cPanel, One-Time)
Create `.env` in your album folder (or one level above `public_html/`) — never commit it to Git:

```env
ALLOWED_FAMILY_NAMES="Asha,Rohan,Meera"
SESSION_SECRET="replace-with-64-char-random-hex"
MAIL_FROM="MoiAlbum <noreply@yourdomain.com>"
```

## 2. GitHub Actions Secrets (FTPS Code Deploy)
Set these repository secrets in GitHub:
- `FTP_SERVER` (e.g. `ftp.yourdomain.com`)
- `FTP_USERNAME`
- `FTP_PASSWORD`
- `FTP_SERVER_DIR` (with trailing slash, e.g. `/public_html/album/`)

## 3. Media Processing & Publishing (Local Machine)
Author collections in `album.yaml` beside your originals:

```yaml
collections:
  - { id: goa-2025, type: vacation, title: Goa 2025, folder: trips/goa }
  - { id: diwali, type: occasion, title: Diwali, folder: events/diwali }
  - { id: asha, type: character, title: Asha, files: ["trips/goa/IMG_01*.jpg"] }
```

Build and publish via FTPS:

```bash
npm run build
node tools/media-cli/dist/cli.js build --input ./originals --output ./published
node tools/media-cli/dist/cli.js publish --dir ./published
```

## 4. Development & Verification
```bash
npm test
npm run build
npm run check:budget
```
