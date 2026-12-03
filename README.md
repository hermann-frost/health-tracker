# health-tracker

A personal health diary for the iPhone home screen: nutrition, water, steps, workouts, weight and
blood pressure, with charts and date filters for every area and an overview page.

The app is a Progressive Web App (PWA). It is installed from Safari ("Teilen → Zum Home-Bildschirm"),
works fully offline and **keeps all data on the device**. The user interface is German; code and
documentation are English.

## Privacy

- **No server, no account, no tracking.** GitHub Pages only serves the app's static files (HTML, JS,
  CSS, icons). Nothing is ever uploaded.
- **Data lives only on the device**, as one JSON document in the web app's `localStorage`
  (key `health-tracker-v1`). On iOS, home-screen apps have their own storage that Safari's 7-day
  clean-up does not touch.
- **Enforced by the browser:** the production build contains a Content Security Policy
  (`connect-src 'self'`, `form-action 'none'`, …, see [`build/csp.ts`](build/csp.ts)). Even a bug or
  a compromised dependency could not send data to another server; the browser would block it.
- **Tested:** [`tests/e2e/privacy.spec.ts`](tests/e2e/privacy.spec.ts) records every request the app
  makes and fails if one goes anywhere but the app's own origin, and checks that the CSP blocks
  requests to other servers.
- Backups are files the user saves explicitly (e.g. in the Files app). Importing merges them
  locally.

## Getting started

Requirements: Node.js 22.12 or newer (`.nvmrc`).

```sh
npm install
npx playwright install      # browsers for the end-to-end tests (once)
npm run dev                 # http://localhost:5173 with hot reload
```

To try it on an iPhone in the same Wi-Fi: `npm run dev -- --host`, then open the shown network URL
in Safari. (Offline mode and the service worker only run in the production build:
`npm run build && npm run preview -- --host`.)

## Scripts

| Script                  | What it does                                                     |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run dev`           | Development server                                               |
| `npm run build`         | Type check and production build into `dist/`                     |
| `npm run preview`       | Serves `dist/` on port 4173                                      |
| `npm test`              | Unit tests (Vitest)                                              |
| `npm run test:coverage` | Unit tests with coverage report (`coverage/index.html`)          |
| `npm run test:e2e`      | End-to-end tests (Playwright) against the production build       |
| `npm run lint`          | ESLint, including the layer rules below                          |
| `npm run typecheck`     | TypeScript (strict)                                              |
| `npm run format`        | Prettier                                                         |
| `npm run check`         | Everything CI runs: format, lint, types, unit + end-to-end tests |
| `npm run icons`         | Regenerates the app icons (Python + Pillow)                      |

## Project structure

```
src/
  core/            Generic helpers without app knowledge: dates, number formatting, safe HTML, ids, math
  domain/          Business logic, pure functions: nutrition model, food library (form input, search,
                   duplicates), steps, sport, weight, blood pressure, goals, date ranges and chart buckets
  storage/         Data model (schema), format migrations, Store (localStorage persistence),
                   backup export/import
  platform/        Browser and iOS integration: share sheet, clipboard, service worker registration,
                   iOS keyboard workaround
  ui/
    App.ts         Application shell: state, rendering, event routing
    views/         One class per screen (Home, Nutrition, Steps, Sport, Body, Settings)
    sheets/        Bottom sheets for entering and editing data
    charts/        Pure SVG chart renderers and the chart registry (touch read-out)
  service-worker/  Service worker template (offline cache)
  styles/          CSS
  main.ts          Entry point
build/             Vite plugins: Content Security Policy, service worker generation; icon script
public/            Static files: web manifest, icons
tests/
  unit/            Vitest, mirrors src/ (core, domain, storage, charts, build)
  e2e/             Playwright: user flows, backup, privacy, offline
