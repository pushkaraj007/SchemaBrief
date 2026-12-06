import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildSitemapXml,
  injectRouteSeoMeta,
  PRIMARY_PUBLIC_ORIGIN,
  PUBLIC_SEO_ROUTES,
  resolveCanonicalOrigin,
} from '../server/seoMeta.ts';
import { parseSchemaInput } from '../src/engine/ddlParser.ts';
import { analyzeSchema } from '../src/engine/schemaAnalyzer.ts';
import { parseSmartCsvText } from '../src/engine/smartTabularParser.ts';
import { validateSqlAgainstSchema } from '../src/engine/sqlValidator.ts';

function walkCodeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...walkCodeFiles(full));
    } else if (/\.(ts|tsx|js|jsx|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('SchemaBrief Production Audits, Security & Benchmarks', () => {
  it('benchmarks 10,000-row messy CSV parsing throughput and type inference', () => {
    const regions = ['North America', 'EMEA', 'APAC', 'LATAM'];
    const lines = [
      'Quarterly Commerce Export — Finance Dept',
      'order_id,customer_code,order_date,region,gross_revenue,discount_pct,notes',
    ];
    for (let i = 1; i <= 10_000; i++) {
      const region = regions[i % regions.length];
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String((i % 12) + 1).padStart(2, '0');
      const rev = `$${(1200 + (i % 950) * 17.5).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
      const disc = `${((i % 15) * 0.5).toFixed(1)}%`;
      lines.push(
        `ORD-${10000 + i},C-${100 + (i % 500)},2025-${month}-${day},${region},"${rev}",${disc},"Batch, ok #${i}"`,
      );
    }
    const csv = lines.join('\n');

    const start = performance.now();
    const parsed = parseSmartCsvText(csv, 'orders_10k.csv');
    const elapsedMs = performance.now() - start;

    expect(parsed.rowCount).toBe(10_000);
    expect(parsed.cleanedRows.length).toBe(10_000);
    expect(parsed.columns.length).toBe(7);
    expect(parsed.columns.find((c) => c.name === 'gross_revenue')?.inferredUnit).toBe('currency');
    expect(parsed.columns.find((c) => c.name === 'discount_pct')?.inferredUnit).toBe('percent');
    expect(parsed.columns.find((c) => c.name === 'order_date')?.sqlType).toBe('DATE');
    // Must stay fast enough for responsive browser-local usage (< 1500ms for 10k rows)
    expect(elapsedMs).toBeLessThan(1500);
    console.log(
      `[BENCHMARK] Smart CSV Parser: 10,000 rows parsed & typed in ${elapsedMs.toFixed(1)}ms (${Math.round(10_000 / (elapsedMs / 1000)).toLocaleString()} rows/sec)`,
    );
  });

  it('benchmarks 50-table SQL DDL parsing, FK inference, shadow detection & join-trap analysis', () => {
    const chunks: string[] = [
      `CREATE TABLE CUSTOMERS (cust_id INT PRIMARY KEY, company_name VARCHAR(120), region VARCHAR(24), status VARCHAR(16));`,
      `CREATE TABLE CUSTOMERS_HIST (hist_id INT PRIMARY KEY, cust_id INT, company_name VARCHAR(120), region VARCHAR(24), dt_eff DATE);`,
    ];
    for (let i = 1; i <= 48; i++) {
      chunks.push(
        `CREATE TABLE FACT_BATCH_${i} (id INT PRIMARY KEY, cust_id INT REFERENCES CUSTOMERS(cust_id), region VARCHAR(24), status VARCHAR(16), amount_usd DECIMAL(14,2), order_date DATE);`,
      );
    }
    const ddl = chunks.join('\n\n');

    const start = performance.now();
    const parsed = parseSchemaInput(ddl, 'enterprise_50.sql', 'ddl');
    const analyzed = analyzeSchema(parsed, { tables: {}, columns: {} });
    const elapsedMs = performance.now() - start;

    expect(analyzed.tables.length).toBe(50);
    expect(analyzed.tables.find((t) => t.name === 'CUSTOMERS_HIST')?.role).toBe('shadow');
    expect(analyzed.edges.some((e) => e.kind === 'declared' || e.kind === 'inferred')).toBe(
      true,
    );
    expect(analyzed.edges.some((e) => e.kind === 'trap')).toBe(true);
    expect(elapsedMs).toBeLessThan(250);
    console.log(
      `[BENCHMARK] DDL + Schema Analyzer: 50 tables & ${analyzed.edges.length} edges analyzed in ${elapsedMs.toFixed(1)}ms`,
    );
  });

  it('validates read-only SQL security, adversarial injections, CTEs, and validation latency', () => {
    const ddl = `
      CREATE TABLE CUSTOMERS (cust_id VARCHAR PRIMARY KEY, company_name VARCHAR, region VARCHAR);
      CREATE TABLE CUSTOMERS_HIST (hist_id INT PRIMARY KEY, cust_id VARCHAR, company_name VARCHAR);
      CREATE TABLE ORDERS (order_id VARCHAR PRIMARY KEY, cust_id VARCHAR REFERENCES CUSTOMERS(cust_id), region VARCHAR, gross_revenue DOUBLE);
    `;
    const analyzed = analyzeSchema(parseSchemaInput(ddl, 'test.sql', 'ddl'), {
      tables: {},
      columns: {},
    });

    // Safe complex CTE + string literal containing "DELETE"
    const cteOk = validateSqlAgainstSchema(
      `WITH paid AS (SELECT o.cust_id, o.gross_revenue FROM ORDERS o WHERE o.order_id != 'DELETE_TEST')
       SELECT c.company_name, SUM(p.gross_revenue) AS total_rev
       FROM paid p JOIN CUSTOMERS c ON p.cust_id = c.cust_id
       GROUP BY 1 ORDER BY 2 DESC LIMIT 10;`,
      analyzed,
      'DuckDB',
    );
    expect(cteOk.valid).toBe(true);
    expect(cteOk.readOnlySafe).toBe(true);

    // DuckDB native SUMMARIZE statement allowed
    const summarizeOk = validateSqlAgainstSchema('SUMMARIZE SELECT * FROM ORDERS;', analyzed, 'DuckDB');
    expect(summarizeOk.valid).toBe(true);

    // Block all destructive write / injection vectors
    const attacks = [
      'DROP TABLE ORDERS;',
      'DELETE FROM ORDERS WHERE 1=1;',
      'UPDATE ORDERS SET gross_revenue = 0;',
      'INSERT INTO ORDERS VALUES (1, 1, \'NA\', 0);',
      'SELECT * FROM ORDERS; DROP TABLE CUSTOMERS;',
      'COPY ORDERS TO \'leak.csv\';',
      'ATTACH \'other.db\' AS ext;',
    ];
    for (const q of attacks) {
      const res = validateSqlAgainstSchema(q, analyzed, 'DuckDB');
      expect(res.valid, `Expected attack to be blocked: ${q}`).toBe(false);
      expect(res.readOnlySafe, `Expected readOnlySafe=false: ${q}`).toBe(false);
    }

    // Shadow table warning + unknown column error + syntax balance check
    const shadowRes = validateSqlAgainstSchema('SELECT * FROM CUSTOMERS_HIST;', analyzed, 'DuckDB');
    expect(shadowRes.issues.some((i) => i.code === 'SHADOW_TABLE')).toBe(true);

    const unclosedRes = validateSqlAgainstSchema(
      'SELECT SUM(gross_revenue FROM ORDERS;',
      analyzed,
      'DuckDB',
    );
    expect(unclosedRes.valid).toBe(false);
    expect(unclosedRes.issues.some((i) => i.code === 'SYNTAX_ERROR')).toBe(true);

    // Benchmark 500 validations
    const start = performance.now();
    for (let i = 0; i < 500; i++) {
      validateSqlAgainstSchema(
        'SELECT c.company_name, SUM(o.gross_revenue) FROM ORDERS o JOIN CUSTOMERS c ON o.cust_id = c.cust_id GROUP BY 1;',
        analyzed,
        'DuckDB',
      );
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs / 500).toBeLessThan(2);
    console.log(
      `[BENCHMARK] SQL Safety Validator: 500 queries in ${elapsedMs.toFixed(1)}ms (${(elapsedMs / 500).toFixed(3)}ms/query)`,
    );
  });

  it('enforces strict SEO title/description lengths, canonicals, OG/Twitter tags, JSON-LD, and sitemap', () => {
    const origin = 'https://schemabrief.example.run.app';
    const baseHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');

    expect(PUBLIC_SEO_ROUTES.length).toBeGreaterThanOrEqual(6);

    for (const route of PUBLIC_SEO_ROUTES) {
      expect(route.title.length, `Title length for ${route.path}`).toBeGreaterThanOrEqual(30);
      expect(route.title.length, `Title length for ${route.path}`).toBeLessThanOrEqual(60);
      expect(route.title, `Brand name in title for ${route.path}`).toContain('SchemaBrief');
      expect(route.description.length, `Description length for ${route.path}`).toBeGreaterThanOrEqual(
        120,
      );
      expect(route.description.length, `Description length for ${route.path}`).toBeLessThanOrEqual(
        160,
      );

      const rendered = injectRouteSeoMeta(baseHtml, route.path, origin, 'test-gsc-token');
      const expectedCanonical = `${origin}${route.path === '/' ? '/' : route.path}`;
      expect(rendered).toContain(`<link rel="canonical" href="${expectedCanonical}" />`);
      expect(rendered).toContain(`<meta name="google-site-verification" content="test-gsc-token" />`);
      expect(rendered).toContain(`property="og:site_name" content="SchemaBrief"`);
      expect(rendered).toContain(`property="og:title"`);
      expect(rendered).toContain(`property="og:url" content="${expectedCanonical}"`);
      expect(rendered).toContain(`property="og:image" content="${origin}/og-card.svg"`);
      expect(rendered).toContain(`name="twitter:card" content="summary_large_image"`);
      expect(rendered).toContain(`name="twitter:image" content="${origin}/og-card.svg"`);
      expect(rendered).toContain(`application/ld+json`);

      // Parse every injected JSON-LD block to verify strict valid JSON
      const ldMatches = [
        ...rendered.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
      ];
      expect(ldMatches.length).toBeGreaterThanOrEqual(1);
      for (const m of ldMatches) {
        const parsed = JSON.parse(m[1]) as { '@context'?: string; '@type'?: string };
        expect(parsed['@context']).toBe('https://schema.org');
        expect(parsed['@type']).toBeTruthy();
      }
    }

    // Root route must include WebSite, WebApplication, FAQPage rich schemas, and GSC verification tag
    const homeHtml = injectRouteSeoMeta(baseHtml, '/', origin);
    expect(homeHtml).toContain(
      '<meta name="google-site-verification" content="SouSh1EsSnAEypGBpfFCluqk6nevQuibxX-oqX0bgJc" />',
    );
    expect(homeHtml).toContain('"@type":"WebSite"');
    expect(homeHtml).toContain('"@type":"WebApplication"');
    expect(homeHtml).toContain('"@type":"FAQPage"');

    // Sitemap lists every public route cleanly
    const sitemap = buildSitemapXml(origin);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    for (const route of PUBLIC_SEO_ROUTES) {
      const expectedLoc = `${origin}${route.path === '/' ? '/' : route.path}`;
      expect(sitemap).toContain(`<loc>${expectedLoc}</loc>`);
    }

    // Production/proxy origin resolver must never leak legacy autoblogger-writes or raw Cloud Run URLs
    expect(
      resolveCanonicalOrigin({
        envAppUrl: 'https://autoblogger-writes-415043246197.asia-southeast1.run.app',
        host: 'autoblogger-writes-415043246197.asia-southeast1.run.app',
        nodeEnv: 'production',
      }),
    ).toBe(PRIMARY_PUBLIC_ORIGIN);
    expect(
      resolveCanonicalOrigin({
        envAppUrl: 'https://autoblogger-writes-415043246197.asia-southeast1.run.app',
        forwardedHost: 'schemabrief.ai.studio',
        forwardedProto: 'https',
        nodeEnv: 'production',
      }),
    ).toBe('https://schemabrief.ai.studio');
  });

  it('passes zero-leak, zero-bloat, and no-unsafe-sink static production checks', () => {
    // 1. Public folder contains zero leftover app images/PDFs (ignore chat attachments in assets/aistudio)
    const publicEntries = (fs.readdirSync(path.resolve('public'), { recursive: true }) as string[]).filter(
      (f) => !f.replace(/\\/g, '/').startsWith('assets/aistudio'),
    );
    const disallowedAssets = publicEntries.filter((f) =>
      /\.(png|jpe?g|webp|gif|pdf|mp4|mov)$/i.test(f),
    );
    expect(disallowedAssets).toEqual([]);
    expect(publicEntries).toContain('favicon.svg');

    // 2. Scan src/ and server/ for forbidden sinks, leaks, or legacy autopilot/firebase remnants
    const codeFiles = [
      ...walkCodeFiles(path.resolve('src')),
      ...walkCodeFiles(path.resolve('server')),
      path.resolve('server.ts'),
    ];
    for (const file of codeFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `Forbidden dangerouslySetInnerHTML in ${file}`).not.toContain(
        'dangerouslySetInnerHTML',
      );
      expect(content, `Forbidden window.alert in ${file}`).not.toMatch(/\bwindow\.alert\s*\(/);
      expect(content, `Forbidden window.open in ${file}`).not.toMatch(/\bwindow\.open\s*\(/);
      expect(content, `Forbidden eval() in ${file}`).not.toMatch(/\beval\s*\(/);
      expect(content, `Leftover firebase reference in ${file}`).not.toMatch(/\bfirebase\b/i);
      expect(content, `Leftover autopilot reference in ${file}`).not.toMatch(/\bautopilot\b/i);
    }

    // 3. index.html contains no third-party analytics/tracking scripts
    const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');
    expect(indexHtml).not.toMatch(/googletagmanager|google-analytics|mixpanel|segment|hotjar/i);
  });
});
