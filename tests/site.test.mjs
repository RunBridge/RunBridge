import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

import { canonicalUrl, routeToFile, siteConfig } from '../site/config.mjs';
import { contentPages, publicRoutes } from '../site/pages.mjs';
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

test('generated and hand-written pages share both menus and the standard footer', async () => {
  const normalize = (html) => html.replace(/>\s+</g, '><');
  const header = normalize(renderHeader());
  assert.ok(header.includes('<span>RunBridge™<small>'));
  assert.deepEqual(siteConfig.navigation.map(({ label, href }) => [label, href]), [
    ['Compatibility', '/compatibility/'], ['Companion app', '/runbridge-companion/'],
    ['Learn', '/garmin-treadmill-guides/'], ['Support', '/guides/'], ['Get RunBridge', '/#get-runbridge'],
  ]);
  const links = siteConfig.navigation.map(({ href, label }) => `<a href="${href}">${label}</a>`).join('');
  assert.ok(header.includes(`<nav class="nav-links" aria-label="Primary navigation">${links}</nav>`));
  assert.ok(header.includes(`<details class="nav-menu"><summary>Menu</summary><nav aria-label="Mobile navigation">${links}</nav></details>`));
  const home = normalize(renderHomePage());
  assert.ok(home.includes(header));
  assert.ok(home.includes('<p>RunBridge™ translates compatible FTMS data'));
  assert.equal(home.match(/™/g).length, 2);
  const footer = home.match(/<footer class="site-footer">.*?<\/footer>/s)[0];
  assert.match(footer, /href="\/about\/">About<\/a>/);
  assert.match(footer, /href="\/guides\/">Support guides<\/a>/);
  assert.match(footer, /href="mailto:support@runbridge\.dev">Email support<\/a>/);
  const stylesheet = home.match(/href="\/style\.css\?v=[^"]+"/)[0];
  for (const file of ['privacy/index.html', 'terms.html', 'compliance/index.html', 'updater.html', 'extractor.html', 'analyzer.html']) {
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(normalize(html).includes(header), `Shared header missing from ${file}`);
    if (file === 'privacy/index.html' || file === 'terms.html') {
      assert.ok(normalize(html).includes(footer), file);
    }
    assert.ok(html.includes(stylesheet), `Stylesheet version differs in ${file}`);
  }
});

test('terms explain trademark use in the intellectual property section', async () => {
  const html = await readFile(new URL('../terms.html', import.meta.url), 'utf8');
  const section = html.match(/<h2>8\. Intellectual Property<\/h2>(.*?)<h2>/s)[1];
  assert.ok(section.includes('<p>RunBridge™ is a trademark of Brian Matthew Emily. You may use the name to refer accurately to our products, for example in a review or a compatibility discussion. You may not use it, or a confusingly similar name, in a way that suggests your product, service or website is ours or is endorsed by us.</p>'));
  assert.ok(html.includes('Last updated: 2026-12-31'));
});

test('public pages use root-relative links and keep trademark notices out of metadata', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-body-links-'));
  await buildSite({ outputDir });
  const notice = 'RunBridge is a trademark of Brian Matthew Emily. Garmin is a trademark of Garmin Ltd. or its subsidiaries. RunBridge is not affiliated with or endorsed by Garmin.';
  const withFooter = new Set([...publicRoutes.map(routeToFile),
    'terms.html', 'privacy/index.html', 'compliance/index.html', 'extractor.html', 'analyzer.html']);
  for (const file of await readdir(outputDir, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const html = await readFile(path.join(outputDir, file), 'utf8');
    const footer = html.match(/<footer\b[^>]*>.*?<\/footer>/is)?.[0];
    const expected = withFooter.has(file.split(path.sep).join('/'));
    assert.equal(Boolean(footer), expected, file);
    assert.equal(html.split(notice).length - 1, expected ? 1 : 0, file);
    if (footer) assert.ok(footer.includes('<p>' + notice + '</p>'), file);
    for (const [tag] of html.matchAll(/<title\b[^>]*>.*?<\/title>|<meta\b[^>]*>/gis)) {
      assert.doesNotMatch(tag, /[®™]/, file);
    }
    assert.doesNotMatch(JSON.stringify(jsonLdBlocks(html)), /[®™]/, file);
    const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    for (const [, url] of body.matchAll(/\b(?:href|src)\s*=\s*["']([^"']*)["']/gi)) {
      if (url.startsWith('#') || /^\/(?!\/)/.test(url)) continue;
      assert.match(url, /^(?:https?:\/\/|mailto:)/i, file);
      assert.notEqual(new URL(url).origin, siteConfig.origin, file + ' links to ' + url);
    }
  }
});

