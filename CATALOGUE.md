# UI Regression Detector: full catalogue (v2.0)

Detect the interface changes that functional tests cannot see: a button that changes color, a price that shifts, a footer that breaks.

The project has two parts that work together or separately:

| Part | Role | Required? |
|------|------|-----------|
| **Chrome extension** | Captures snapshots (screen, HTML, CSS) and analyses the differences in a dashboard. Everything stays in the browser. | Yes |
| **Hub** (`server/`) | API and web dashboard that receive captures from the extension, Playwright or a CI script, compare them and keep the history. | No, optional |

---

## 1. Chrome extension

### 1.1 Capture

| Feature | Detail |
|---------|--------|
| Visible screen capture | PNG image of the visible area of the tab. |
| Full-page capture | The page is scrolled from top to bottom and stitched into a single image. Fixed elements (sticky headers) are hidden between slices so they are not repeated. Canvas size is capped for safety, and `fullPageFailed` / `fullPageTruncated` flags report an incomplete capture. |
| Safe pacing | At least 600 ms between two captures (Chrome API limit). |
| Stability | Animations frozen; fonts and images awaited before capturing. |
| Structure | Complete cleaned HTML, doctype, element counts (buttons, links, scripts, inputs, images). |
| Style | Embedded and external CSS rules, computed styles of key elements (`body`, `header`, `nav`, `main`, `footer`, `h1`, `button`...) and of `[data-testid]` elements. |
| Context | URL, domain, title, window size, device pixel ratio, scroll position. |
| Redaction | Password and hidden-input values and CSRF tokens are removed from the stored HTML. |
| Retention | The latest 30 snapshots of each page are kept. A counter is shown on the icon. |
| Minimal permissions | `activeTab`, `scripting`, `storage`, `unlimitedStorage`. The page script is injected only at capture time. No host permissions. |

### 1.2 Popup (toolbar icon)

| Feature | Detail |
|---------|--------|
| Taking a snapshot | Free label, "Capture Full Page" checkbox, **Take Snapshot Now** button. |
| Quick check | Approximate difference percentage between the last two snapshots, with thumbnails. |
| Page history | Snapshots of the current page (including those of the other environments in the group). |
| Direct access | Opens the full dashboard on the current page. |
| **Hub sync** | Collapsible section: hub URL, API key, label rule, **Local demo** button, **Test connection**, **Save**. |

### 1.3 Analysis dashboard

| Feature | Detail |
|---------|--------|
| Navigation | Domain filter, search by title or label, timeline of each page's snapshots. |
| Choosing the comparison | Baseline (A) = reference, Current (B) = version under test. |
| Scope | **Viewport** (visible area) or **Full Page** (whole page). Everything is recomputed for the chosen scope. |
| Verdict | Percentage of changed pixels and a PASS / MINOR_DIFF / REGRESSION verdict. |
| 4 visual views | **Side-by-Side**, **Slider Wipe** (sliding curtain), **Diff Mask** (changed pixels in pink with a bounding box), **Onion Skin** (adjustable fade between A and B). |
| HTML diff | Myers algorithm, one tag per line, scripts and nonces removed, long unchanged runs collapsed. **Unified** and **Split** views. |
| CSS diff | Changes in key properties (typography, colors, spacing, `display`, `position`) per element. |
| Metadata | Comparison of element counts, window and page details. |
| HTML report | **Export HTML Report**: a standalone file (captures included) to attach to a ticket. |
| Backup | **Export JSON** of all snapshots and **Import** (validated and sanitized). **Clear Data** to erase everything. |

### 1.4 Reducing false positives and deciding

| Feature | Detail |
|---------|--------|
| Tolerance | Slider for per-pixel color tolerance. |
| Ignored regions | **Shift + drag** on the Diff Mask to exclude ads, clocks, carousels. Remembered per page, removable with **Clear ignored regions**. |
| "Golden" baseline | Pin any snapshot as the page's reference (**☆ Golden**). |
| **Approve as new baseline** | One click in the summary banner: snapshot B becomes the default reference. |
| Size warnings | Alert when the two images differ in width, or when the scope is Viewport. |
| Large images | Compared at a reduced size (marked "approximate") to stay responsive. |

