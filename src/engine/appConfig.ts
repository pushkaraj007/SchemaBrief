/**
 * Centralized SchemaBrief application metadata, open-source links, and version info.
 * Single source of truth used across topbar, footer, trust modals, and issue links.
 */
export const APP_CONFIG = {
  name: 'SchemaBrief',
  version: '1.0.0',
  license: 'MIT',
  tagline: 'Private In-Browser Data & SQL Studio',
  canonicalOrigin: 'https://schemabrief.ai.studio',
  repoUrl: 'https://github.com/pushkaraj007/schemabrief',
  issuesUrl: 'https://github.com/pushkaraj007/schemabrief/issues',
  newBugUrl: 'https://github.com/pushkaraj007/schemabrief/issues/new?template=bug_report.yml',
  newFeatureUrl: 'https://github.com/pushkaraj007/schemabrief/issues/new?template=feature_request.yml',
  releasesUrl: 'https://github.com/pushkaraj007/schemabrief/releases',
  licenseUrl: 'https://github.com/pushkaraj007/schemabrief/blob/main/LICENSE',
  privacyUrl: 'https://github.com/pushkaraj007/schemabrief/blob/main/PRIVACY.md',
  securityUrl: 'https://github.com/pushkaraj007/schemabrief/blob/main/SECURITY.md',
  changelogUrl: 'https://github.com/pushkaraj007/schemabrief/blob/main/CHANGELOG.md',
  creator: {
    name: 'Pushkaraj Chaudhari',
    portfolioUrl: 'https://pushkaraj-writes.ai.studio/',
    githubUrl: 'https://github.com/pushkaraj007',
    linkedinUrl: 'https://www.linkedin.com/in/pushkaraj-chaudhari',
  },
  writeUps: [
    {
      title: 'Why SchemaBrief runs 100% locally in DuckDB-Wasm',
      url: 'https://pushkaraj-writes.ai.studio/writing/building-schemabrief-a-100-browser-local-data-workbench-with-duckdb-wasm',
      summary: 'Architecture rationale, local-first trade-offs, and browser WebAssembly execution model.',
    },
    {
      title: 'Engineering deep dive: engine, safety & context pruning',
      url: 'https://pushkaraj-writes.ai.studio/writing/inside-schemabrief-duckdb-wasm-context-pruning-and-engineering-a-real-sql-engine-in-the-browser',
      summary: 'Deep dive into DuckDB-Wasm execution, duplicate-trap detection, and reproducible step auditing.',
    },
  ],
  changelog: [
    {
      version: '1.0.0',
      date: '2026-12-19',
      title: 'Open-Source Production Release & Editorial IDE Redesign',
      items: [
        'Rebranded UI to warm slate & emerald/teal editorial IDE palette with light, dark, and system themes.',
        'Streamlined navigation to a single-row 3-zone topbar with a unified Workspace menu and minimal footer.',
        'Added pre-flight file size and format validation guards with clear warnings for oversized or corrupt inputs.',
        'Added CSV/XLSX formula-injection neutralization and DuckDB-Wasm worker timeout/restart recovery.',
        'Added per-studio error boundaries so an error in one studio never drops your active workspace.',
        'Added in-app Privacy Policy, Terms, Security, Docs, Changelog, and explicit Analytics Opt-Out controls.',
        'Released under the MIT License with structured Express production server, /api/health, and CI test suite.',
      ],
    },
    {
      version: '0.9.0',
      date: '2026-12-10',
      title: 'Search Indexing, Brand Assets & Entity Schema',
      items: [
        'Added 9 canonical tool routes with HTTP 301 legacy redirects, XML sitemap, robots.txt, and llms.txt.',
        'Replaced favicon with multi-size RGBA ICO and crisp PNG/PWA icons.',
        'Verified reciprocal creator entity linking and route-level analytics tracking.',
      ],
    },
    {
      version: '0.8.0',
      date: '2026-11-28',
      title: 'Five-Studio Browser Workbench',
      items: [
        'Shipped Explore, Relationship Map, Query Lab, Visuals Studio, and Mix & Match powered by DuckDB-Wasm.',
        'Added IndexedDB workspace auto-save, named snapshots, source-locked cleaning audit trails, and diff engine.',
      ],
    },
  ],
} as const;

export function buildGitHubIssueLink(title: string, details: string): string {
  const params = new URLSearchParams({
    title: title.slice(0, 100),
    body: details.slice(0, 1200),
  });
  return `${APP_CONFIG.issuesUrl}/new?${params.toString()}`;
}
