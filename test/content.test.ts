// Everything the site says: interface texts, legal texts, emails, guides, and what search engines are told.
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { robotsTxt, sitemapXml } from '../scripts/prebuild.ts';
import { guidePage, homeLinks, searchGuide } from '../src/content/guides/index.ts';
import { FINDERS_PRESS, NOT_MUTUAL_PRESS, PRESS_HEADLINES } from '../src/content/guides/links.ts';
import { HOW_TO } from '../src/content/guides/how-to.ts';
import { PRESS } from '../src/content/press.ts';
import { MATCH } from '../src/content/guides/match.ts';
import { assertMatchDemo, runMatchDemo } from '../src/content/guides/match-demo.ts';
import { NEWSROOM } from '../src/content/guides/not-showing.ts';
import { LEGAL, OPERATOR, legalOperator } from '../src/content/legal.ts';
import { UPDATED } from '../src/content/updated.ts';
import { DEFAULT_LOCALE, GUIDE_SLUGS, LEGAL_SLUGS, LOCALES, LOCALE_NAMES, OG_LOCALES, SEARCH_GUIDE_SLUGS, allPagePaths, homePath, isGuideSlug, isLocale, isSearchGuideSlug, pagePath, publicOrigin } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { IMMUTABLE, ONE_WEEK, securityHeaders } from '../src/server/headers.ts';
import { mailText } from '../src/server/mail.ts';

const shape = (v: unknown): string => (Array.isArray(v) ? `list of ${v.length}` : v && typeof v === 'object' ? Object.keys(v).sort().join() : typeof v);