### 1.5 Environments (same application, several systems)

| Feature | Detail |
|---------|--------|
| Environment groups | **🌐 Environments…**: domains that differ only by an environment name are suggested automatically, or created by hand. Nothing is hardcoded. |
| Merged when read | The same page (path + query) on several domains becomes a single entry with environment badges. Existing snapshots are merged without being rewritten. |
| Default comparison | *Other environment* (system against system) or *Previous snapshot* (before/after on the same system). |
| Host masking | In the HTML diff, host names are replaced by `{env-host}` so they do not drown the real differences. |

---

## 2. Hub

### 2.1 Features

| Feature | Detail |
|---------|--------|
| HTTP API | Receive a capture, compare immediately, timeline, compare two snapshots, approve a baseline, notes. |
| Comparison | Each capture is compared with the previous one **and** with the approved baseline (`pixelmatch` library). The verdict follows the baseline when there is one. |
| First capture | It automatically becomes the page's baseline (verdict `NEW`). |
| Page identity | Host-independent `pageKey` (given, or derived from the URL path and query). |
| Label | Free text: environment, branch, build number... Nothing is imposed. |
| History | Snapshots are never modified or deleted: the timeline is the change log. Only the baseline and notes change. |
| Capture time | Optional `capturedAt`, ignored if invalid, in the future or older than 5 years. |
| Authentication | API key per project, `read` / `write` scopes, stored hashed (SHA-256) and shown once. |
| Web dashboard | Pages with their latest verdict, timeline with a "baseline" marker, A/B comparison (side by side, difference image, blend), approval, notes, and **automatic refresh** that highlights new snapshots. |
| Demo mode | `npm run demo`: fixed key, sample history (12 snapshots on 4 pages), demo page served over http. |
| Test simulation | `npm run demo:push` sends a capture the way an automated test would. |
| Playwright / CI client | `server/clients/urd-client.js`: `snapshotPage(page, 'step')` fails the test on REGRESSION. |
| Extension sync | Upload after each capture, queue with retry when the hub is unreachable. The extension still works alone. |

### 2.2 Swappable storage

| Layer | Options | Variable |
|-------|---------|----------|
| Database | Local JSON file (default), PostgreSQL, memory (tests) | `URD_DB`, `DATABASE_URL` |
| Images | Local disk (default), Supabase Storage | `URD_STORAGE` |
| Hosting | Local Node, Docker, internal server | n/a |

Switching from one option to another only takes environment variables.

### 2.3 API reference

