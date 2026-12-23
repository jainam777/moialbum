---
name: moialbum
description: Quick-lookup architecture, constraints, styling/budget rules, and phase checklist for MoiAlbum. Read this before implementing or modifying any part of MoiAlbum.
---

# MoiAlbum — Quick Lookup & Guardrails

## Confirmed Stack & Decisions
- **App Name**: `MoiAlbum`
- **Hosting**: cPanel **without SSH** (use **FTPS** for CI/CD and Media CLI uploads).
- **Auth & Media Gate**: **PHP 8.x** (built-in on cPanel) + **PHP `mail()` / sendmail** for Email OTP.
- **`.env` Rule**: `.env` on the server is **untouched** by the app and never committed to Git.
- **Auth Gate**: Anyone with the link can open the login screen, **zero** images/videos/catalog bytes may load until:
  1. User registers/verifies via **Email OTP** (`mail()`).
  2. User enters the **Family Member Name** matching the value configured in `.env`.
- **Originals**: Downloadable from the viewer (behind the PHP auth gate), with **GPS stripped**.
- **Media Types**: Any photo format (HEIC, JPEG, PNG, WebP, RAW) **and videos** (MP4, MOV, etc.), with videos transcoded to **1080p H.264/AAC MP4 (`faststart`)** for viewing.

## Performance & Size Budgets (Stay On Order)
- **JS Bundle**: `< 40 KB` gzipped (Preact + TypeScript + Vite, no heavy grid/UI libraries).
- **CSS**: `< 8 KB` gzipped (plain CSS Modules, custom properties, zero runtime CSS-in-JS).
- **Repeat Visit**: Grid painted in `< 500 ms` from IndexedDB + Cache Storage.
- **First Visit**: ThumbHash placeholders `< 1.5 s` on 4G; thumbnails stream by viewport.
- **DOM Virtualization**: Only visible rows + 2 screens buffer in DOM; `<img decoding="async">` with explicit `width` and `height`.

## Media Tiers
| Tier | Photo | Video | Cached in Browser |
|---|---|---|---|
| Placeholder | ThumbHash (~25 B in catalog) | ThumbHash from poster frame | IndexedDB (catalog) |
| Thumb | 480 px high, WebP q82 | 480 px high poster WebP q82 | Cache Storage (all, idle prefetch) |
| View | 2560 px long edge, WebP q90 | 1080p H.264/AAC MP4 (`faststart`) | Cache Storage (on view + ±2 neighbors) |
| Original | Untouched (or GPS-stripped) | Untouched | Never auto-cached; downloadable |

## Security & Caching Rules
- Direct HTTP access to `data/` and `media/` must be blocked by `.htaccess` (`Deny from all` / rewrite to gate).
- Gate serves content-hashed files with `Cache-Control: private, max-age=31536000, immutable` only when the HttpOnly session cookie is valid.
- `index.html`, `sw.js`, `version.json` use `Cache-Control: no-cache`.
- Strip GPS EXIF before publishing.
- Provide a **Clear offline data** (and Sign out) action that wipes Cache Storage + IndexedDB + session cookie.

## Delivery Phases
1. **Phase 1**: Schema + Media CLI (photos & videos, incremental hash build, MessagePack catalog, FTPS publish).
2. **Phase 2**: Auth Gate (Email OTP + `.env` Family Name check + protected media/data proxy with HTTP Range support for video).
3. **Phase 3**: Virtualized Justified Grid + Photo/Video Viewer + Original Download.
4. **Phase 4**: Four Collection Views (`character`, `vacation`, `occasion`, `independent`) + search/filter.
5. **Phase 5**: Service Worker + IndexedDB + Cache Storage + Offline reload & Lighthouse budget CI.
6. **Phase 6**: FTPS GitHub Actions CI/CD + `.htaccess` hardening.