test('homepage hero has one clear heading and two actions with the configured assembled price', () => {
  const html = renderHomePage();
  const hero = html.match(/<section class="hero-landing">([\s\S]*?)<\/section>/)[1];
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.match(hero, /<h1>Connect your treadmill to your Garmin<\/h1>/);
  const alt = hero.match(/<img\b[^>]*alt="([^"]+)"/)[1];
  assert.match(alt, /RunBridge/);
  assert.doesNotMatch(alt, /\b(front|back)\b/i);
  assert.equal(hero.match(/<a\b/g).length, 2);
  assert.ok(hero.includes('class="btn btn-primary" href="/compatibility/">Check compatibility</a>'));
  assert.ok(hero.includes(`class="btn btn-secondary" href="${siteConfig.assembledEtsyUrl}">Buy assembled on Etsy, $${siteConfig.assembledPrice}</a>`));
});

test('homepage keeps the four attributed Etsy quotes and matches the visible FAQ', () => {
  const html = renderHomePage();
  const reviews = [...html.matchAll(/<figure class="customer-review"><blockquote>“([^<]+)”<\/blockquote><figcaption><strong>([^<]+)<\/strong><span>5-star Etsy review/g)];
  assert.deepEqual(reviews.map(([, quote, author]) => [author, quote]), [
    ['Evan', 'Extremely easy to use, very helpful, blows away its competitors'],
    ['Thilo', 'Works perfectly. Very easy installation.'],
    ['Solvej', escapeHtml("Everything worked (therefore didn't need customer service), thanks!")],
    ['Rhys', 'This is exactly what I needed and the seller could not have been more accommodating. I can finally run on my treadmill and have my garmin know exactly how far I went!'],
  ]);
  const faq = jsonLdBlocks(html).find((block) => block['@type'] === 'FAQPage');
  const visible = [...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)];
  assert.deepEqual(faq.mainEntity.map((item) => [escapeHtml(item.name), escapeHtml(item.acceptedAnswer.text)]),
    visible.map((match) => match.slice(1)));
});

test('homepage identifies one organization, one website and only the assembled product', () => {
  const schema = jsonLdBlocks(renderHomePage());
  const entities = (type) => schema.filter((block) => block['@type'] === type);
  assert.equal(JSON.stringify(schema).match(/"@type":"Organization"/g)?.length, 1);
  assert.deepEqual(entities('Organization'), [{
    '@context': 'https://schema.org', '@type': 'Organization', name: siteConfig.name, url: siteConfig.origin,
    logo: `${siteConfig.origin}/Docs/runbridge-logo-128.png`, email: siteConfig.contactEmail, sameAs: [siteConfig.etsyUrl],
  }]);
  assert.deepEqual(entities('WebSite'), [{
    '@context': 'https://schema.org', '@type': 'WebSite', name: siteConfig.name, url: siteConfig.origin,
  }]);
  assert.equal(entities('Product').length, 1);
  const [product] = entities('Product');
  assert.equal(product.name, 'Assembled RunBridge');
  assert.deepEqual(product.offers, [{
    '@type': 'Offer', name: product.name, price: siteConfig.assembledPrice, priceCurrency: 'USD',
    availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', url: siteConfig.assembledEtsyUrl,
  }]);
  assert.doesNotMatch(JSON.stringify(schema), /"gtin\d*"|"mpn"|shipping|returnPolicy|DIY/i);
  assert.ok(!JSON.stringify(schema).includes(siteConfig.diyEtsyUrl));
});

