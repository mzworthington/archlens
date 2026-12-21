# `@archlens/canvas`

Front-end for **ArchLens Canvas**. Vite, React, React Flow and Zustand.

Interactive canvas over **BlueprintSpec**: local folder authoring, diagrams that stay in sync with the canvas and optional read-only catalogs published from CI.

---

## 🎨 Key Features

- **Bi-directional Sync:** Edit diagrams graphically on the canvas, or edit the underlying declarative YAML in Explorer → **Schema** (side-by-side with the canvas when the left panel is open).
- **C4 Architecture Navigation:** Double-click boundary nodes (e.g. system containers) to drill down into components, and press `Escape` to zoom back out to higher-level views.
- **Local authoring:** Open a local `.archlens/blueprints/` folder for read/write via the File System Access API; drafts persist in IndexedDB until you commit via Pending Changes.
- **Published catalogs:** **Load sandbox** uses the remote BlueprintSpec corpus on Cloudflare R2 when `VITE_REMOTE_CATALOG_BASE_URL` is set (default in `.env.development` → `https://blueprints.archlens.dev/estates/samples/`). Unset or empty falls back to mirrored `samples/` under `/bundled-blueprints/` (PR/offline). See [`.env.example`](./.env.example).
- **Share-link collab:** Production builds set `VITE_COLLAB_WS_URL=wss://collab.archlens.dev`. Local default is BroadcastChannel; point at a local Worker with `VITE_COLLAB_WS_URL=ws://127.0.0.1:8787`.
- **PostHog:** Optional. Set `POSTHOG_TOKEN` (project `phc_` key). Unset skips init. Events go to `https://a.mzworthington.co.uk` unless `POSTHOG_HOST` is set. See [`.env.example`](./.env.example).
- **Bundled demo:** **Open demo blueprints** loads the mirrored `samples/` tree under `/bundled-blueprints/` (all peer context diagrams) read-only. **Open folder** uses the File System Access API for a writable workspace. Deep links like `/workspace/backstage` auto-load the bundled demo.
- **Offline / PWA:** Production builds register a service worker that precaches the app shell so returning visits work offline; local IndexedDB and File System Access continue without a network. Installable via the browser “Install app” / Add to Home Screen prompt.
- **Design System Showcase:** Includes a built-in Design System Showcase page (`/design-system`) demonstrating all atomic component states, buttons, property panel attributes and visual styles.
- **ChaosLens:** Toggle **Resilience** in the bottom toolbar to model fault injection and blast-radius impact on the active diagram (see [ChaosLens](../../../docs/guide/chaoslens.md)).
- **TraceLens:** Explorer → **TraceLens** tab for git metrics, dependency/coupling overlays and the **TraceLens** full-page estate ranking (`?lens=tracelens`).

---

## 🚀 Running the Web App

### Dev Server

To start the React development server during local development:

```bash
pnpm dev
```

### Production Build

To compile the production assets (placed in `app/packages/canvas/dist/`), run from the `/app` directory:

```bash
pnpm --filter @archlens/canvas build
```

To preview the compiled production build locally:

```bash
pnpm --filter @archlens/canvas preview
```

---

## 🎭 E2E Testing (Playwright)

We use Playwright for complete browser-level integration testing (verifying panel expansion, URL parameters syncing and visual C4 navigation zoom-in/out journeys).

To execute the E2E tests, run from the `/app` directory:

```bash
pnpm --filter @archlens/canvas test:e2e
```

When E2E tests are run, Playwright attaches a screenshot per test to the HTML report and records a WebM video on failure (`test-results/`, uploaded in CI).

Record product-guide GIFs (opt-in; `ffmpeg` from `mise install`):

```bash
mise install
pnpm record:docs-media
```

Writes `docs/screenshots/chaoslens.gif`, `tracelens.gif` and `canvas-tour.gif` at 1280px / 8 fps (20 MiB budget). The same run writes two stills: the startup chooser (`6-startup-chooser.png`) and named collab cursors (`9-collab-cursors.png`). The cursor still is also written by `e2e-collab-cursors.spec.ts` when `RECORD_DOCS_MEDIA=1`. Regenerate the chooser still on its own with `RECORD_DOCS_MEDIA=1 DOCS_MEDIA_SKIP_GIF=1 pnpm exec playwright test --config playwright.docs-media.config.ts -g 6-startup-chooser.png` from this package. Other static PNGs (Mermaid merge, panels) stay in `docs/screenshots/` and are referenced from [canvas.md](../../../docs/guide/canvas.md).

---

## 🧪 Unit Testing

To run the front-end unit test suite (using Vitest + JSDOM), run from the `/app` directory:

```bash
pnpm --filter @archlens/canvas test
```