test('every language is complete: interface texts, legal texts, emails, and the server accepts it', () => {
  const en = MESSAGES.en as Record<string, unknown>;
  for (const locale of LOCALES) {
    const t = MESSAGES[locale] as Record<string, unknown>;
    assert.deepEqual(Object.keys(t).sort(), Object.keys(en).sort(), `${locale}: same texts as English`);
    for (const key of Object.keys(en)) {
      assert.equal(shape(t[key]), shape(en[key]), `${locale}.${key}`);
      // The hidden words of the artist fields are empty where the visible label already names the field (see en.ts).
      if (typeof t[key] === 'string' && !['linkFromWho', 'linkToWho'].includes(key)) assert.ok((t[key] as string).trim().length > 0, `${locale}.${key} is empty`);
    }
    assert.equal(MESSAGES[locale].signs.length, 12);
    assert.equal(MESSAGES[locale].listens.length, 4);
    assert.ok(MESSAGES[locale].metaTitle.length <= 60, `${locale}: title has ${MESSAGES[locale].metaTitle.length} characters`);
    // Google read the search for the name, "wrappedaudiotwin", as "wrapped audio twin" and showed others: the title names the site as one word.
    assert.ok(MESSAGES[locale].metaTitle.startsWith('WrappedAudioTwin'), `${locale}: the home title starts with the site's name`);
    const desc = MESSAGES[locale].metaDesc;
    assert.ok(desc.length >= 120 && desc.length <= 165, `${locale}: description has ${desc.length} characters`);
    for (const page of ['imprint', 'privacy'] as const) {
      const [title, body] = LEGAL[locale][page], html = body(legalOperator(locale));
      assert.ok(title && html.includes('<h2>') && !html.includes('undefined'), `${locale}.${page}`);
      assert.equal(html.match(/<h2>/g)?.length, LEGAL.en[page][1](legalOperator('en')).match(/<h2>/g)?.length, `${locale}.${page}: same sections as English`);
      if (page === 'privacy') assert.ok(html.length > 600, `${locale}.${page} has content`);
      assert.match(html, /mailto:hallo@wrappedaudiotwin\.com/, `${locale}.${page}: contact address`);
      if (page === 'imprint') assert.match(html, /href="\/credits\/"/, `${locale}: the legal notice links to the licences`);
      else assert.ok(html.includes('https://vercel.com/legal/dpa') && html.includes('https://supabase.com/legal/dpa'), `${locale}: names the processors' terms`);
      assert.doesNotMatch(html, /class="missing"/, `${locale}.${page}: the operator is filled in`);
      assert.doesNotMatch(html, /manawg|netlify/i, `${locale}.${page}: names only who is involved`);
      const blank = body(legalOperator(locale, { ...OPERATOR, name: '', email: '' }));
      assert.match(blank, /class="missing"/, `${locale}.${page}: missing operator details are shown, not hidden`);
    }
    for (const kind of ['confirm', 'match', 'yes', 'open'] as const) {
      const mail = mailText(locale, kind, 'https://twin.example', 'c0de', 'a@example.org');
      assert.ok(mail.subject.length > 20 && mail.text.includes(`https://twin.example${homePath(locale)}#/`) && !mail.text.includes('undefined'), `${locale}.${kind}: links open the site in the language of the mail`);
      // The designed version says the same: the body's link is its button, and only the confirmation request has no way to unsubscribe.
      const link = /https:\/\/twin\.example\S+/.exec(mail.text)?.[0] ?? '';
      assert.ok(mail.html.includes(`href="${link.replace(/&/g, '&amp;')}"`) && !/undefined|\{\{/.test(mail.html), `${locale}.${kind}: the button of the designed mail`);
      assert.equal(mail.html.includes('do=stop&amp;c=c0de'), kind !== 'confirm', `${locale}.${kind}: unsubscribe link in the designed mail`);
    }
    const card = { contact: '@ana', consent: { adult: true, store: true }, self: { country: 'DE', age: 29 }, claim: { country: 'ES' } };
    assert.equal(normalizeEntry({ ...card, lang: locale }).lang, locale, `${locale}: notifications arrive in the chosen language`);
    assert.equal(normalizeEntry({ ...card, lang: 'xx' }).lang, DEFAULT_LOCALE, 'an unknown language falls back to the default');
  }
  assert.notEqual(mailText('es', 'match', 'u', 'c', 'a').subject, mailText('de', 'match', 'u', 'c', 'a').subject);
  assert.equal(new Set(LOCALES.map((l) => MESSAGES[l].metaTitle)).size, LOCALES.length, 'every language has its own title');
});

test('the way back has one name, "link", in every language, and the email field\'s placeholder fits a 320 px phone', () => {
  // "Key" is the name of the technical part inside the link. People are told about one thing: their private link.
  const key = /\bkey\b|schlüssel|clave|chave|(?<![\p{L}])clé(?![\p{L}])|chiave|sleutel|klucz|anahtar/iu;
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    for (const name of ['keyText', 'keyMail', 'keyBad', 'copyKey', 'keyWarning', 'logoutWarn', 'inviteText', 'linkTitle', 'linkText'] as const) assert.doesNotMatch(t[name], key, `${locale}.${name} names the link, not a key`);
    // The long text stays as the field's label for screen readers; the placeholder is all that is seen. 235 px holds about 24 characters.
    assert.ok(t.emailShort.length <= 24, `${locale}: placeholder "${t.emailShort}"`);
    assert.notEqual(t.emailShort, t.email, `${locale}: the short placeholder is not the label`);
  }
});

test('addresses: English at the root, every other language under its prefix', () => {
  assert.equal(homePath('en'), '/');
  assert.equal(homePath('de'), '/de/');
  assert.equal(pagePath('fr', 'audio-twin-match'), '/fr/audio-twin-match/');
  assert.equal(pagePath('en', 'audio-twin'), '/audio-twin/');
  assert.equal(allPagePaths().length, 117, 'thirteen pages, each in nine languages');
  assert.equal(new Set(allPagePaths().map((p) => p.path)).size, 117);
  assert.equal(pagePath('en', 'imprint'), '/imprint/');
  assert.equal(pagePath('de', 'privacy'), '/de/privacy/');
  assert.equal(pagePath('fr', 'contact-audio-twin'), '/fr/contact-audio-twin/');
  assert.equal(pagePath('en', 'spotify-wrapped-2026'), '/spotify-wrapped-2026/');
  assert.ok(isSearchGuideSlug('contact-audio-twin') && !isSearchGuideSlug('audio-twin'));
  assert.deepEqual(Object.keys(LOCALE_NAMES).sort(), [...LOCALES].sort());
  assert.deepEqual(Object.keys(OG_LOCALES).sort(), [...LOCALES].sort());
  assert.ok(isLocale('pt') && !isLocale('ja') && !isLocale(undefined));
  assert.ok(isGuideSlug('audio-twin') && !isGuideSlug('api') && !isGuideSlug(''));
});

test('the public address comes only from PUBLIC_URL or a production build', () => {
  assert.equal(publicOrigin({}), '');
  assert.equal(publicOrigin({ PUBLIC_URL: 'https://a.example' }), 'https://a.example');
  assert.equal(publicOrigin({ PUBLIC_URL: 'https://a.example/' }), 'https://a.example');
  assert.equal(publicOrigin({ VERCEL_ENV: 'preview', VERCEL_PROJECT_PRODUCTION_URL: 'a.example' }), '', 'a preview never claims the public address');
  assert.equal(publicOrigin({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'a.example' }), 'https://a.example');
});

test('robots.txt and sitemap: every page, each with all its translations', () => {
  const origin = 'https://twin.example', sitemap = sitemapXml(origin);
  assert.equal(sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)?.length, 117, 'every page says when its text last changed');
  assert.match(robotsTxt(origin), /Disallow: \/api\/[\s\S]*Sitemap: https:\/\/twin\.example\/sitemap\.xml/);
  assert.doesNotMatch(robotsTxt(''), /Sitemap/);
  assert.equal(sitemap.match(/<loc>/g)?.length, 117);
  for (const { path } of allPagePaths()) assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`), path);
  for (const locale of LOCALES) assert.equal(sitemap.match(new RegExp(`hreflang="${locale}"`, 'g'))?.length, 117, `${locale}: listed with every address`);
  assert.equal(sitemap.match(/hreflang="x-default"/g)?.length, 117);
  assert.ok(sitemap.includes(`<xhtml:link rel="alternate" hreflang="x-default" href="${origin}/audio-twin/"/>`));
});

test('legal pages: the notice and the policy are pages of their own, with the same text as the view behind the "#"', () => {
  for (const locale of LOCALES) {
    for (const slug of LEGAL_SLUGS) {
      const page = guidePage(locale, slug), [title, body] = LEGAL[locale][slug], where = `${locale}/${slug}`;
      assert.ok(page.html.includes(body(legalOperator(locale))), `${where}: the same text`);
      assert.ok(page.html.startsWith(`<h1 class="title">${title}</h1>`), `${where}: one heading, the title`);
      assert.ok(page.title.startsWith(title) && !page.title.includes('<'), `${where}: title`);
      assert.ok(page.description.length >= 120 && page.description.length <= 185, `${where}: description has ${page.description.length} characters`);
      const other = slug === 'imprint' ? 'privacy' : 'imprint';
      assert.ok(page.html.includes(`href="${pagePath(locale, other)}"`) && page.html.includes(`href="${homePath(locale)}"`), `${where}: leads to the other text and home`);
      assert.equal(page.jsonLd['@type'], 'WebPage');
    }
  }
});

test('the TechCrunch mention links both articles on the explainer in every language and is translated on the home page', () => {
  for (const locale of LOCALES) {
    const html = guidePage(locale, 'what-is-audio-twin').html;
    assert.ok(html.includes(`href="${FINDERS_PRESS}"`), `${locale}: links the 2 December article`);
    assert.ok(html.includes(`href="${NOT_MUTUAL_PRESS}"`), `${locale}: links the 3 December article`);
    assert.ok(html.includes(PRESS_HEADLINES.finders) && html.includes(PRESS_HEADLINES.notMutual), `${locale}: links the published headlines`);
    assert.ok(PRESS[locale].lead.trim().length > 10, `${locale}: press line exists`);
    if (locale !== 'en') assert.notEqual(PRESS[locale].lead, PRESS.en.lead, `${locale}: translated lead`);
  }
});

test('guides: every language has its own readable page with links and structured data', () => {
  const titles = new Set<string>(), headlines = new Set<string>();
  for (const locale of LOCALES) {
    const home = homePath(locale);
    for (const slug of GUIDE_SLUGS) {
      const page = guidePage(locale, slug), where = `${locale}/${slug}`;
      assert.equal(page.html.match(/<h1[ >]/g)?.length, 1, `${where}: exactly one main heading`);
      assert.doesNotMatch(page.html, /\{\{|\{home\}|undefined|NaN/, `${where}: no open placeholder`);
      assert.doesNotMatch(page.html, /(src|href)="(?!\/|#|https:)/, `${where}: every path starts at the root`);
      assert.doesNotMatch(page.html, /#\/eintragen|<script|<style| style=/, `${where}: no old routes, nothing inline`);
      assert.ok(page.title.length <= 60, `${where}: title has ${page.title.length} characters`);
      assert.ok(page.description.length >= 120 && page.description.length <= 165, `${where}: description has ${page.description.length} characters`);
      assert.equal(page.jsonLd.inLanguage, locale, where);
      assert.equal(page.jsonLd.dateModified, UPDATED[slug].modified, `${where}: modified on the day its text last changed`);
      assert.ok(page.crumb.length > 5, `${where}: named in the breadcrumb trail`);
      assert.ok(!titles.has(page.title), `${where}: title is unique`);
      titles.add(page.title);
      // Every guide leads to the other guides; "How it works" (/audio-twin/) is in the footer right below, so the end list leaves it out.
      for (const other of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS]) if (other !== slug && other !== 'audio-twin') assert.ok(page.html.includes(`href="${pagePath(locale, other)}"`), `${where}: links to ${other}`);
    }
    const howTo = guidePage(locale, 'audio-twin'), sections = HOW_TO[locale].sections;
    assert.equal(sections.length, HOW_TO.en.sections.length, `${locale}: same sections as English`);
    assert.equal(howTo.html.match(/<h2>/g)?.length, sections.length, `${locale}: every question is a subheading`);
    assert.equal(howTo.html.match(new RegExp(`href="${home}#/add"`, 'g'))?.length, 2, `${locale}: two ways to add a card`);
    assert.equal(howTo.jsonLd['@type'], 'FAQPage');
    const questions = howTo.jsonLd.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
    assert.equal(questions.length, sections.length);
    for (const q of questions) assert.ok(q.name.length > 10 && q.acceptedAnswer.text.length > 60 && !/[<>]/.test(q.acceptedAnswer.text), `${locale}: ${q.name}`);

    const notShowing = guidePage(locale, 'audio-twin-not-showing');
    assert.ok(notShowing.html.includes(`href="${NEWSROOM}"`) && notShowing.html.includes('https://support.spotify.com/'), `${locale}: cites its sources`);
    assert.equal(notShowing.jsonLd['@type'], 'Article');
    for (const slug of ['spotify-wrapped-2026', 'audio-twin-card-checklist']) assert.ok(notShowing.html.includes(`href="${home}${slug}/"`), `${locale}: links to ${slug}`);
    assert.equal(notShowing.html.match(/<h2>/g)?.length, 5, `${locale}: five questions`);
    const headline = String(notShowing.jsonLd.headline);
    assert.ok(!headlines.has(headline), `${locale}: own headline`);
    headlines.add(headline);

    const match = guidePage(locale, 'audio-twin-match');
    assert.equal(match.className, 'match-demo');
    // The lede ends in a sentence that names Spotify's announcement, not in a bare link.
    assert.ok(match.html.includes(`<a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>`), `${locale}: the announcement is linked`);
    assert.match(MESSAGES[locale].newsroomSays, /Spotify Newsroom.*\.$/, `${locale}: a whole sentence around the link`);
    assert.ok(match.html.includes(`<a class="textlink" href="${pagePath(locale, 'audio-twin-card-checklist')}">${MATCH[locale].next}</a>`), `${locale}: "which clues to enter" opens the checklist`);
    assert.doesNotMatch(match.html, /<h2>[^<]*\.<\/h2>/, `${locale}: no heading ends with a period`);
    assert.equal(match.html.match(/<details class="case">/g)?.length, 4, `${locale}: four cases`);
    assert.ok(match.html.includes(`href="${home}#/add"`), `${locale}: the demo leads to adding a card`);
    assert.ok(match.html.includes(`href="${home}#/compare"`), `${locale}: and to the private comparison`);
    assert.equal(match.html.match(/<ol><li>.*?<\/ol>/g)?.length, 1, `${locale}: the comparison is explained in steps`);
    assert.doesNotMatch(match.html, /@example-|<form|<input/, `${locale}: the demo shows no contact and takes no input`);
    assert.ok(match.html.includes('href="https://github.com/Abuarchiv"'), `${locale}: names who built it`);
    assert.ok(homeLinks(locale).match.length > 5);
    assert.equal(homeLinks(locale).searchGuides.length, SEARCH_GUIDE_SLUGS.length);
    for (const slug of ['audio-twin', 'audio-twin-not-showing'] as const) {
      const links = SEARCH_GUIDE_SLUGS.every((search) => guidePage(locale, slug).html.includes(`href="${pagePath(locale, search)}"`));
      assert.ok(links, `${locale}/${slug}: links to the search guides in its own language`);
      assert.doesNotMatch(guidePage(locale, slug).html, /Spotify AB/, `${locale}/${slug}: no trademark boilerplate in the visible text`);
    }
  }
});

test('every guide ends calmly: one list of the other guides without dots, one start button, the invitation; no button just above the last one', () => {
  for (const locale of LOCALES) {
    const add = `href="${homePath(locale)}#/add"`;
    for (const slug of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS]) {
      const html = guidePage(locale, slug).html, at = `${locale}/${slug}`;
      assert.equal(html.match(/<nav class="more" aria-label="[^"]+"><ul>/g)?.length, 1, `${at}: one list of guides`);
      const nav = html.slice(html.indexOf('<nav class="more"'), html.indexOf('</nav>')), end = html.slice(html.indexOf('</nav>'));
      assert.equal(nav.match(/<li><a /g)?.length, nav.match(/<a /g)?.length, `${at}: each link is an item of its own`);
      assert.doesNotMatch(nav.replace(/<a [^>]*>[^<]*<\/a>/g, ''), /[^<>\s]+(?![^<]*>)/, `${at}: nothing between the links, no "·"`);
      assert.ok(!nav.includes(`href="${pagePath(locale, 'audio-twin')}"`), `${at}: "How it works" is left to the footer`);
      assert.equal(end.split(add).length - 1, slug === 'audio-twin-not-showing' ? 0 : 1, `${at}: one start button after the list`);
      assert.ok(end.indexOf('data-share-end') > end.indexOf(add), `${at}: then the invitation`);
      // A button halfway down stands at least two answers above the end, or not at all.
      const body = html.slice(0, html.indexOf('<nav class="more"'));
      for (const [i] of body.split(add).entries()) if (i > 0) assert.ok((body.split(add).slice(i).join(add).match(/<h2>/g)?.length ?? 0) >= 2, `${at}: a button halfway is not right above the last one`);
    }
    assert.equal(guidePage(locale, 'audio-twin-finders-compared').html.split(add).length - 1, 1, `${locale}: the comparison has one start button`);
  }
});

test('search guides: answers for search engines, written in each of the nine languages', () => {
  const titles = new Set<string>();
  for (const locale of LOCALES) {
    for (const slug of SEARCH_GUIDE_SLUGS) {
      const page = guidePage(locale, slug), guide = searchGuide(locale, slug), at = `${locale}/${slug}`;
      assert.equal(page.html.match(/<h1[ >]/g)?.length, 1, at);
      // Every heading is an answer of the guide: the poster section had nothing to tap on a page of text.
      assert.equal(page.html.match(/<h2>/g)?.length, guide.sections.length, at);
      assert.ok(!page.html.includes(MESSAGES[locale].draftPoster), at);
      assert.doesNotMatch(page.html, /\{\{|\{home\}|undefined|#\/eintragen|<script|<style| style=/, at);
      assert.doesNotMatch(page.html, /(src|href)="(?!\/|#|https:)/, `${at}: every path starts at the root`);
      assert.ok(page.html.includes(`href="${homePath(locale)}#/add"`), `${at}: leads to adding a card`);
      for (const other of SEARCH_GUIDE_SLUGS) if (other !== slug) assert.ok(page.html.includes(`href="${pagePath(locale, other)}"`), `${at}: leads to ${other}`);
      for (const other of GUIDE_SLUGS) if (other !== 'audio-twin') assert.ok(page.html.includes(`href="${pagePath(locale, other)}"`), `${at}: leads to ${other}`);
      // Search results cut off around 60 and 160 characters. Five translated texts run a little past that: the limits here keep them from growing further.
      assert.ok(page.title.length <= 70, `${at}: title has ${page.title.length} characters`);
      assert.ok(page.description.length >= 120 && page.description.length <= 185, `${at}: description has ${page.description.length} characters`);
      assert.equal(page.jsonLd['@type'], slug === 'audio-twin-faq' ? 'FAQPage' : 'Article');
      assert.equal(page.jsonLd.inLanguage, locale);
      titles.add(page.title);
      assert.ok(homeLinks(locale).searchGuides.some((link) => link.slug === slug && link.text === guide.link), `${at}: linked from the home page`);
    }
  }
  assert.equal(titles.size, LOCALES.length * SEARCH_GUIDE_SLUGS.length);
  assert.match(guidePage('en', 'contact-audio-twin').html, /Not inside Spotify Wrapped/);
  for (const locale of LOCALES) assert.ok(guidePage(locale, 'contact-audio-twin').html.includes(`href="${homePath(locale)}#/compare"`), `${locale}: the contact guide leads to the private comparison`);
  assert.match(guidePage('en', 'audio-twin-card-checklist').html, /Listening Age/);
  assert.match(guidePage('de', 'contact-audio-twin').html, /Kann ich meinen Spotify Audio Twin kontaktieren/);
  assert.match(guidePage('de', 'audio-twin-card-checklist').html, /ohne den Ort meines Twins suchen/);
  assert.match(guidePage('de', 'audio-twin-card-checklist').html, /meine eigene Wrapped-Zusammenfassung einlesen/);
  for (const locale of LOCALES) assert.equal(guidePage(locale, 'audio-twin-card-checklist').html.match(/<img class="clue-art"/g)?.length, 3, locale);
  assert.match(guidePage('de', 'spotify-wrapped-2026').html, /Spotify Rap 2026/);
  assert.match(guidePage('en', 'spotify-wrapped-2026').html, /Your Top Songs 2026/);
  for (const locale of ['en', 'de'] as const) assert.ok(guidePage(locale, 'audio-twin').html.includes(`href="${pagePath(locale, 'spotify-wrapped-2026')}"`), `${locale}: the main guide leads to the Wrapped guide`);

  // The checklist shows three of our own pictures, each marked as fictional, and tells search engines about them.
  const checklist = guidePage('en', 'audio-twin-card-checklist');
  const images = [...checklist.html.matchAll(/<img class="clue-art" src="([^"]+)" width="640" height="244" loading="lazy" decoding="async" alt="([^"]+)">/g)];
  assert.equal(images.length, 3);
  assert.match(checklist.html, /fictional examples, not Spotify screenshots/);
  assert.deepEqual(checklist.jsonLd.image, images.map(([, src]) => src));
  const sitemap = sitemapXml('https://twin.example');
  for (const [, src = '', alt = ''] of images) {
    assert.ok(alt.length > 25, alt);
    assert.match(readFileSync(new URL(`../public${src}`, import.meta.url), 'utf8'), /FICTIONAL EXAMPLE/);
  }
  for (const locale of LOCALES) {
    const slug = 'audio-twin-card-checklist';
    const page = guidePage(locale, slug);
    const pictures = [...page.html.matchAll(/<img class="clue-art" src="([^"]+)"/g)].map(([, src]) => src);
    const [entry] = sitemap.slice(sitemap.indexOf(`<loc>https://twin.example${pagePath(locale, slug)}</loc>`)).split('</url>');
    const listed = [...(entry ?? '').matchAll(/<image:loc>https:\/\/twin\.example([^<]+)<\/image:loc>/g)].map(([, src]) => src);
    assert.deepEqual(listed, pictures, `${locale}: sitemap names the images shown on the page`);
    assert.deepEqual(page.jsonLd.image, pictures, `${locale}: structured data names the same images`);
  }
  assert.equal(sitemap.match(/<image:image>/g)?.length, 27, 'three pictures, on the checklist in each of its nine languages');

  // Three kinds of link are easy to confuse: the guide keeps them apart.
  const contact = guidePage('en', 'contact-audio-twin').html;
  assert.match(contact, /A share link is not a way to open the other listener’s Spotify profile/);
  assert.match(contact, /public invitation:<\/strong> opens a new search/);
  assert.match(contact, /private search link:<\/strong> opens and manages your saved search/);
});