test('homepage purchase choices link to both configured Etsy listings', () => {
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
});

test('built HTML uses the RunBridge Etsy shop and contains no analytics scripts', async () => {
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
    assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|googletagmanager|google-analytics|gtag\(|plausible\.io|umami\.is|matomo|sendBeacon\(/i, file);
    if (!['docs.html', 'updater.html', 'extractor.html', 'analyzer.html', 'compliance/index.html'].includes(path.relative(outputDir, file).replaceAll(path.sep, '/'))) {
      assert.doesNotMatch(html, /<script\b(?! type="application\/ld\+json">)/i, file);
    }
    for (const block of jsonLdBlocks(html)) {
      assert.doesNotMatch(JSON.stringify(block), /"(?:review|aggregateRating|reviewRating|rating|@id)"/i, file);
    }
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

test('analyzer controls are named and the extractor console is a log', async () => {
  const analyzer = await readFile(new URL('../analyzer.html', import.meta.url), 'utf8');
  const extractor = await readFile(new URL('../extractor.html', import.meta.url), 'utf8');
  assert.match(analyzer, /<input id="file"[^>]*aria-label="Log file to analyze"/);
  assert.match(analyzer, /<textarea id="supportText"[^>]*aria-label="Support summary"/);
  assert.match(extractor, /<div [^>]*id="console"[^>]*role="log"/);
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
  const source = await readFile(new URL('../Docs/Compatibility.md', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\{\{/);
  for (const url of [siteConfig.googlePlayUrl, siteConfig.appStoreUrl]) assert.ok(source.includes(url));
  assert.match(source, /0x1826 alone does not prove compatibility/i);
  assert.match(source, /0x2ACD[^\n]*notifications/i);
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-badge-test-'));
  await buildSite({ outputDir });
  const html = await readFile(path.join(outputDir, routeToFile('/guides/check-compatibility/')), 'utf8');
  assert.match(html, /class="store-badges"/);
  assert.match(html, /class="store-badge-google"[^>]+height="58"/);
  assert.match(html, /class="store-badge-apple"[^>]+height="40"/);
  assert.match(html, /id="watches"[\s\S]*id="nrf-connect"[\s\S]*0x1826[\s\S]*0x2ACD[\s\S]*Enable notifications[\s\S]*safe walking speed/);
  assert.doesNotMatch(html, /hello@runbridge\.dev|compatibility list/i);
  const hub = await readFile(path.join(outputDir, routeToFile('/compatibility/')), 'utf8');
  for (const id of ['watches', 'nrf-connect']) {
    assert.ok(hub.includes('href="/guides/check-compatibility/#' + id + '"'));
    assert.ok(html.includes('<h2 id="' + id + '">'));
  }
});

test('accuracy guide explains Garmin calibration limits and links to support', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-accuracy-test-'));
  await buildSite({ outputDir });
  const html = await readFile(path.join(outputDir, routeToFile('/garmin-treadmill-accuracy/')), 'utf8');
  assert.match(html, /1\.5 miles \(2\.4 km\).*1 mile \(1\.5 km\)/);
  assert.match(html, /does not adjust lap data/i);
  assert.ok(html.includes('href="https://support.garmin.com/en-US/?faq=bpO2rljrqH2yUG1wSG73s9"'));
});

test('Companion shows the Android example and explains the test results', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-companion-test-'));
  await buildSite({ outputDir });
  const html = await readFile(path.join(outputDir, routeToFile('/runbridge-companion/')), 'utf8');
  const screenshot = await readFile(path.join(outputDir, 'Docs/companion-result.jpg'));
  assert.ok(screenshot.length > 0 && screenshot.length < 80000);
  assert.match(html, /<figure[^>]*>\s*<img src="\/Docs\/companion-result\.jpg" width="540" height="960" loading="lazy" alt="[^"]+"[^>]*>\s*<figcaption>[^<]*Android/);
  for (const result of ['Verified Compatible', 'Likely Compatible', 'Inconclusive', 'Not Compatible']) {
    assert.ok(html.includes('<h3>' + result + '</h3>'), result);
  }
  const verified = html.match(/<h3>Verified Compatible<\/h3>([\s\S]*?)<h3>Likely Compatible<\/h3>/)[1];
  const button = verified.match(/<div class="button-row">([\s\S]*?)<\/div>/);
  assert.ok(button);
  assert.ok(verified.slice(0, button.index).includes('href="/guides/check-compatibility/#watches"'));
  assert.ok(button[1].includes(`class="btn btn-primary" href="${siteConfig.assembledEtsyUrl}">Buy assembled on Etsy, $${siteConfig.assembledPrice}</a>`));
  assert.ok(verified.includes(siteConfig.diyEtsyUrl));
  assert.ok(verified.includes('href="/guides/quick-start/"'));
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
      assert.match(main, /<p>Many Bluetooth treadmills that share/);
      assert.equal(html.match(/<h1\b/g)?.length, 1);
      assert.match(main.slice(0, panel.index), /<figure class="connection-diagram">[\s\S]*Bluetooth FTMS[\s\S]*RunBridge[\s\S]*Garmin watch[\s\S]*<figcaption>[^<]*independently\.<\/figcaption>\s*<\/figure>/);
      assert.match(main.slice(panel.index), /<ol>\s*<li>[\s\S]*Indoor Run[\s\S]*solid green LED[\s\S]*<\/ol>/);
    }
    if (route === '/garmin-treadmill-foot-pod/') {
      const table = main.match(/<table class="sensor-comparison"[\s\S]*?<\/table>/)[0];
      assert.match(main.slice(0, main.indexOf(table)), /<p id="sensor-options"><strong>Four ways to track treadmill pace and distance<\/strong><\/p>/);
      assert.match(table, /<table\b[^>]*role="table" aria-labelledby="sensor-options"/);
      const headers = [...table.matchAll(/<th scope="col" role="columnheader">([^<]+)<\/th>/g)].map(([, text]) => text);
      assert.equal(headers.length, 5);
      const rows = [...table.matchAll(/<tr role="row">([\s\S]*?)<\/tr>/g)].slice(1);
      assert.equal(rows.length, 4);
      for (const [, row] of rows) {
        assert.match(row, /<th scope="row" role="rowheader">/);
        const labels = [...row.matchAll(/<td role="cell" data-label="([^"]+)">/g)].map(([, label]) => label);
        assert.deepEqual(labels, headers.slice(1));
      }
      assert.match(main, /href="https:\/\/npe\.fit\/products\/runn"/);
      assert.match(main, /Skip RunBridge[\s\S]*independent belt measurement[\s\S]*incline/);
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
    '/about/',
    '/garmin-treadmill-guides/',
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
  const pages = contentPages.filter((page) => page.kind === 'article');
  assert.equal(pages.length, 4);
  assert.equal(new Set(pages.map((page) => page.title)).size, pages.length);
  assert.ok(pages.some((page) => page.route === '/garmin-treadmill-accuracy/' && /pace|distance/i.test(page.description)));
  assert.ok(pages.some((page) => page.route === '/runna-garmin-treadmill/' && /independent/i.test(page.description)));
});

test('Jekyll excludes only sources and tools, preserving public files and Docs assets', async () => {
  const config = await readFile(new URL('../_config.yml', import.meta.url), 'utf8');
  const lines = config.split(/\r?\n/).filter((line) => line.trim() && !line.startsWith('#'));
  assert.equal(lines.shift(), 'exclude:');
  const exclusions = lines.map((line) => {
    assert.match(line, /^  - (?:[\w./-][\w.*\/-]*|"[\w.*\/-]+")$/);
    return line.slice(4).replaceAll('"', '');
  });
  assert.deepEqual(new Set(exclusions), new Set([
    'site/', 'scripts/', 'tests/', 'Docs/*.md', 'Docs/plans/', 'Docs/superpowers/',
    'README.md', 'package.json', 'package-lock.json', 'node_modules/', '*.code-workspace',
  ]));
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-jekyll-test-'));
  await buildSite({ outputDir });
  const built = await readdir(outputDir, { recursive: true });
  const patterns = exclusions.map((entry) => new RegExp('^' + entry.replaceAll('.', '\\.').replaceAll('*', '.*')));
  for (const file of [...built, 'CNAME', 'label/2in-label.html', 'google55a80a6d33539f54.html']) {
    assert.ok(!patterns.some((pattern) => pattern.test(file.replaceAll(path.sep, '/'))), file);
  }
});

test('Learn and About have inbound links and direct readers to the right resources', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-learn-test-'));
  await buildSite({ outputDir });
  const home = await readFile(path.join(outputDir, 'index.html'), 'utf8');
  const learn = home.match(/<h2>Learn before you choose<\/h2>[\s\S]*?<\/section>/)[0];
  assert.ok(learn.includes('href="/garmin-treadmill-guides/"'));
  assert.ok(learn.includes('href="/connect-treadmill-to-garmin/"'));
  assert.ok(home.includes('href="/about/"'));
  for (const [route, links] of [
    ['/garmin-treadmill-guides/', [
      '/garmin-treadmill-accuracy/', '/connect-treadmill-to-garmin/', '/compatibility/',
      '/garmin-treadmill-foot-pod/', '/runna-garmin-treadmill/', '/runbridge-companion/', '/guides/',
    ]],
    ['/about/', ['/privacy/', '/terms.html', '/compliance/', '/guides/', 'mailto:support@runbridge.dev']],
  ]) {
    const html = await readFile(path.join(outputDir, routeToFile(route)), 'utf8');
    const main = html.match(/<main\b[\s\S]*?<\/main>/)[0];
    for (const href of links) assert.ok(main.includes(`href="${href}"`), `${route} should link to ${href}`);
    if (route === '/about/') {
      assert.match(main, /assembled and function-checked in small batches in the USA\. They ship from Seymour, Indiana\./);
    }
  }
});

test('publication-only articles show the original date without claiming an update', () => {
  const page = contentPages.find((item) => item.kind === 'article');
  const html = renderPage({ ...page, modified: undefined, body: '' });
  assert.ok(html.includes('By RunBridge · Published <time datetime="2026-08-29">August 29, 2026</time>'));
});

test('sitemap routes retain unique metadata, self canonicals and recorded editorial dates', async () => {
  const { buildSite } = await import('../scripts/build-site.mjs');
  const outputDir = await mkdtemp(path.join(tmpdir(), 'runbridge-metadata-test-'));
  const { routes } = await buildSite({ outputDir });
  const titles = new Set();
  const descriptions = new Set();
  const sitemap = await readFile(path.join(outputDir, 'sitemap.xml'), 'utf8');
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]), routes.map(canonicalUrl));
  for (const legacy of ['/updater.html', '/extractor.html', '/analyzer.html', '/terms.html', '/privacy/',
    '/compliance/', '/compliance/declaration/', '/compliance/regulatory/']) {
    assert.ok(routes.includes(legacy), legacy);
  }
  const septemberUpdates = new Set(['/guides/quick-start/', '/guides/troubleshooting/']);
  const decemberUpdates = new Set([
    '/', '/compatibility/', '/about/', '/garmin-treadmill-guides/', '/runbridge-companion/',
    '/garmin-treadmill-accuracy/', '/connect-treadmill-to-garmin/', '/garmin-treadmill-foot-pod/',
    '/runna-garmin-treadmill/', '/guides/check-compatibility/',
  ]);
  for (const route of routes) {
    const html = await readFile(path.join(outputDir, routeToFile(route)), 'utf8');
    assert.equal(html.match(/<h1\b/g)?.length, 1, route);
    const date = septemberUpdates.has(route) ? '2026-09-30' : decemberUpdates.has(route) ? '2026-12-28' : undefined;
    const lastmod = date ? `<lastmod>${date}</lastmod>` : '';
    assert.ok(sitemap.includes(`<url><loc>${canonicalUrl(route)}</loc>${lastmod}</url>`), route);
    for (const [pattern, seen] of [
      [/<title>([^<]+)<\/title>/g, titles],
      [/<meta name="description" content="([^"]+)"/g, descriptions],
    ]) {
      const values = [...html.matchAll(pattern)].map((match) => match[1].trim());
      assert.equal(values.length, 1, route);
      assert.ok(values[0] && !seen.has(values[0]), `Missing or duplicate metadata on ${route}`);
      seen.add(values[0]);
    }
    const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
    assert.deepEqual(canonicals.map((match) => match[1]), [canonicalUrl(route)], route);
    assert.doesNotMatch(html, /noindex|href="\/privacy"/i, route);

    const page = contentPages.find((item) => item.route === route);
    if (!page) continue;
    const type = { article: 'Article', documentation: 'TechArticle', software: 'SoftwareApplication', collection: 'CollectionPage', about: 'AboutPage' }[page.kind];
    const entity = jsonLdBlocks(html).find((block) => block['@type'] === type);
    assert.equal(entity.url, canonicalUrl(route));
    assert.equal(entity.datePublished, page.published, route);
    assert.equal(entity.dateModified, page.modified, route);
    if (page.kind === 'documentation') assert.equal(entity.dateModified, date, route);
    if (page.kind === 'article') {
      assert.equal(entity.datePublished, '2026-08-29');
      assert.equal(entity.dateModified, '2026-12-28');
      assert.ok(html.includes(`By RunBridge · Updated <time datetime="${entity.dateModified}">December 28, 2026</time>`), route);
      const crumbs = jsonLdBlocks(html).find((block) => block['@type'] === 'BreadcrumbList').itemListElement;
      assert.deepEqual(crumbs.map((crumb) => crumb.item), ['/', '/garmin-treadmill-guides/', route].map(canonicalUrl));
      assert.ok(html.includes(`<li><a href="/">Home</a></li><li><a href="/garmin-treadmill-guides/">Garmin treadmill guides</a></li><li aria-current="page">${escapeHtml(page.h1)}</li>`));
    }
    if (type !== 'SoftwareApplication') {
      assert.equal(entity.mainEntityOfPage, entity.url);
      assert.equal(entity.image, new URL(page.socialImage ?? siteConfig.socialImage, siteConfig.origin).href);
    }
  }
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
  const script = legacyDocs.match(/<script>(.*?)<\/script>/)[1];
  const guides = contentPages.filter((page) => page.kind === 'documentation');
  for (const name of ['Compatibility', 'QuickStart', 'Troubleshooting', 'LED-States', 'Support-and-Policies']) {
    const { route } = guides.find((page) => page.source === `Docs/${name}.md`);
    const file = `Docs/${name}.html`;
    const redirect = await readFile(path.join(outputDir, file), 'utf8');
    assert.ok(redirect.includes(`<meta http-equiv="refresh" content="0; url=${canonicalUrl(route)}">`), file);
    assert.ok(redirect.includes(`<link rel="canonical" href="${canonicalUrl(route)}">`), file);
    assert.ok(redirect.includes(`<a href="${route}">`), file);
    assert.doesNotMatch(redirect, /noindex/i, file);
    assert.ok(!sitemap.includes(file), file);
    const targets = [];
    vm.runInNewContext(script, { URLSearchParams, location: { search: `?page=${name}`, replace: (url) => targets.push(url) } });
    assert.deepEqual(targets, [route], name);
  }

  const privacy = await readFile(path.join(outputDir, 'privacy', 'index.html'), 'utf8');
  assert.match(privacy, /<link rel="canonical" href="https:\/\/runbridge\.dev\/privacy\/"/);
  assert.match(privacy, /<main id="main-content">/);
  assert.match(privacy, /<nav class="nav-links" aria-label="Primary navigation">/);

  const validationErrors = await validateSite({ outputDir, rootDir: outputDir, routes: result.routes.filter((route) => !route.endsWith('.html')) });
  assert.deepEqual(validationErrors, []);
});
