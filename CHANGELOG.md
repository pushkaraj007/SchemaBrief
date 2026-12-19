# Changelog

All notable changes to SchemaBrief are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-19

### Added
- MIT open-source license, `README.md`, `PRIVACY.md`, `TERMS.md`, `SECURITY.md`, `CONTRIBUTING.md`, GitHub Issue templates, and CI workflow.
- In-app **Transparency, Docs & Governance** modal with Privacy, Terms, Docs (architecture write-ups), Changelog, and Support tabs.
- Explicit **Analytics Opt-Out** toggle (`schemabrief-analytics-opt-out`) that suppresses loading `GTM-MCB2R32R` and route tracking.
- Pre-flight file guards (`src/engine/fileGuards.ts`) with extension checks, binary magic-byte header validation (`.xlsx`/`.parquet`/`.sqlite`), 50 MB memory warnings, and 250 MB browser-RAM safety caps.
- Spreadsheet formula-injection neutralization across CSV and Excel exports.
- DuckDB-Wasm worker error listener, 30s query timeout recovery, and `resetDuckDbRuntime()` helper.
- Per-studio `StudioErrorBoundary` isolating runtime errors with retry, engine reset, and pre-filled GitHub issue links.
- Structured Express server modules (`server/config.ts`, `server/middleware.ts`, `server/routes.ts`, `server/errorHandler.ts`) with iframe-safe CSP, rate-limited `/api/health`, structured JSON logs, and graceful `SIGTERM`/`SIGINT` shutdown.
- `light` / `dark` / `system` theme preference with dynamic `theme-color` meta sync.

### Changed
- Rebranded entire visual identity from Google blue/black to warm slate & emerald/teal editorial IDE palette (`#0F766E` / `#2DD4BF` on `#FAFAF9` / `#111211`).
- Regenerated matching `favicon.svg`, multi-size RGBA `favicon.ico`, PNG favicons (`48/96`), Apple touch icon (`180`), PWA icons (`192/512`), and `og-card.svg`.
- Replaced crowded header with a lean single-row 3-zone topbar and unified `Workspace` dropdown menu.
- Simplified footer into full trust/OSS links on landing and a slim live status strip inside active workspaces.
- Extracted formatting and export helpers out of `workbenchEngine.ts` into `workbenchFormatting.ts`.
- Moved standalone blog/project markdown drafts into `docs/`.

## [0.9.0] - 2026-12-10

### Added
- 9 canonical tool routes with HTTP 301 legacy redirects, XML sitemap, `robots.txt`, `llms.txt`, and `llms-full.txt`.
- Genuine multi-size RGBA favicon ICO and PNG/PWA icon suite.
- Reciprocal creator entity schema linking and route-level analytics tracking.

## [0.8.0] - 2026-11-28

### Added
- Five-studio browser workbench (Explore, Visuals, Compare Diff, Mix & Match, Query Lab) powered by DuckDB-Wasm.
- IndexedDB workspace auto-save, named snapshots, source-locked cleaning audit trails, and diff engine.
