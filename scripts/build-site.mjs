import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

import { canonicalUrl, routeToFile, siteConfig } from '../site/config.mjs';
import { contentPages, publicPages, publicRoutes } from '../site/pages.mjs';
import {
  makeBreadcrumbSchema,
  renderBreadcrumbs,
  renderCompatibilityHub,
  renderConnectionDiagram,
  renderDocsIndex,
  renderGuideRedirect,
  renderHomePage,
  renderLegacyDocsPage,
  renderPage,
  renderPurchaseCta,
  renderStoreBadges,
} from '../site/templates.mjs';
import { validateCompatibilityRecords } from './validate-site.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function interpolate(source) {
  return source
    .replaceAll('{{APP_STORE_URL}}', siteConfig.appStoreUrl)
    .replaceAll('{{GOOGLE_PLAY_URL}}', siteConfig.googlePlayUrl)
    .replaceAll('{{DIY_ETSY_URL}}', siteConfig.diyEtsyUrl)
    .replaceAll('{{ASSEMBLED_ETSY_URL}}', () => siteConfig.assembledEtsyUrl)
    .replaceAll('{{ASSEMBLED_PRICE}}', () => `$${siteConfig.assembledPrice}`)
    .replace(/<!-- store-badges -->[\s\S]*?<!-- \/store-badges -->/, renderStoreBadges)
    .replaceAll('{{CONNECTION_DIAGRAM}}', renderConnectionDiagram)
    .replaceAll('{{PURCHASE_CTA}}', renderPurchaseCta);
}

function withoutFirstMarkdownHeading(source) {
  return source.replace(/^#\s+.+(?:\r?\n)+/, '');
}

function pageSchema(page) {
  const types = {
    article: 'Article', software: 'SoftwareApplication', documentation: 'TechArticle',
    collection: 'CollectionPage', about: 'AboutPage',
  };
  const base = {
    '@context': 'https://schema.org',
    '@type': types[page.kind],
    name: page.h1,
    headline: page.h1,
    datePublished: page.published,
    dateModified: page.modified,
    description: page.description,
    url: canonicalUrl(page.route),
    author: { '@type': 'Organization', name: 'RunBridge', url: siteConfig.origin },
    publisher: { '@type': 'Organization', name: 'RunBridge', url: siteConfig.origin },
  };
  if (page.kind === 'software') {
    delete base.headline;
    base.applicationCategory = 'UtilitiesApplication';
    base.operatingSystem = 'iOS, Android';
    base.isAccessibleForFree = true;
    base.downloadUrl = [siteConfig.appStoreUrl, siteConfig.googlePlayUrl];
  } else {
    base.mainEntityOfPage = base.url;
    base.image = new URL(page.socialImage ?? siteConfig.socialImage, siteConfig.origin).href;
  }
  return base;
}

function sitemapEntry(route) {
  const page = publicPages.find((item) => item.route === route);
  const date = page?.modified ?? page?.published;
  return `  <url><loc>${canonicalUrl(route)}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
}

async function writeRoute(outputDir, route, html) {
  const filename = path.join(outputDir, routeToFile(route));
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, html, 'utf8');
}

export async function buildSite({ outputDir = projectRoot } = {}) {
  const records = JSON.parse(await readFile(path.join(projectRoot, 'site', 'compatibility.json'), 'utf8'));
  const compatibilityErrors = validateCompatibilityRecords(records);
  if (compatibilityErrors.length) throw new Error(compatibilityErrors.join('\n'));

  if (path.resolve(outputDir) !== projectRoot) {
    for (const relative of ['style.css', 'updater.html', 'extractor.html', 'analyzer.html', 'terms.html']) {
      await mkdir(path.dirname(path.join(outputDir, relative)), { recursive: true });
      await copyFile(path.join(projectRoot, relative), path.join(outputDir, relative));
    }
    for (const relative of ['privacy', 'compliance']) {
      await cp(path.join(projectRoot, relative), path.join(outputDir, relative), { recursive: true });
    }
    for (const relative of ['favicon.ico', 'apple-touch-icon.png', 'Docs/runbridge-logo-128.png', 'Docs/runbridge-front.webp', 'Docs/runbridge-front.jpg', 'Docs/companion-result.jpg', 'Docs/badges/google-play.png', 'Docs/badges/app-store.svg']) {
      await mkdir(path.dirname(path.join(outputDir, relative)), { recursive: true });
      await copyFile(path.join(projectRoot, relative), path.join(outputDir, relative));
    }
  }

  await writeRoute(outputDir, '/', renderHomePage());
  await writeRoute(outputDir, '/compatibility/', renderCompatibilityHub(records));
  await writeRoute(outputDir, '/guides/', renderDocsIndex());

  for (const page of contentPages) {
    const raw = await readFile(path.join(projectRoot, page.source), 'utf8');
    const bodyHtml = marked.parse(interpolate(withoutFirstMarkdownHeading(raw)), { gfm: true });
    const crumbs = [
      { label: 'Home', href: '/' },
      ...(page.kind === 'article' ? [{ label: 'Garmin treadmill guides', href: '/garmin-treadmill-guides/' }] : []),
      ...(page.kind === 'documentation' ? [{ label: 'Guides', href: '/guides/' }] : []),
      { label: page.h1, href: page.route },
    ];
    const docLinks = page.kind === 'documentation'
      ? '<nav class="doc-next" aria-label="Documentation links"><a href="/guides/">All guides</a><a href="/compatibility/">Treadmill compatibility</a><a href="/runbridge-companion/">Companion app</a></nav>'
      : '';
    await writeRoute(outputDir, page.route, renderPage({
      ...page,
      title: page.title.includes('RunBridge') ? page.title : `${page.title} | RunBridge`,
      body: `<div class="prose">${bodyHtml}</div>${docLinks}`,
      breadcrumbs: renderBreadcrumbs(crumbs),
      mainClass: page.kind === 'documentation' ? 'page-shell doc-shell' : 'page-shell article-shell',
      ogType: page.kind === 'article' ? 'article' : 'website',
      schema: [pageSchema(page), makeBreadcrumbSchema(crumbs)],
    }));
  }

  const guideRoutes = Object.fromEntries(contentPages
    .filter((page) => page.kind === 'documentation')
    .map((page) => [path.posix.basename(page.source, '.md'), page.route]));
  await writeRoute(outputDir, '/docs.html', renderLegacyDocsPage(guideRoutes));
  for (const [name, route] of Object.entries(guideRoutes)) {
    await writeRoute(outputDir, `/Docs/${name}.html`, renderGuideRedirect(route));
  }

  const legacyRoutes = ['/updater.html', '/extractor.html', '/analyzer.html', '/terms.html', '/privacy/', '/compliance/', '/compliance/declaration/', '/compliance/regulatory/'];
  const sitemapRoutes = [...new Set([...publicRoutes, ...legacyRoutes])];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapRoutes.map(sitemapEntry).join('\n')}\n</urlset>\n`;
  await writeFile(path.join(outputDir, 'sitemap.xml'), sitemap, 'utf8');
  await writeFile(path.join(outputDir, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://runbridge.dev/sitemap.xml\n', 'utf8');

  return { routes: sitemapRoutes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildSite();
  console.log(`Built ${result.routes.length} public routes.`);
}
