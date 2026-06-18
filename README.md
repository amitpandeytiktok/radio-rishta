# Rishta Radio

**[rishtaradio.techwaveacademy.com](https://rishtaradio.techwaveacademy.com)** — a
24×7 Hindi relationship & love-rashifal radio, hosted by **AI Pandit**. One warm
anchor voice loops evergreen **रिश्ता ज्ञान** (relationship & matchmaking wisdom)
mixed with the **daily 12-rashi प्रेम राशिफल** (love horoscope) — a single
continuous stream, **Hindi first**.

Part of the [AI Pandit](https://shaadi.techwaveacademy.com) family. Forked from the
same looping Hindi-RJ engine as TechWave / Pulse Bharat / The Mudda Radio, but the
news adapter is replaced by an authored-wisdom + generated-rashifal content engine.

## How it works

1. **रिश्ता ज्ञान (authored)** — `api/shared/script.js` ships a hand-written library
   of relationship/matchmaking wisdom topics. The builder rotates a fresh window of
   them each day (`program.js → rotateGyaan`). No LLM, so this half never fails and
   costs nothing.
2. **आज का प्रेम राशिफल (daily, generated)** — the only fresh-daily part. One batched
   Groq call (`generateRashifal`) writes a short love horoscope for all 12 rashis,
   cached per day in `radio-rishta/lines.json`. On any failure each rashi falls back
   to a clean templated line, so the station is always on air.
3. **Voice** — Azure Speech Neural TTS (`hi-IN-AaravNeural`, a warm "Pandit ji"
   voice) renders each segment to a CBR MP3, cached in blob under
   `radio-rishta/audio/<hash>.mp3`. The clip name is a content hash, so unchanged
   text is never re-synthesised.
4. **Program** — `api/shared/program.js` assembles the looping manifest
   (`radio-rishta/program.json`):
   `ident → ज्ञान → [segue] → … → राशिफल-intro → 12 राशि → sign-off`.
5. **Player** — `public/` is a continuous, auto-advancing, looping web player
   (ON AIR indicator, now-playing console, up-next queue) in a warm rose/maroon +
   gold AI-Pandit theme.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/playlist` | Current program manifest (builds once on a cold start). |
| `GET /api/audio/{id}` | Streams a cached MP3 segment from blob. |
| `GET\|POST /api/refresh?key=…` | Rebuilds the program (guarded by `REFRESH_KEY`). |

## Deploy

Azure Static Web App **`radio-rishta`** (Free, `lms-rg`).
`.github/workflows/deploy.yml` deploys `public/` + `api/` on push to `main`.
`.github/workflows/refresh.yml` rebuilds the program a few times a day (catches the
IST midnight day-rollover for fresh gyaan rotation + new rashifal).

### Required repo secrets

| Secret | Purpose |
| --- | --- |
| `AZURE_SWA_DEPLOY_TOKEN` | Deployment token for the `radio-rishta` SWA |
| `REFRESH_KEY` | Shared secret guarding `/api/refresh` |

### Required SWA app settings

| Setting | Notes |
| --- | --- |
| `BLOB_CONN` | Azure Storage connection string (reuses the `feed` container, **`radio-rishta/`** prefix) |
| `SPEECH_KEY` / `SPEECH_REGION` | Azure Speech **free F0** `lms-speech-f0-wus`; region `westus2` supports `hi-IN` voices |
| `GROQ_API_KEY` | LLM for the daily love rashifal (optional; falls back to templated per-rashi lines) |
| `REFRESH_KEY` | Guards `/api/refresh` |
| `RADIO_VOICE` | Optional; default `hi-IN-AaravNeural` |
| `BLOB_PREFIX` | Optional; default `radio-rishta/` (keeps stations from colliding) |
| `RADIO_GYAAN` | Optional; gyaan segments per program (default 5, clamped 3–10) |
| `SITE_URL` | `https://rishtaradio.techwaveacademy.com` |

## Radio family

| Station | Voice | F0 region | Blob prefix | Content |
| --- | --- | --- | --- | --- |
| TechWave Radio | hi-IN-SwaraNeural | centralindia | `radio/` | tech/AI news |
| Pulse Bharat Radio | hi-IN-MadhurNeural | eastus2 | `radio-pb/` | India news |
| The Mudda Radio | hi-IN-KavyaNeural | southeastasia | `radio-mu/` | civic takes |
| **Rishta Radio** | **hi-IN-AaravNeural** | **westus2** | **`radio-rishta/`** | **rishta gyaan + love rashifal** |