```

### Layers

```
core  ←  domain  ←  storage  ←  ui  →  platform
```

Each layer may only use the layers to its left (`platform` only uses `core`). ESLint enforces this
(`no-restricted-imports` in [`eslint.config.js`](eslint.config.js)), so the business logic stays
free of UI and browser code and can be unit-tested in Node.

### UI

There is no UI framework. Views and sheets are small classes that render HTML with a tagged
template (`html\`…\``) that **escapes every value by default** ([`src/core/html.ts`](src/core/html.ts)),
so user input can never inject markup. Clicks are handled by event delegation: elements carry a
`data-act`attribute and the`App` routes the action to the open sheet or the current view. Charts
are plain SVG drawn at real pixel size by pure functions ([`src/ui/charts/render.ts`](src/ui/charts/render.ts)).

## Data format

One JSON document with its format version in `v` ([`src/storage/schema.ts`](src/storage/schema.ts)):

```jsonc
{
  "v": 5,
  "goals": { "k": 2200, "p": 140, "c": 240, "f": 70, "sf": 24, "s": 50, "b": 30, "o": 550, "w": 1500,
             "steps": 8000, "sportMin": 150, "height": 0, "wGoal": 0 },
  "prefs": { "nut": true, "steps": true, "sport": true, "weight": true, "bp": true, "collapsedMeals": ["b"] },
  "foods":    { "<id>": { "name": "Skyr natur", "brand": "Arla", "u": "g", "k": 63, "f": 0.2, "sf": 0.1, "c": 4, "s": 4,
                          "b": 0, "p": 11, "o": 0, "pl": "Becher", "pg": 450, "ts": 1764500000000 } },
  "dishes":   { "<id>": { "name": "…", "n": 2, "items": [{ "id": "<food id>", "name": "…", "brand": "…", "g": 200, "u": "g", "per": { … } }] } },
  "days":     { "2026-11-30": { "date": "2026-11-30", "w": 750, "supps": ["am"], "entries": [ … ] } },
  "steps":    { "2026-11-30": 8421 },
  "workouts": { "<id>": { "type": "run", "date": "2026-11-30", "time": "18:00", "dur": 42, "dist": 8.2, "kcal": "", "int": "m", "note": "" } },
  "weights":  { "<id>": { "date": "2026-11-30", "time": "07:00", "kg": 82.4, "note": "" } },
  "bp":       { "<id>": { "date": "2026-11-30", "time": "07:10", "sys": 128, "dia": 82, "pulse": 64, "arm": "l", "note": "" } }
}
```

Nutrient keys are short for compactness and compatibility with existing backups: `k` kcal, `f` fat,
`sf` saturated fat (part of fat), `c` carbohydrates, `s` sugar (part of carbohydrates), `b` fibre,
`p` protein, `o` fruit & vegetables (g). Food values are per 100 g/ml; a food's `o` says how
much of these 100 counts as fruit & vegetables (100 for an apple, e.g. 22 for a ready meal with
vegetables, 0 for bread). `prefs.collapsedMeals` lists
the meals collapsed in the diary (`b` breakfast, `l` lunch, `d` dinner, `s` snacks). `days.*.w` is
the water in ml, `days.*.supps` the times supplements were taken (`am` morning, `pm` evening; left
out when none).

A food is identified by its **name and optional brand** (`brand` is left out when empty), so the
library can hold "Skyr natur" from two dairies, but not the same food twice. Search matches name and
brand, ignoring case and accents. Diary entries and dish ingredients keep a snapshot of name, brand
and values (`per`, per gram or per portion) so the history does not change when a food is edited or
deleted later.

Size: daily food logging adds roughly 0.5 MB per year; Safari allows about 5 MB of `localStorage`
per web app, which lasts many years. If a write ever fails, the app shows a message and keeps
working in memory, and stored data that cannot be read is kept under `health-tracker-v1-unreadable`
instead of being overwritten. Moving to IndexedDB would be the next step if that limit ever matters.

### Format versions and migrations

Every change to the shape of the data bumps `DATA_FORMAT_VERSION` and adds one step to
[`src/storage/migrations.ts`](src/storage/migrations.ts) that upgrades documents of the previous
version (version 4: every existing food, dish ingredient and diary entry gets `sf: 0`; version 5:
the switch `og` of a food becomes the amount `o`, 100 or 0). The
store runs the steps when the app starts and writes the upgraded data back immediately; backup
import runs them before validating. The rest of the app only ever sees the current format, so it
needs no fallbacks for old data. Documents without `v` are treated as version 3 (data from app
version 0.1.0 and the earlier single-file app). Data from a newer app version is never overwritten:
the store keeps a copy under `health-tracker-v1-v<version>`, and backup import refuses it.

