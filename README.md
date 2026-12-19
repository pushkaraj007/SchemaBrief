# SchemaBrief

**Private, 100% browser-local data workbench and SQL studio powered by DuckDB-Wasm.**

Live app: [schemabrief.ai.studio](https://schemabrief.ai.studio/) · Author: [Pushkaraj Chaudhari](https://pushkaraj-writes.ai.studio/) · License: [MIT](./LICENSE)

SchemaBrief lets you drop CSV, TSV, Excel (`.xlsx`/`.xls`), JSON, Parquet, DuckDB, SQLite, or SQL DDL files straight into the browser to profile columns, clean messy values with reversible audit trails, compare diffs, blend tables without VLOOKUP, build interactive charts, and run DuckDB SQL—without uploading your datasets to any server.

## Five Focused Studios

- **Explore** — Column health profiling, mini-histograms, pivot tables, source-locked cleaning steps, exception isolation, and formula columns.
- **Visuals** — Cross-filtering charts, KPIs, and clean 2× PNG, SVG, HTML, and print-ready PDF exports.
- **Compare Diff** — Git-style row and schema comparisons between two tables or spreadsheet snapshots with numeric variance reporting.
- **Mix & Match** — Visual joins and VLOOKUP/XLOOKUP-style blending with duplicate-key protection, plus interactive ER/relationship schema maps.
- **Query Lab** — DuckDB-Wasm SQL IDE with schema explorer, syntax validation, saved snippets, and query history.

## Privacy & Architecture

```
Browser Sandbox (DuckDB-Wasm Worker + IndexedDB)
  ├── Pre-flight file guards (extension, magic-byte header, 50 MB warn / 250 MB cap)
  ├── Smart tabular parser + source-locked baseline & audit steps
  ├── Formula-injection neutralization on CSV / Excel exports
  └── Automatic worker timeout (30s) & crash reset recovery

Static / SEO Node Server (Express)
  ├── No database, no authentication, no file-upload endpoints
  ├── Iframe-safe Content Security Policy & security headers
  ├── /api/health, HTTP 301 legacy redirects, robots.txt, sitemap.xml, llms.txt
  └── Structured JSON request logs (never logs queries or payloads)
```

Read the full disclosures in [PRIVACY.md](./PRIVACY.md) and [SECURITY.md](./SECURITY.md).

## Local Development

**Requirements:** Node.js 20+

```bash
npm install
npm run dev      # Starts dev server on http://localhost:3000
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm test         # Runs Vitest unit, security, SEO & resilience suites
npm run build    # Production Vite build
```

Optional environment variables are documented in [`.env.example`](./.env.example).

## Support & Contributing

- Bug reports & feature requests: [GitHub Issues](https://github.com/pushkaraj007/schemabrief/issues)
- Security vulnerabilities: [SECURITY.md](./SECURITY.md)
- Contributing guide: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Release history: [CHANGELOG.md](./CHANGELOG.md)

## License

Released under the [MIT License](./LICENSE).
