import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSitemapXml,
  injectRouteSeoMeta,
  resolveCanonicalOrigin,
} from './server/seoMeta.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function resolveRequestOrigin(req: express.Request): string {
  return resolveCanonicalOrigin({
    explicitPublicUrl: process.env.CANONICAL_URL || process.env.PUBLIC_APP_URL,
    envAppUrl: process.env.APP_URL,
    forwardedProto: req.headers['x-forwarded-proto'] as string | undefined,
    forwardedHost: req.headers['x-forwarded-host'] as string | undefined,
    host: req.get('host'),
    protocol: req.protocol,
    nodeEnv: process.env.NODE_ENV,
    port: PORT,
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (strictly browser-local workbench)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
    res
      .status(200)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .send(body);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res
      .status(200)
      .setHeader('Content-Type', 'application/xml; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .send(buildSitemapXml(origin));
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'schemabrief', timestamp: new Date().toISOString() });
  });

  // SPA serving with per-route SSR SEO meta injection
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const origin = resolveRequestOrigin(req);
        const rawTemplate = await fs.readFile(path.join(__dirname, 'index.html'), 'utf-8');
        const withSeo = injectRouteSeoMeta(
          rawTemplate,
          req.originalUrl,
          origin,
          process.env.GOOGLE_SITE_VERIFICATION,
        );
        const transformed = await vite.transformIndexHtml(req.originalUrl, withSeo);
        res
          .status(200)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .setHeader('Cache-Control', 'public, max-age=60')
          .end(transformed);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    const prodTemplate = await fs.readFile(path.join(distDir, 'index.html'), 'utf-8');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      }),
    );
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get('*', (req, res) => {
      const origin = resolveRequestOrigin(req);
      const html = injectRouteSeoMeta(
        prodTemplate,
        req.originalUrl,
        origin,
        process.env.GOOGLE_SITE_VERIFICATION,
      );
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .setHeader('Cache-Control', 'public, max-age=300')
        .send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SchemaBrief server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SchemaBrief server:', err);
  process.exit(1);
});
