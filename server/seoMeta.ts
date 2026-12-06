export const BRAND_NAME = 'SchemaBrief';
export const PRIMARY_PUBLIC_ORIGIN = 'https://schemabrief.ai.studio';
export const DEFAULT_GOOGLE_SITE_VERIFICATION = 'SouSh1EsSnAEypGBpfFCluqk6nevQuibxX-oqX0bgJc';

export function resolveCanonicalOrigin(params: {
  explicitPublicUrl?: string;
  envAppUrl?: string;
  forwardedProto?: string;
  forwardedHost?: string;
  host?: string;
  protocol?: string;
  nodeEnv?: string;
  port?: number;
}): string {
  const cleanUrl = (raw?: string): string => {
    const trimmed = (raw || '').trim().replace(/\/+$/, '');
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  };

  // 1. Explicit override (CANONICAL_URL / PUBLIC_APP_URL) always wins
  const explicit = cleanUrl(params.explicitPublicUrl);
  if (explicit) return explicit;

  const proto = (params.forwardedProto || '').split(',')[0]?.trim() || params.protocol || 'https';
  const rawHost =
    (params.forwardedHost || '').split(',')[0]?.trim() ||
    (params.host || '').trim() ||
    '';

  const isLegacyOrRawRunApp = (val: string): boolean => {
    const lower = val.toLowerCase();
    return (
      lower.includes('autoblogger-writes') ||
      (lower.includes('.run.app') && !lower.includes('ais-dev-'))
    );
  };

  // 2. If incoming request has a clean public custom host (e.g. schemabrief.ai.studio), honor it over https
  if (
    rawHost &&
    !rawHost.startsWith('localhost') &&
    !rawHost.startsWith('127.0.0.1') &&
    !isLegacyOrRawRunApp(rawHost) &&
    !rawHost.toLowerCase().includes('ais-dev-')
  ) {
    return `https://${rawHost}`;
  }

  // 3. In production or whenever runtime injects legacy autoblogger-writes / *.run.app URL,
  // pin canonical origin strictly to https://schemabrief.ai.studio
  const envAppUrl = cleanUrl(params.envAppUrl);
  if (
    params.nodeEnv === 'production' ||
    isLegacyOrRawRunApp(rawHost) ||
    isLegacyOrRawRunApp(envAppUrl)
  ) {
    return PRIMARY_PUBLIC_ORIGIN;
  }

  // 4. Dev preview sandbox (ais-dev-...run.app) or local dev server
  if (envAppUrl) return envAppUrl;
  if (rawHost) return `${proto}://${rawHost}`;
  return `http://localhost:${params.port || 3000}`;
}

export interface RouteSeoSpec {
  path: string;
  title: string;
  description: string;
  robots: string;
  jsonLd?: ReadonlyArray<Record<string, unknown>>;
}

export const LANDING_FAQ_ITEMS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Does SchemaBrief upload my CSV, Excel, or database files to a server?',
    answer:
      'No. Every file is parsed inside a browser-local DuckDB-Wasm Web Worker running on your own machine. Zero row data leaves your browser, and you can verify this directly in your browser Network tab.',
  },
  {
    question: 'Which file formats and data sizes can I work with?',
    answer:
      'SchemaBrief opens CSV, TSV, multi-sheet Excel (.xlsx/.xls), Parquet, DuckDB, SQLite, and SQL DDL or INFORMATION_SCHEMA JSON files. Because queries execute in WebAssembly columnar memory, tens of thousands of rows filter, pivot, diff, and aggregate in milliseconds.',
  },
  {
    question: 'How does Merge & Lookup prevent Excel VLOOKUP row-multiplication bugs?',
    answer:
      'When duplicate keys exist in both tables, standard joins multiply rows and double-count totals. Before merging, SchemaBrief checks key uniqueness, warns if rows will multiply, lets you keep only the First or Last match (like VLOOKUP or XLOOKUP), and fills missing values cleanly.',
  },
  {
    question: 'Where are auto-saved workspaces and named snapshots stored?',
    answer:
      'Workspaces and named snapshots are saved exclusively in your browser’s local IndexedDB storage so your work survives refreshes without an account. You can export your data or wipe all local browser storage in one click at any time.',
  },
  {
    question: 'What export formats are supported for sharing work with a team?',
    answer:
      'You can export individual charts as crisp 2x PNG or vector SVG, export full dashboards as PNG, standalone HTML reports, or print-ready PDFs, and download cleaned tables, pivots, diffs, or joins as CSV, Excel (.xlsx), or formatted SQL.',
  },
];

