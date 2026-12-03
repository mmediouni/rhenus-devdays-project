# UI Regression Hub

Central API and web dashboard for UI Regression Detector. The Chrome extension, Playwright, Cypress and CI send screenshots to the same place. The hub compares each one with the previous snapshot and with the approved baseline, and keeps a change log (timeline) per page.

The hub is optional: the extension works fully offline on its own.

## Quick start (local, nothing to install but Node)

```bash
cd server
npm install
npm run demo
```

This starts the hub on `http://localhost:8787`, creates the demo key `urd_demo_key`, and (only the first time) creates a sample history so the dashboard is not empty. Data is stored in `server/data/` (a JSON file and the images), so it survives restarts.

| Command | What it does |
|---------|--------------|
| `npm run demo` | Start the hub with the demo key and sample history |
| `npm run demo:push` | Simulate a test run sending a screenshot (`-- base` = PASS, `-- minor` = MINOR_DIFF, `-- broken` = REGRESSION; default page `/login`, optional page and label after) |
| `npm run demo:reset` | Delete `server/data/` to start again from scratch |
| `npm start` | Start the hub without demo data (create a key with `npm run create-key`) |
| `npm test` | Run the API tests |

Open the dashboard at `http://localhost:8787` and sign in with `urd_demo_key`. The demo page you can snapshot with the extension is served at `http://localhost:8787/demo/sample-app.html` (over http, so no "Allow access to file URLs" setting is needed).

Change the port with `PORT=9000`. The demo key is for local use only: never expose a hub started with `npm run demo` on a network.

## Concepts

| Term | Meaning |
|------|---------|
| **project** | A workspace. An API key belongs to exactly one project. |
| **pageKey** | Identity of a page or test step, independent of the host. Either given (`pageKey` / `step`) or derived from the URL path + query. |
| **label** | Free-form tag: environment, branch, build number... Nothing is hardcoded. |
| **snapshot** | One screenshot with its comparison results. Append-only, so the timeline is the change log. |
| **baseline** | The approved reference per (pageKey, label). The first snapshot becomes it automatically. |

Verdict (same thresholds as the extension): `NEW`, `PASS`, `MINOR_DIFF`, `REGRESSION` (>= 0.2% of pixels).

## Web dashboard

Served at `/` (the `public/` folder, no build step). Paste an API key to sign in; the key stays in your browser's local storage and is sent only to this hub.

- **Left:** every page and label with its latest verdict, with a filter.
- **Timeline:** each snapshot with thumbnail, verdict, % changed, source, URL, note and a **baseline** marker. New snapshots appear by themselves (live refresh every few seconds) and are briefly highlighted.
- **Compare:** set any two snapshots as **A** and **B** (they may come from different labels, for example two systems) and view them side by side, as a difference image or with a blend slider.
- **Approve** makes a snapshot the new baseline; **Note** records what changed.

## Chrome extension sync

Open the extension popup, expand **Hub sync**, press **Local demo** (fills in `http://localhost:8787` and `urd_demo_key`), then **Test connection** and **Save**.

- The extension stays local-first. Snapshots are always saved in the browser; the upload is an extra step after each capture.
- The full-page screenshot is uploaded (viewport image if no full page was captured).
- The **label** sent to the hub is either the page domain (default, separate history per system) or a fixed text you choose (environment, branch, build...).
- If the hub is unreachable (or answers 5xx/429), the snapshot is queued and retried on the next capture, when you press Save, and when the browser starts. Permanent errors (bad key, image too large) are shown and not retried.
- No extra browser permission is needed: the hub answers cross-origin requests and the key is sent as a bearer token. Set `URD_CORS_ORIGIN` to restrict origins.

## Playwright / CI

```js
import { createClient } from '../server/clients/urd-client.js';
const urd = createClient({ baseUrl: process.env.URD_URL, apiKey: process.env.URD_KEY, label: 'staging' });

test('shipment list', async ({ page }) => {
  await page.goto('/shipments');
  await urd.snapshotPage(page, 'shipment-list');   // throws on REGRESSION
});
```

To see the same flow without Playwright, run `npm run demo:push` while the dashboard is open.

## Configuration

Everything is an environment variable (see `.env.example`).

| Variable | Default | Meaning |
|----------|---------|---------|
| `PORT` | `8787` | HTTP port |
| `URD_DATA_DIR` | `./data` | Folder of the database file and images |
| `URD_DB` | `file` (or `postgres` if `DATABASE_URL` is set) | `file`, `postgres`, `memory` (tests) |
| `URD_STORAGE` | `local` | `local` (disk) or `supabase` (storage bucket) |
| `URD_MAX_BODY_BYTES` | 25 MB | Largest accepted request |
| `URD_CORS_ORIGIN` | `*` | Allowed browser origins |
| `URD_DIFF_THRESHOLD` / `URD_REGRESSION_PERCENT` | `0.1` / `0.2` | Pixel tolerance and regression threshold |

### Later: shared or production use

The database and the image storage are swappable layers, so the same code can move off a laptop without changes:

- **Internal server / Docker:** `docker build -t urd-hub server && docker run -p 8787:8787 -v urd-data:/data -e URD_DATA_DIR=/data urd-hub`.
- **PostgreSQL** (several users, more data): set `DATABASE_URL`, run `npm run migrate` once, then `npm run create-key -- <project> <key-name>`. Works with any PostgreSQL, including managed ones.
- **Supabase Storage** for images: `URD_STORAGE=supabase` with `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` and `SUPABASE_BUCKET` (private bucket). The service key must only exist on the server.

A serverless host such as Vercel was tried for staging and is not used in this branch: it has no persistent disk and limits request bodies to about 4.5 MB, which is small for full-page screenshots.

## API

All routes except `/v1/health` need `Authorization: Bearer <key>` (or `X-API-Key`). Scopes: `read`, `write`.

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/v1/health` | Liveness, shows database and storage kind |
| GET | `/v1/whoami` | Project and scopes of the key |
| POST | `/v1/snapshots` | Upload and compare a screenshot |
| GET | `/v1/snapshots/:id` | Snapshot with comparison results |
| GET | `/v1/snapshots/:id/image` | The PNG |
| PATCH | `/v1/snapshots/:id` | Set a note `{note}` |
| GET | `/v1/timeline?pageKey=&label=&limit=` | Change log of a page (newest first) |
| GET | `/v1/pages` | All pages and labels with the latest verdict |
| GET | `/v1/compare?a=&b=[&format=png]` | Diff two stored snapshots (JSON or diff image) |
| POST | `/v1/baselines` | Approve a snapshot as baseline `{snapshotId}` |

`POST /v1/snapshots` body:

```json
{
  "step": "checkout-step-2",
  "url": "https://app.example/checkout",
  "label": "staging",
  "source": "playwright",
  "viewport": { "width": 1280, "height": 720 },
  "image": "<base64 PNG or data URL>",
  "capturedAt": "2026-12-03T09:30:00Z",
  "meta": { "build": "1234" }
}
```

Only PNG is accepted. `capturedAt` is optional (ignored if invalid, in the future or older than 5 years).

## Security notes

- Keys are stored as SHA-256 hashes and shown once. Scope them per project.
- Screenshots may contain sensitive data: keep the hub on your own machine or network.
- There is no rate limiting or user management yet (one key = one project).

## Not built yet

Pulling the shared timeline back into the extension, Cypress command, direct-to-storage uploads, key management in the dashboard, text/HTML diff in the hub.