test('search wording: the pages use the words people type, in each language', () => {
  // From the autocomplete research: "audio twin not showing up", "how to find your audio twin", "audio twin meaning", "audio zwilling", "gemelo musical".
  assert.match(guidePage('en', 'audio-twin-not-showing').title, /Not Showing Up/);
  assert.match(guidePage('en', 'audio-twin').description, /find your Audio Twin/);
  for (const [locale, word] of [['de', 'Audio-Zwilling'], ['es', 'gemelo musical'], ['pt', 'gêmeo musical'], ['fr', 'jumeau musical'], ['it', 'gemello musicale'], ['nl', 'muzikale tweeling'], ['pl', 'muzyczny bliźniak'], ['tr', 'ses ikizi']] as const) {
    assert.ok(guidePage(locale, 'audio-twin').description.includes(word), `${locale}: the main guide says "${word}"`);
    assert.ok(guidePage(locale, 'what-is-audio-twin').description.includes(word) || guidePage(locale, 'what-is-audio-twin').html.includes(word), `${locale}: the explainer says "${word}"`);
  }
  for (const locale of ['es', 'pt', 'fr', 'it', 'nl', 'pl', 'tr'] as const) assert.match(MESSAGES[locale].metaDesc, /gemelo musical|gêmeo musical|jumeau musical|gemello musicale|muzikale tweeling|muzyczn\p{L}* bliźnia\p{L}*|ses ikizi/u, `${locale}: the home page says the local word`);
  // The explainer cites Spotify's announcement, names the age rule and says it is not Spotify's.
  for (const locale of LOCALES) {
    const page = guidePage(locale, 'what-is-audio-twin');
    assert.ok(page.html.includes(`href="${NEWSROOM}"`), `${locale}: cites Spotify's announcement`);
    assert.ok(page.html.includes('18'), `${locale}: names the age rule`);
    assert.match(page.title, /Audio Twin/, locale);
    assert.equal(page.jsonLd['@type'], 'Article');
  }
  assert.match(guidePage('en', 'what-is-audio-twin').html, /not affiliated with or endorsed by Spotify/);
  assert.ok(allPagePaths().some(({ path }) => path === '/what-is-audio-twin/') && allPagePaths().some(({ path }) => path === '/de/what-is-audio-twin/'));
});

