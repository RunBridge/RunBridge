import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

import { canonicalUrl, routeToFile, siteConfig } from '../site/config.mjs';
import { publicRoutes } from '../site/pages.mjs';
import { escapeHtml, renderCompatibilityHub, renderHeader, renderHomePage, renderPage } from '../site/templates.mjs';
import { validateCompatibilityRecords, validateSite } from '../scripts/validate-site.mjs';

function jsonLdBlocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]));
}

test('route helpers create canonical URLs and generated file paths', () => {
  assert.equal(canonicalUrl('/compatibility/'), 'https://runbridge.dev/compatibility/');
  assert.equal(routeToFile('/'), 'index.html');
  assert.equal(routeToFile('/guides/quick-start/'), 'guides/quick-start/index.html');
  assert.equal(routeToFile('/updater.html'), 'updater.html');
  assert.equal(canonicalUrl('/updater.html'), 'https://runbridge.dev/updater.html');
});

test('shared page shell is crawlable, semantic, and tracker free', () => {
  const html = renderPage({
    route: '/example/',
    title: 'Example page | RunBridge',
    description: 'A sufficiently useful example description for the RunBridge page shell.',
    h1: 'Example page',
    body: '<p>Visible example content.</p>',
    schema: [{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Example page' }],
  });

  assert.match(html, /<link rel="canonical" href="https:\/\/runbridge\.dev\/example\/">/);
  assert.match(html, /<main id="main-content">/);
  assert.match(html, /<h1>Example page<\/h1>/);
  assert.doesNotMatch(html, /googletagmanager|jsdelivr|marked\.min\.js/i);
  assert.equal(jsonLdBlocks(html)[0]['@type'], 'WebPage');
});

test('validator reports broken internal links', async () => {
  const rootDir = await mkdtemp(path.join(tmpdir(), 'runbridge-site-test-'));
  await mkdir(path.join(rootDir, 'example'), { recursive: true });
  await writeFile(path.join(rootDir, 'example', 'index.html'), `<!doctype html>
    <html lang="en"><head><title>Example | RunBridge</title>
    <meta name="description" content="A complete example description for validation.">
    <link rel="canonical" href="https://runbridge.dev/example/"></head>
    <body><main><h1>Example</h1><a href="/missing/">Missing</a></main></body></html>`);

  const errors = await validateSite({ rootDir, routes: ['/example/'], checkSitemap: false });
  assert.ok(errors.some((error) => error.includes('Broken internal link') && error.includes('/missing/')));
});

test('validator resolves document-relative links from the current route', async () => {
  const rootDir = await mkdtemp(path.join(tmpdir(), 'runbridge-relative-link-test-'));
  await mkdir(path.join(rootDir, 'guides', 'support-and-policies'), { recursive: true });
  await writeFile(path.join(rootDir, 'guides', 'support-and-policies', 'index.html'), `<!doctype html>
    <html lang="en"><head><title>Policies | RunBridge</title>
    <meta name="description" content="A complete example description for validation.">
    <link rel="canonical" href="https://runbridge.dev/guides/support-and-policies/"></head>
    <body><main><h1>Policies</h1><a href="terms.html">Terms</a></main></body></html>`);

  const errors = await validateSite({ rootDir, routes: ['/guides/support-and-policies/'], checkSitemap: false });
  assert.ok(errors.some((error) => error.includes('Broken internal link') && error.includes('terms.html')));
});

test('compatibility validation enforces unique slugs and known statuses', () => {
  const invalid = [
    { slug: 'dup', manufacturer: 'Acme', model: 'One', status: 'compatible' },
    { slug: 'dup', manufacturer: 'Acme', model: 'Two', status: 'reported' },
    { slug: 'bad status', manufacturer: 'Beta', model: 'X', status: 'compatible' },
    { slug: 'invented-state', manufacturer: 'Gamma', model: 'Y', status: 'maybe' },
    { slug: 'no-brand', manufacturer: '', model: '', status: 'reported' },
  ];
  const errors = validateCompatibilityRecords(invalid);
  assert.ok(errors.some((error) => error.includes('Duplicate compatibility slug')));
  assert.ok(errors.some((error) => error.includes('Invalid compatibility slug')));
  assert.ok(errors.some((error) => error.includes('Invalid compatibility status')));
  assert.ok(errors.some((error) => error.includes('Missing manufacturer or model')));
});

test('compatibility hub distinguishes RunBridge-tested from customer-confirmed treadmills', () => {
  const hub = renderCompatibilityHub([
    { slug: 'acme-tested', manufacturer: 'Acme', model: 'Tested', status: 'compatible' },
    { slug: 'beta-confirmed', manufacturer: 'Beta', model: 'Confirmed', status: 'reported' },
    { slug: 'gamma-no', manufacturer: 'Gamma', model: 'Nope', status: 'incompatible' },
  ]);

  assert.match(hub, /data-status="compatible">RunBridge tested</);
  assert.match(hub, /data-status="reported">Customer confirmed</);
  assert.match(hub, /data-status="incompatible">Not compatible</);
  // A customer-confirmed treadmill is never badged as RunBridge tested.
  assert.doesNotMatch(hub, /data-status="reported">RunBridge tested</);
  // The evidence-source distinction is visible on the page.
  assert.match(hub, /has not independently tested it/i);
  // Incompatible treadmills sit in their own group, not under a manufacturer.
  assert.match(hub, /<h2>Not compatible<\/h2>/);
});

test('compatibility starts with Companion and keeps every report in a closed disclosure', async () => {
  const records = JSON.parse(await readFile(new URL('../site/compatibility.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateCompatibilityRecords(records), []);
  const hub = renderCompatibilityHub(records);
  assert.ok(records.length > 0);
  assert.match(hub, /<h1>Will RunBridge work with my treadmill\?<\/h1>/);
  assert.doesNotMatch(hub, /<script\b(?! type="application\/ld\+json">)|<input\b|data-search|compat-filter|unlisted|not listed/i);
  const main = hub.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  const disclosure = main.match(/<details class="compat-examples">([\s\S]*?)<\/details>/);
  assert.ok(disclosure);
  const guidance = main.slice(0, disclosure.index);
  for (const href of [siteConfig.appStoreUrl, siteConfig.googlePlayUrl, '/guides/check-compatibility/', siteConfig.assembledEtsyUrl, siteConfig.diyEtsyUrl]) {
    assert.ok(guidance.includes(`href="${href}"`), `Missing before examples: ${href}`);
  }
  assert.match(guidance, /Verified Compatible[\s\S]*Likely Compatible or Inconclusive[\s\S]*Not Compatible[\s\S]*Do not buy yet/);
  assert.match(disclosure[1], /<summary>Previously confirmed treadmill examples<\/summary>\s*<p>These are historical reports, not a complete list or a compatibility guarantee\./);
  const rows = [...disclosure[1].matchAll(/<li class="compat-row" id="([^"]+)">([\s\S]*?)<\/li>/g)];
  assert.equal(rows.length, records.length);
  const bySlug = new Map(rows.map(([, slug, row]) => [slug, row]));

  for (const record of records) {
    const name = `${record.manufacturer} ${record.model}${record.variant ? ` ${record.variant}` : ''}`;
    const row = bySlug.get(record.slug);
    assert.ok(row?.includes(`>${escapeHtml(name)}</span>`), `examples should list ${name}`);
    assert.ok(row.includes(`data-status="${record.status}"`), name);
    if (record.note) assert.ok(row.includes(`>${escapeHtml(record.note)}</p>`), name);
  }
  // No per-model detail routes are generated any more.
  assert.doesNotMatch(hub, /href="\/compatibility\/[a-z0-9-]+\/"/);
  assert.ok(!records.some((record) => record.manufacturer === 'Kayoba'));
  assert.doesNotMatch(hub, /Kayoba/i);
});

test('generated and hand-written site headers share both navigation menus', async () => {
  const normalize = (html) => html.replace(/>\s+</g, '><');
  const header = normalize(renderHeader());
  const links = siteConfig.navigation.map(({ href, label }) => `<a href="${href}">${label}</a>`).join('');
  assert.ok(header.includes(`<nav class="nav-links" aria-label="Primary navigation">${links}</nav>`));
  assert.ok(header.includes(`<details class="nav-menu"><summary>Menu</summary><nav aria-label="Mobile navigation">${links}</nav></details>`));
  const home = normalize(renderHomePage());
  assert.ok(home.includes(header));
  const stylesheet = home.match(/href="\/style\.css\?v=[^"]+"/)[0];
  for (const file of ['privacy/index.html', 'terms.html', 'compliance/index.html', 'updater.html', 'extractor.html', 'analyzer.html']) {
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(normalize(html).includes(header), `Shared header missing from ${file}`);
    assert.ok(html.includes(stylesheet), `Stylesheet version differs in ${file}`);
  }
});

test('homepage hero has one clear heading and two actions with the configured assembled price', () => {
  const html = renderHomePage();
  const hero = html.match(/<section class="hero-landing">([\s\S]*?)<\/section>/)[1];
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.match(hero, /<h1>Connect your treadmill to your Garmin<\/h1>/);
  assert.equal(hero.match(/<a\b/g).length, 2);
  assert.ok(hero.includes('class="btn btn-primary" href="/compatibility/">Check compatibility</a>'));
  assert.ok(hero.includes(`class="btn btn-secondary" href="${siteConfig.assembledEtsyUrl}">Buy assembled on Etsy, $${siteConfig.assembledPrice}</a>`));
});

test('homepage renders four visible Etsy reviews mirrored by Product schema', () => {
  const html = renderHomePage();
  assert.equal((html.match(/class="customer-review"/g) ?? []).length, 4);
  for (const reviewer of ['Rhys', 'Evan', 'Thilo', 'Solvej']) assert.ok(html.includes(`<strong>${reviewer}</strong>`));
  const product = jsonLdBlocks(html).find((block) => block['@type'] === 'Product');
  assert.ok(Array.isArray(product.review));
  assert.equal(product.review.length, 4);
  assert.deepEqual(product.review.map((review) => review.author.name), ['Evan', 'Thilo', 'Solvej', 'Rhys']);
  // Multiple reviews must be summarised by an aggregateRating for Google rich results.
  assert.equal(product.aggregateRating['@type'], 'AggregateRating');
  assert.equal(product.aggregateRating.reviewCount, product.review.length);
  assert.equal(product.aggregateRating.ratingValue, 5);
  // Every offer needs an availability so merchant listing / product snippets validate.
  for (const offer of product.offers) assert.match(offer.availability, /schema\.org\/InStock/);
});

test('homepage purchase choices link to the configured Etsy listings and match the schema offers', () => {
  const html = renderHomePage();
  const { assembledEtsyUrl, diyEtsyUrl, etsyUrl } = siteConfig;

  assert.notEqual(assembledEtsyUrl, diyEtsyUrl, 'assembled and DIY listings must be distinct');
  const choices = html.match(/<section id="get-runbridge">([\s\S]*?)<\/section>/)[1];
  const [assembled, diy] = choices.match(/<article>[\s\S]*?<\/article>/g);
  assert.ok(assembled.includes('<h3>Assembled RunBridge</h3>'));
  assert.ok(assembled.includes(`href="${assembledEtsyUrl}">Buy assembled on Etsy</a>`));
  assert.ok(diy.includes('<h3>DIY digital download</h3>'));
  assert.ok(diy.includes('No hardware ships.'));
  assert.ok(diy.includes(`href="${diyEtsyUrl}">Buy the DIY download on Etsy</a>`));
  assert.ok(html.includes(`href="${etsyUrl}#reviews"`), 'reviews link uses etsyUrl');

  const product = jsonLdBlocks(html).find((block) => block['@type'] === 'Product');
  const offerUrlByName = Object.fromEntries(product.offers.map((offer) => [offer.name, offer.url]));
  assert.equal(offerUrlByName['Assembled RunBridge'], assembledEtsyUrl);
  assert.equal(offerUrlByName['RunBridge DIY digital download'], diyEtsyUrl);
});

test('generated pages use the RunBridge Etsy shop and avoid obsolete DIY wording', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-etsy-test-'));
  await buildSite({ outputDir });

  async function htmlFiles(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files.push(...await htmlFiles(full));
      else if (entry.name.endsWith('.html')) files.push(full);
    }
    return files;
  }

  const prefix = 'https://runbridge.etsy.com';
  const urls = [];
  for (const file of await htmlFiles(outputDir)) {
    const html = await readFile(file, 'utf8');
    assert.doesNotMatch(html, /\bDIY\s+kit\b/i, file);
    urls.push(...html.match(/https?:\/\/[^\s"'<>]*etsy\.com[^\s"'<>]*/gi) ?? []);
  }
  assert.ok(urls.length > 0, 'expected at least one Etsy URL in generated HTML');
  for (const url of urls) {
    assert.ok(url.startsWith(prefix), `Etsy URL must start with ${prefix}: ${url}`);
  }
});

test('shared social metadata accurately describes the portrait product image', () => {
  const html = renderHomePage();
  assert.match(html, /<meta property="og:image:width" content="800">/);
  assert.match(html, /<meta property="og:image:height" content="1200">/);
  assert.match(html, /<meta name="twitter:card" content="summary">/);
});

test('default link color meets WCAG AA contrast on the darkest card background', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const linkHex = css.match(/--link:\s*(#[0-9a-f]{6})/i)?.[1];
  assert.ok(linkHex, 'Expected a dedicated link color token');

  const luminance = (hex) => {
    const values = hex.match(/[0-9a-f]{2}/gi).map((value) => Number.parseInt(value, 16) / 255);
    const linear = values.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const foreground = luminance(linkHex);
  const background = luminance('#0b1120');
  const contrast = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  assert.ok(contrast >= 4.5, `Expected at least 4.5:1 contrast; received ${contrast.toFixed(2)}:1`);
});

test('log extractor renders device and error text without interpreting HTML', async () => {
  const html = await readFile(new URL('../extractor.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'Expected inline extractor script');

  const elements = new Map();
  const element = () => ({
    textContent: '',
    innerHTML: '',
    value: '',
    disabled: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    click() {},
  });
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
  };
  const context = vm.createContext({ document, navigator: { serial: {} }, console, setTimeout, clearTimeout, Date, Blob, URL, TextEncoder, TextDecoder });
  vm.runInContext(`${script}\nsetStatus('warn', 'RunBridge detected', '<img src=x onerror=alert(1)>');`, context);

  assert.equal(elements.get('statusBody').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(elements.get('statusBody').innerHTML, '');
});

test('generated compatibility guide includes store badges, watch checks and live FTMS steps', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-badge-test-'));
  await buildSite({ outputDir });
  const html = await readFile(path.join(outputDir, routeToFile('/guides/check-compatibility/')), 'utf8');
  assert.match(html, /class="store-badges"/);
  assert.match(html, /class="store-badge-google"[^>]+height="58"/);
  assert.match(html, /class="store-badge-apple"[^>]+height="40"/);
  assert.match(html, /id="watches"[\s\S]*id="nrf-connect"[\s\S]*0x1826[\s\S]*0x2ACD[\s\S]*Enable notifications[\s\S]*safe walking speed/);
  assert.doesNotMatch(html, /hello@runbridge\.dev|compatibility list/i);
});

test('discovery pages have one intact purchase panel in main and guides have none', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-cta-test-'));
  await buildSite({ outputDir });
  for (const route of [
    '/connect-treadmill-to-garmin/', '/garmin-treadmill-accuracy/', '/garmin-treadmill-foot-pod/',
    '/runna-garmin-treadmill/', '/runbridge-companion/',
  ]) {
    const html = await readFile(path.join(outputDir, routeToFile(route)), 'utf8');
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    assert.doesNotMatch(main, /\{\{PURCHASE_CTA\}\}|compatibility list|<p><aside class="cta-panel"/i, route);
    assert.equal(main.match(/class="cta-panel"/g)?.length, 1, route);
    const panel = main.match(/<aside class="cta-panel">([\s\S]*?)<\/aside>/);
    assert.ok(panel, route);
    assert.match(panel[1], /<h2>Want your Garmin to use treadmill-reported pace and distance\?<\/h2>/);
    assert.ok(panel[1].includes('href="/compatibility/">Check compatibility</a>'), route);
    assert.ok(panel[1].includes(`href="${siteConfig.assembledEtsyUrl}">Get RunBridge on Etsy, $${siteConfig.assembledPrice}</a>`), route);
    if (route === '/connect-treadmill-to-garmin/') {
      assert.ok(main.slice(0, panel.index).includes('Communication stays local over Bluetooth'));
      assert.ok(main.slice(panel.index).includes('Before you try to connect'));
    }
    if (route === '/runbridge-companion/') {
      assert.ok(main.slice(0, panel.index).includes('Not Compatible'));
      assert.equal(main.split(siteConfig.diyEtsyUrl).length - 1, 1);
      assert.ok(!main.includes(`href="${siteConfig.etsyUrl}"`));
    }
  }
  for (const route of publicRoutes.filter((route) => route.startsWith('/guides/'))) {
    const html = await readFile(path.join(outputDir, routeToFile(route)), 'utf8');
    assert.doesNotMatch(html, /cta-panel|\{\{PURCHASE_CTA\}\}/, route);
  }
});

test('public route manifest covers the acquisition funnel and crawlable documentation', () => {
  const requiredRoutes = [
    '/',
    '/compatibility/',
    '/runbridge-companion/',
    '/garmin-treadmill-accuracy/',
    '/connect-treadmill-to-garmin/',
    '/runna-garmin-treadmill/',
    '/garmin-treadmill-foot-pod/',
    '/guides/',
    '/guides/quick-start/',
    '/guides/troubleshooting/',
    '/guides/check-compatibility/',
    '/guides/led-states/',
    '/guides/support-and-policies/',
  ];
  for (const route of requiredRoutes) assert.ok(publicRoutes.includes(route), `Missing ${route}`);
});

test('article metadata targets distinct search intent without thin titles', async () => {
  const { contentPages } = await import('../site/pages.mjs');
  const pages = contentPages.filter((page) => page.kind === 'article');
  assert.equal(pages.length, 4);
  assert.equal(new Set(pages.map((page) => page.title)).size, pages.length);
  assert.ok(pages.some((page) => page.route === '/garmin-treadmill-accuracy/' && /pace|distance/i.test(page.description)));
  assert.ok(pages.some((page) => page.route === '/runna-garmin-treadmill/' && /independent/i.test(page.description)));
});

test('static build emits crawlable funnel and documentation pages', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-build-test-'));
  const result = await buildSite({ outputDir });

  for (const route of [
    '/', '/compatibility/', '/runbridge-companion/',
    '/garmin-treadmill-accuracy/', '/guides/', '/guides/quick-start/',
  ]) {
    const html = await readFile(path.join(outputDir, routeToFile(route)), 'utf8');
    assert.match(html, /<main id="main-content">/);
    assert.doesNotMatch(html, /marked\.min\.js|googletagmanager/i);
  }

  const sitemap = await readFile(path.join(outputDir, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/runbridge\.dev\/compatibility\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/runbridge\.dev\/garmin-treadmill-accuracy\/<\/loc>/);
  assert.doesNotMatch(sitemap, /compatibility\/[a-z0-9-]+\//);

  const legacyDocs = await readFile(path.join(outputDir, 'docs.html'), 'utf8');
  assert.match(legacyDocs, /\/guides\/quick-start\//);
  assert.match(legacyDocs, /<meta name="robots" content="noindex,follow">/);
  assert.match(legacyDocs, /location\.replace/);
  assert.doesNotMatch(legacyDocs, /<ul>|Quick start<\/a>|Primary navigation/);
  assert.doesNotMatch(legacyDocs, /fetch\(|marked\.min\.js|jsdelivr/i);

  const privacy = await readFile(path.join(outputDir, 'privacy', 'index.html'), 'utf8');
  assert.match(privacy, /<link rel="canonical" href="https:\/\/runbridge\.dev\/privacy\/"/);
  assert.match(privacy, /<main id="main-content">/);
  assert.match(privacy, /<nav class="nav-links" aria-label="Primary navigation">/);

  const validationErrors = await validateSite({ outputDir, rootDir: outputDir, routes: result.routes.filter((route) => !route.endsWith('.html')) });
  assert.deepEqual(validationErrors, []);
});