All routes except `/v1/health` need `Authorization: Bearer <key>` (or `X-API-Key`).

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/v1/health` | Server status, database and storage kind |
| GET | `/v1/whoami` | Project and scopes of the key |
| POST | `/v1/snapshots` | Upload a capture (PNG) and get the verdict |
| GET | `/v1/snapshots/:id` | One snapshot with its results |
| GET | `/v1/snapshots/:id/image` | The PNG image |
| PATCH | `/v1/snapshots/:id` | Add a note |
| GET | `/v1/timeline?pageKey=&label=&limit=` | History of a page, newest first |
| GET | `/v1/pages` | All pages and labels with the latest verdict |
| GET | `/v1/compare?a=&b=[&format=png]` | Compare two snapshots (JSON or difference image) |
| POST | `/v1/baselines` | Approve a snapshot as baseline |

### 2.4 Commands (in `server/`)

| Command | Effect |
|---------|--------|
| `npm run demo` | Starts the hub with the key `urd_demo_key` and the sample history |
| `npm run demo:push` | Simulates a test: `-- base` (PASS), `-- minor` (MINOR_DIFF), `-- broken` (REGRESSION), default page `/login` |
| `npm run demo:reset` | Deletes the local data |
| `npm start` | Starts the hub without demo data |
| `npm run create-key -- <project> <name>` | Creates an API key |
| `npm run migrate` | Creates the PostgreSQL tables |
| `npm test` | Runs the hub tests |

### 2.5 Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `8787` | HTTP port |
| `URD_DATA_DIR` | `./data` | Folder of the database file and images |
| `URD_DB` | `file` | `file`, `postgres` or `memory` |
| `URD_STORAGE` | `local` | `local` or `supabase` |
| `URD_MAX_BODY_BYTES` | 25 MB | Largest accepted request |
| `URD_CORS_ORIGIN` | `*` | Allowed origins |
| `URD_DIFF_THRESHOLD` | `0.1` | Per-pixel color tolerance |
| `URD_REGRESSION_PERCENT` | `0.2` | Regression threshold in % of pixels |

---

## 3. Verdicts

| Verdict | Meaning |
|---------|---------|
| `NEW` | First capture of the page and label: it becomes the baseline. |
| `PASS` | No pixel changed. |
| `MINOR_DIFF` | Less than 0.2% of pixels changed. |
| `REGRESSION` | 0.2% or more of pixels changed. |

If the two images differ in size, the extra area counts as changed.

---

## 4. Security and privacy

- **Local by default**: without syncing, the extension contacts no server.
- **Optional sync**: only if enabled, the full-page capture, URL, title and window size are sent to the chosen hub. HTML and CSS are not sent.
- **Displayed data**: captures show whatever is visible on screen. Treat them as sensitive.
- **No injection**: stored values are never interpreted as HTML (in the extension and in the hub dashboard), only raster images and http(s) links are accepted, and imports are validated.
- **Keys**: hashed on the hub, one key = one project. No rate limiting or user management yet.
- **Demo key**: `urd_demo_key` is public and meant for local use only. Never expose a hub started with `npm run demo` on a network.

---

## 5. Quality

| Item | Status |
|------|--------|
| Extension tests | 33 (text diff, environment groups, helpers, sync) |
| Hub tests | 13 (API, baseline, verdicts, file database, demo history) |
| Linter | No warnings |
| Continuous integration | Lint, extension and hub tests, and extension packaging on every push |
| Verified for real | Hub started for real: demo history, restart with persistence, upload from the extension's own code (NEW, PASS, REGRESSION verdicts, retry queue, wrong key) |

---

## 6. Known limits

- The hub only accepts PNG.
- No user management, no key management in the dashboard, no rate limiting.
- The extension does not display the hub's shared timeline yet (it only uploads).
- HTML and CSS diffs exist only in the extension, not in the hub.
- The Playwright client is provided and tested through a simulation script, not with a real Playwright installation. The Cypress command does not exist yet.
- Fonts and anti-aliasing vary between machines: compare captures taken on the same configuration.
- A very long full-page capture can be truncated (canvas size limit).

## 7. Roadmap

1. Cypress command and a CI pipeline example that fails on regression.
2. Direct upload of images to storage (no request size limit).
3. Key, project and user management from the dashboard.
4. Hub timeline displayed inside the extension.
5. HTML and CSS diff in the hub.
6. Rate limiting, quotas and configurable retention.

---

## 8. Repository structure

```
manifest.json            Extension configuration (Manifest V3)
background/              Service worker: capture, retention, hub upload
content/                 Injected script: DOM, CSS and window extraction
popup/                   Icon window: capture, quick check, Hub sync
dashboard/               Extension analysis dashboard
utils/                   IndexedDB, diffs, environments, sync (hub.js)
tests/                   Extension tests
demo/sample-app.html     Demo page with simulation buttons
server/                  The hub
  src/core/              API, authentication, PNG comparison
  src/adapters/          Databases (file, PostgreSQL, memory) and storage (disk, Supabase)
  src/seed.js            Demo history
  public/                Hub web dashboard
  clients/               Client for Playwright and CI
  scripts/               demo, demo:push, demo:reset, create-key, migrate
  tests/                 Hub tests
DEMO.md                  Step-by-step demo guide (French)
```