test('the match demo runs the real matcher and contact rules, on invented cards only', () => {
  assert.deepEqual(runMatchDemo(), { matching: true, lookalike: false, ambiguous: false, oneYes: false, twoYeses: true });
  assert.doesNotThrow(() => assertMatchDemo());
  assert.throws(() => assertMatchDemo({ ...runMatchDemo(), lookalike: true }));
});

test('security headers: a strict policy in production, relaxed only for the dev server', () => {
  const header = (dev: boolean, key: string): string => securityHeaders(dev).find((h) => h.key === key)?.value ?? '';
  const csp = header(false, 'content-security-policy');
  for (const part of ["default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'"]) assert.ok(csp.includes(part), part);
  assert.doesNotMatch(csp, /'unsafe-inline'|'unsafe-eval'|https?:|\*/, 'no inline code, no foreign hosts');
  assert.match(header(true, 'content-security-policy'), /unsafe-eval/, 'the dev server needs eval for hot reloading');
  assert.equal(header(false, 'referrer-policy'), 'no-referrer', 'the key in the address never leaks to other sites');
  assert.equal(header(false, 'x-content-type-options'), 'nosniff');
  assert.match(header(false, 'permissions-policy'), /geolocation=\(self\)/);
  assert.match(IMMUTABLE.value, /immutable/);
});

