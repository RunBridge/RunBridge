# RunBridge funnel measurement plan

**Nothing is implemented.** The site has no analytics. The [privacy policy](../../privacy/index.html) promises no third-party analytics. Any provider needs owner approval and a privacy policy update before implementation. Review consent requirements before enabling collection.

## Proposed events

| Event | Trigger | Nonpersonal parameters |
|---|---|---|
| compatibility_cta_click | Click to compatibility check | page_path, placement |
| companion_store_click | Click App Store or Google Play | page_path, placement, platform |
| buy_assembled_click | Click the assembled Etsy link | page_path, placement, product=assembled |
| buy_diy_click | Click the DIY Etsy link | page_path, placement, product=diy |
| support_click | Click help/contact in compatibility flow | page_path, placement |
| legacy_examples_open | Optional opening of historical example list | page_path |

## Collection and interpretation rules

- Use only published route paths without queries or fragments, predefined placement names and fixed platform and product values. Report only aggregates.
- Collect no personal or sensitive data, treadmill searches, workout data, Bluetooth identifiers, diagnostics or emails. No fingerprinting, user identifiers or device telemetry.
- Keep links usable with JavaScript disabled or analytics blocked. Never delay navigation, change Etsy Share & Save URLs or add parameters. Verify keyboard and pointer activation, destinations, allowed fields and at most one event per action before enabling anything.
- Clicks indicate intent. Etsy alone confirms orders and revenue. A store click cannot establish an install or completed compatibility test.
- Compare weekly and monthly aggregates without joining visitors across sites or claiming that a click caused an order.

## Review checklist after release

- [ ] **2 weeks** — Record a Search Console web search baseline by landing page and mobile versus desktop. Keep any generative search report separate. Recheck compatibility, store, support and Etsy links with scripts blocked.
- [ ] **4 weeks** — Compare weekly search trends and verified Etsy Share & Save totals. If approved measurement is live, review compatibility, store and purchase clicks by page and placement. Check for duplicate events and unexpected fields.
- [ ] **8 weeks** — Compare equivalent monthly periods for landing pages and device groups. Review assembled and DIY outbound intent alongside verified Etsy Share & Save orders and revenue. Record data gaps and choose one improvement to test.

Until collection is approved and running, mark click data unavailable. Never treat missing observations as zero.