export const PUBLIC_SEO_ROUTES: ReadonlyArray<RouteSeoSpec> = [
  {
    path: '/',
    title: 'SchemaBrief — Private In-Browser Data & SQL Studio',
    description:
      'SchemaBrief profiles CSV & Excel files, runs Git-style diffs, blends tables without VLOOKUP, builds charts, and runs DuckDB SQL privately in your browser.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'SchemaBrief',
        alternateName: 'SchemaBrief Studio',
        description:
          'Private in-browser CSV, Excel, Parquet, and DuckDB SQL workbench with zero file uploads.',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief',
        alternateName: 'SchemaBrief Data & SQL Studio',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires WebAssembly and IndexedDB',
        isAccessibleForFree: true,
        description:
          'SchemaBrief is a browser-local data workbench powered by DuckDB-Wasm for profiling spreadsheets, diffing tables, visual multi-key joins, cross-filtering charts, and SQL analysis with zero uploads.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        featureList: [
          'Column histograms, sortable data grid, pivot tables, formula columns, and 1-click inline data cleaning',
          'Git-style side-by-side table diff with added, removed, and cell-level numeric delta inspection',
          'Merge and lookup across tables (VLOOKUP/XLOOKUP style) with duplicate-row protection and live table saving',
          'Interactive cross-filtering chart studio with 2x PNG, vector SVG, HTML report, and PDF dashboard exports',
          'Interactive SQL DDL relationship map with automatic foreign-key inference and join-trap detection',
          'Local DuckDB SQL IDE with visual query builder, syntax formatting, saved snippets, and query history',
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  },
  {
    path: '/csv-dashboard',
    title: 'Private CSV & Excel Dashboard Builder | SchemaBrief',
    description:
      'Turn CSV, Excel, Parquet, or SQLite files into interactive cross-filtering charts, KPIs, and PNG/SVG/PDF reports in SchemaBrief with zero uploads.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief Visuals Studio',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description:
          'Private in-browser CSV and Excel dashboard builder with cross-filtering charts, global filters, and presentation-grade PNG, SVG, HTML, and PDF export.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  },
  {
    path: '/data-diff',
    title: 'Browser-Local CSV & Excel Data Diff Tool | SchemaBrief',
    description:
      'Compare two spreadsheets or database tables side-by-side in SchemaBrief to spot added, removed, and modified cells with exact numeric deltas—100% locally.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief Data Diff',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description:
          'Compare two CSV, Excel, or database tables locally in DuckDB-Wasm to highlight added, removed, and changed rows with exact numeric variance.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  },
  {
    path: '/vlookup-online',
    title: 'Merge Tables & Visual VLOOKUP Tool | SchemaBrief',
    description:
      'Merge CSV and Excel tables in SchemaBrief without fragile VLOOKUP formulas. Match across columns, prevent duplicate row multiplication, and fill #N/A gaps.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief Merge & Lookup',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description:
          'Visual multi-key table merge and VLOOKUP/XLOOKUP tool powered by DuckDB-Wasm with duplicate-row multiplication warnings and live table output.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  },
  {
    path: '/ddl-visualizer',
    title: 'SQL DDL & Schema Relationship Visualizer | SchemaBrief',
    description:
      'Map PostgreSQL, MySQL, SQL Server, Oracle, Snowflake, and DuckDB schemas visually in SchemaBrief. Infer foreign keys, detect shadow tables, and flag traps.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief Relationship Map',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description:
          'Interactive in-browser SQL DDL and schema relationship visualizer with automatic foreign-key inference, shadow table detection, and many-to-many row-multiplication warnings.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  },
  {
    path: '/text-to-sql',
    title: 'Browser SQL IDE & Query Validator | SchemaBrief',
    description:
      'Write and execute DuckDB SQL locally in SchemaBrief over CSV, Excel, and Parquet files with visual query building, formatting, snippets, and safety checks.',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'SchemaBrief Query Lab',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description:
          'In-browser DuckDB SQL workbench with visual query compilation, multi-dialect formatting, read-only safety validation, saved snippets, and execution timing.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  },
];

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function resolveRouteSeoSpec(pathname: string): RouteSeoSpec {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return PUBLIC_SEO_ROUTES.find((r) => r.path === clean) || PUBLIC_SEO_ROUTES[0];
}

export function buildSeoHeadMarkup(
  pathname: string,
  origin: string,
  googleSiteVerification?: string,
): string {
  const spec = resolveRouteSeoSpec(pathname);
  const safeOrigin = origin.replace(/\/+$/, '');
  const canonicalUrl = `${safeOrigin}${spec.path === '/' ? '/' : spec.path}`;
  const ogImageUrl = `${safeOrigin}/og-card.svg`;
  const safeTitle = escapeHtmlAttr(spec.title);
  const safeDesc = escapeHtmlAttr(spec.description);
  const safeVerification = (googleSiteVerification ?? DEFAULT_GOOGLE_SITE_VERIFICATION).trim();

  const lines: string[] = [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<meta name="robots" content="${spec.robots}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    ...(safeVerification
      ? [`<meta name="google-site-verification" content="${escapeHtmlAttr(safeVerification)}" />`]
      : []),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${BRAND_NAME}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
    `<meta property="og:image:alt" content="${safeTitle}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
  ];

  if (spec.jsonLd && spec.jsonLd.length > 0) {
    for (const entry of spec.jsonLd) {
      const type = entry['@type'];
      const ldPayload =
        type === 'WebApplication'
          ? { ...entry, url: canonicalUrl, image: ogImageUrl }
          : type === 'WebSite'
            ? { ...entry, url: `${safeOrigin}/` }
            : entry;
      lines.push(
        `<script type="application/ld+json">${JSON.stringify(ldPayload).replace(/</g, '\\u003c')}</script>`,
      );
    }
  }

  return lines.join('\n    ');
}

export function injectRouteSeoMeta(
  html: string,
  pathname: string,
  origin: string,
  googleSiteVerification?: string,
): string {
  const seoMarkup = buildSeoHeadMarkup(pathname, origin, googleSiteVerification);
  const blockRegex = /<!--SEO_META_START-->[\s\S]*?<!--SEO_META_END-->/;
  if (blockRegex.test(html)) {
    return html.replace(
      blockRegex,
      `<!--SEO_META_START-->\n    ${seoMarkup}\n    <!--SEO_META_END-->`,
    );
  }
  return html.replace('</head>', `    ${seoMarkup}\n  </head>`);
}

export function buildSitemapXml(origin: string): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const urls = PUBLIC_SEO_ROUTES.map((r) => {
    const loc = `${safeOrigin}${r.path === '/' ? '/' : r.path}`;
    const priority = r.path === '/' ? '1.0' : '0.9';
    return `  <url>\n    <loc>${escapeHtmlAttr(loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}