test('The cover tiles keep their look: no second rule takes the class `.tile`', () => {
  // A people card once claimed the same class, and the three covers of a match stood in a column.
  assert.equal(readFileSync('src/styles/globals.css', 'utf8').match(/^\.tile \{/gm)?.length, 1);
});

test('large counts are grouped the way each language writes them', async () => {
  const { de } = await import('../src/i18n/de.ts');
  const { en } = await import('../src/i18n/en.ts');
  assert.match(de.state.newDay(1020), /^1\.020 /);
  assert.match(en.state.newDay(1020), /^1,020 /);
  assert.match(de.count(12345), /12\.345/);
  assert.match(en.state.cards(2500), /^2,500 /);
});

test('cache headers: the logo, the guide pictures and the icons are kept for a week, the worker is never kept', async () => {
  const { default: config } = await import('../next.config.ts');
  const rules = await config.headers?.() ?? [];
  const cacheOf = (path: string): string | undefined => rules.find((rule) => rule.source.endsWith(path))?.headers.find((h) => h.key === 'cache-control')?.value;
  for (const path of ['/brand/:path*', '/guide-art/:path*', '/og/:path*', '/og.jpg', '/icon-:size.png', '/apple-touch-icon.png', '/favicon.png']) assert.equal(cacheOf(path), ONE_WEEK.value, path);
  assert.equal(cacheOf('/sw.js'), 'no-cache');
});

test('retention is told as "without a visit" in every language: the privacy text, the expired-link text and the guide', () => {
  const visit: Record<string, RegExp> = { en: /without a visit/, de: /ohne Besuch/, es: /sin una visita/, pt: /sem uma visita/, fr: /sans visite/, it: /senza una visita/, nl: /zonder bezoek/, pl: /bez wizyty/, tr: /ziyaret olmadan/ };
  for (const locale of LOCALES) {
    const privacy = LEGAL[locale].privacy[1](legalOperator(locale));
    assert.match(privacy, visit[locale] ?? /^$/, `${locale}: privacy`);
    assert.doesNotMatch(privacy, /without a change|ohne Änderung|sin cambios|sem alteração|sans modification|senza modifiche|zonder wijziging|bez zmian|değişiklik olmadan/, `${locale}: privacy still says "without a change"`);
    assert.doesNotMatch(MESSAGES[locale].keyGone, /without a change|ohne Änderung|sin cambios|sem alterações|sans modification|senza modifiche|zonder wijziging|bez zmian|değişiklik olmadığı/, `${locale}: keyGone`);
  }
});

test('the legal texts say each thing once and plainly: short sentences, no jargon, alerts as a choice, every anonymous count named', () => {
  // A sentence ends at . ! or ? or at a heading; the Chat paragraph once ran 190 words in one sentence.
  const longest = (html: string): number => Math.max(...html.replace(/<h2>.*?<\/h2>/g, '\n').replace(/<[^>]+>/g, ' ').split(/(?<=[.!?])\s+|\n/).map((s) => s.split(/\s+/).filter(Boolean).length));
  // The counters the page sends (`api.count`): start, saved, match, chat, back1/back7/back30 and far, the distance picture.
  const counts: Record<string, RegExp> = {
    en: /start a search, save a card, see a match, open a chat, come back after a day, a week or a month, or make the distance picture/,
    de: /eine Suche starten, eine Karte speichern, einen Treffer sehen, einen Chat öffnen, nach einem Tag, einer Woche oder einem Monat zurückkommen oder das Entfernungsbild erstellen/,
    es: /inician una búsqueda, guardan una tarjeta, ven una coincidencia, abren un chat, vuelven al cabo de un día, una semana o un mes, o crean la imagen de la distancia/,
    pt: /iniciam uma busca, salvam um cartão, veem uma combinação, abrem um chat, voltam depois de um dia, uma semana ou um mês, ou criam a imagem da distância/,
    fr: /lancent une recherche, enregistrent une fiche, voient une correspondance, ouvrent un chat, reviennent au bout d’un jour, d’une semaine ou d’un mois, ou créent l’image de la distance/,
    it: /avviano una ricerca, salvano una scheda, vedono una corrispondenza, aprono una chat, tornano dopo un giorno, una settimana o un mese, o creano l’immagine della distanza/,
    nl: /een zoektocht starten, een kaart opslaan, een match zien, een chat openen, na een dag, een week of een maand terugkomen of het afstandsplaatje maken/,
    pl: /rozpoczyna wyszukiwanie, zapisuje kartę, widzi dopasowanie, otwiera czat, wraca po dniu, tygodniu lub miesiącu albo tworzy obrazek z odległością/,
    tr: /bir arama başlattığını, bir kart kaydettiğini, bir eşleşme gördüğünü, bir sohbet açtığını, bir gün, bir hafta ya da bir ay sonra geri geldiğini veya mesafe görselini yaptığını/,
  };
  for (const locale of LOCALES) {
    const imprint = LEGAL[locale].imprint[1](legalOperator(locale)), privacy = LEGAL[locale].privacy[1](legalOperator(locale));
    assert.doesNotMatch(imprint, /class="quiet"/, `${locale}: the legal notice says once that the site is run privately and free`);
    assert.ok(longest(privacy) <= 60, `${locale}: a privacy sentence has ${longest(privacy)} words`);
    assert.doesNotMatch(privacy, /read-only|schreibgeschützt|solo lectura|somente para leitura|lecture seule|sola lettura|alleen-lezen|tylko do odczytu|salt okunur|migra|taşıma/i, `${locale}: the old database is told without jargon`);
    assert.match(privacy, /Neon/, `${locale}: the old database is still named`);
    assert.doesNotMatch(privacy, /If alerts are offered|Falls E-Mail-Benachrichtigungen angeboten|Si están disponibles|Quando disponíveis|Quand elles sont proposées|Se le notifiche vengono offerte|Worden meldingen aangeboden|Jeśli powiadomienia są oferowane|Bildirimler sunuluyorsa/, `${locale}: mail is live, not "if offered"`);
    assert.match(privacy, counts[locale] ?? /^$/, `${locale}: every anonymous count is named`);
    assert.doesNotMatch(privacy, /hash|Prüfwert|empreinte|skrót|karma/i, `${locale}: a code that cannot be turned back is said in plain words`);
    // "Who sees what" and the yes in advance once filled a phone screen and a half each: no paragraph is a wall any more.
    const paragraphs = [...privacy.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map((m) => m[1]!.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length);
    assert.ok(Math.max(...paragraphs) <= 120, `${locale}: a privacy paragraph has ${Math.max(...paragraphs)} words`);
  }
  const en = LEGAL.en.privacy[1](legalOperator('en')), de = LEGAL.de.privacy[1](legalOperator('de'));
  assert.match(en, /open to being contacted/);
  assert.doesNotMatch(en, /open to be contacted/);
  assert.match(en, /<h2>Yes in advance<\/h2><p>You can also give your yes in advance\./, 'the yes in advance has its own section');
  assert.match(de, /<h2>Ja vorab<\/h2><p>Dein Ja kannst du auch vorab geben\./);
  assert.match(en, /Alerts are optional:/);
  assert.match(de, /E-Mail-Benachrichtigungen sind freiwillig:/);
});

test('every language has the self-check section:the same steps and the same links as in English, last in the safety guide', () => {
  // The section is the guide's last one and holds its steps in one list, so that a reader can follow it with the page open.
  const section = (locale: (typeof LOCALES)[number]): string => searchGuide(locale, 'is-audio-twin-finder-safe').sections.at(-1)?.[1] ?? '';
  const hrefs = (html: string): string[] => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
  const english = section('en');
  assert.equal(english.match(/<ol data-self-check>/g)?.length, 1, 'one list of steps');
  const steps = english.match(/<li>/g)?.length ?? 0;
  assert.equal(steps, 5, 'network view, phone, security policy, code, who runs it');
  for (const locale of LOCALES) {
    const html = section(locale), page = guidePage(locale, 'is-audio-twin-finder-safe').html, home = homePath(locale);
    assert.equal(html.match(/<ol data-self-check>/g)?.length, 1, `${locale}: one list of steps`);
    assert.equal(html.match(/<li>/g)?.length, steps, `${locale}: as many steps as in English`);
    assert.equal(html.match(/<li><strong>/g)?.length, steps, `${locale}: every step starts with what it checks`);
    // The same links in the same order; only the pages of this site take the language's prefix.
    assert.deepEqual(hrefs(html).map((href) => href.replace('{home}', '/')), hrefs(english).map((href) => href.replace('{home}', '/')), `${locale}: the same links as in English`);
    assert.ok(page.includes(`href="${pagePath(locale, 'imprint')}"`), `${locale}: leads to the legal notice in its own language`);
    assert.ok(page.includes(`href="${home}"`), `${locale}: leads to the start page, where a screenshot is read`);
    assert.doesNotMatch(html, / style=|<script/, `${locale}: nothing inline`);
  }
});

test('the render-blocking script carries the hash of its content in its name', async () => {
  // public/route.js holds the first paint back until it has run. Under a name that changes with its content it is kept for a
  // year and still reaches a returning visitor at once; the plain name stays, never kept, for pages cached before the change.
  const { createHash } = await import('node:crypto');
  const { ROUTE_SCRIPT } = await import('../src/server/route-script.ts');
  const { default: config } = await import('../next.config.ts');
  const hash = createHash('sha256').update(readFileSync('public/route.js')).digest('hex').slice(0, 8);
  assert.equal(ROUTE_SCRIPT, `/route.${hash}.js`, 'public/route.js changed: `node scripts/prebuild.ts` writes the new name');
  assert.match(readFileSync('src/pages/_document.tsx', 'utf8'), /<script src=\{ROUTE_SCRIPT\} \/>/);
  const rules = await config.headers?.() ?? [];
  const cacheOf = (path: string): string | undefined => rules.find((rule) => rule.source.endsWith(path))?.headers.find((h) => h.key === 'cache-control')?.value;
  assert.equal(cacheOf(ROUTE_SCRIPT), IMMUTABLE.value);
  assert.equal(cacheOf('/route.js'), 'no-cache');
});

test('the guide and home chunks hold no app view', { skip: existsSync(new URL('../.next/build-manifest.json', import.meta.url)) ? false : 'reads the last production build in .next: run `npm run build` first' }, () => {
  // It reads whatever build is in .next, from whichever branch made it: build this branch first, or it judges another one.
  // A guide or the home page shows its own content until the "#" names a view, so the views (here the people feed) and the
  // reading of screenshots (its star-sign words) come when one opens, not with the page. A page loads the chunks
  // build-manifest.json lists for it and those its prerendered HTML names: the language's shell is rendered on the server.
  const built = (file: string): string => readFileSync(new URL(`../.next/${file}`, import.meta.url), 'utf8');
  const manifest = JSON.parse(built('build-manifest.json')) as { pages: Record<string, string[] | undefined> };
  for (const [route, html] of [['/', 'en.html'], ['/[guide]', 'en/audio-twin.html']] as const) {
    const named = [...built(`server/pages/${html}`).matchAll(/src="\/_next\/([^"]+\.js)"/g)].map((m) => decodeURIComponent(m[1]!));
    const chunks = new Set([...manifest.pages['/_app'] ?? [], ...manifest.pages[route] ?? [], ...named].filter((file) => file.endsWith('.js')));
    assert.ok(named.some((file) => file.includes('/shell-en.')), `${route}: the HTML names the English shell`);
    for (const chunk of chunks) {
      const code = built(chunk);
      assert.ok(!code.includes('data-ppl-empty'), `${route}: ${chunk} carries the people feed`);
      assert.ok(!code.includes('aries widder'), `${route}: ${chunk} carries the reading of screenshots`);
    }
  }
});