A new optional field whose absence already has the right meaning (like `supps`: no list means none
taken, just as on a day without any log) needs no migration. Everything else does: new required
fields, new values in existing records, renamed or restructured fields.

To change the format: bump `DATA_FORMAT_VERSION`, add a migration step, adapt the types and the
backup sanitisers, and add tests (`tests/unit/storage/migrations.test.ts` checks that the steps
form a gapless chain up to the current version; `tests/e2e/migration.spec.ts` starts the app with
data in the previous format).

**Backup** ("Einstellungen → Backup sichern") is the same document plus `app` and `exportedAt`,
saved as **one** file `health-backup-YYYY-MM-DD.json`. Only the file is passed to the iOS share
sheet (no title or text), otherwise iOS saves an additional text file. Import migrates, validates
and sanitises every record ([`src/storage/backup.ts`](src/storage/backup.ts)) and merges it: records
with the same id are replaced, others are kept. Backups of earlier versions and of the single-file
app are accepted, and data under the old storage key is taken over on first start.

## Steps from Apple Health

Web apps cannot read HealthKit, and iOS does not hand data to a home-screen web app when another
app opens it. Steps therefore come in through an iOS Shortcut and the clipboard:

1. The user creates the Shortcut **"Schritte holen"** once (the in-app help under "Schritte"
   explains it): find step samples of the last 7 days grouped by day, write one line
   `yyyy-MM-dd_count` per day, copy the lines to the clipboard.
2. "Schritte holen" in the app opens
   `shortcuts://x-callback-url/run-shortcut?name=Schritte%20holen&x-success=webapp://<host>/<path>`
   ([`src/platform/shortcuts.ts`](src/platform/shortcuts.ts)). Shortcuts runs and returns to the
   app (iOS 26 `webapp://`; otherwise the user switches back).
3. On return the app offers "Einsetzen". Reading the clipboard needs that tap on iOS. The steps of
   all 7 days are saved, so late steps of earlier days are corrected too.

Opening the app with `#steps=2026-11-30_8421;2026-11-29_10203` imports steps as well, e.g. on
platforms that pass the address to the app.

The parser ([`src/domain/steps.ts`](src/domain/steps.ts)) also accepts lines like
`28.11.2026, 00:00 8.432`. The in-app help under "Schritte" explains the setup step by step.

## Testing

- **Unit tests** (Vitest, `tests/unit/`) cover core, domain, storage, chart rendering and the build
  plugins; coverage thresholds are enforced (`vitest.config.ts`). Tests run in the `Europe/Berlin`
  time zone so date logic (including daylight saving time) is deterministic.
- **End-to-end tests** (Playwright, `tests/e2e/`) run the production build in an iPhone-sized WebKit
  (`iphone-webkit`) and an Android-sized Chromium (`mobile-chromium`) with a fixed date. They cover
  the main flows of every area, backup export (exactly one file) and import, upgrading data stored
  by the previous version, the privacy guarantees and offline use. Run a single project with `npx playwright test --project=iphone-webkit`.

Things that need a real iPhone and are checked by hand: installing to the home screen, the share
sheet, the Shortcut import and the iOS 26 keyboard workaround
([`src/platform/keyboardFix.ts`](src/platform/keyboardFix.ts)).

## Deployment

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs all checks on every push and pull request
and deploys `dist/` to GitHub Pages from `main`. In the repository settings set
**Pages → Build and deployment → Source: GitHub Actions** once.

The service worker is generated at build time with a cache name derived from the content of all
files, so every deployment is picked up the next time the app is opened with a connection.

## Versioning

The version shown in the app ("Einstellungen → App") comes from `package.json`. Bump it with
`npm version patch|minor|major` before pushing a release.
