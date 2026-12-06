// The first screen's drawing, the proof that matching is real, the wish list and the invitation (home page and guides).
import assert from 'node:assert/strict';
import test from 'node:test';
import { invitationLinks } from '../src/client/share-kit.ts';
import { PUBLIC_INVITE_URL } from '../src/client/invite.ts';
import { guidePage } from '../src/content/guides/index.ts';
import { GUIDE_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS } from '../src/domain/locales.ts';
import { MIN_CROWD, WANTED_DAYS } from '../src/domain/stand.ts';
import { STRANGER_TRIES } from '../src/domain/stress-figures.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const plain = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('the home hook and the new lines are written for each language, not carried over from English', () => {
  const en = MESSAGES.en;
  assert.notEqual(en.dropTitle, 'Who listens like you?', 'the abstract line is gone');
  for (const locale of LOCALES) {
    const { dropTitle, front, homeH1 } = MESSAGES[locale];
    assert.ok(dropTitle.length >= 40 && dropTitle.length <= 70, `${locale}: a hook that fits three lines of the story type (${dropTitle.length})`);
    assert.doesNotMatch(dropTitle, /\d/, `${locale}: no invented person with an age in the hook`);
    assert.ok(homeH1.length > 10, `${locale}: the search words stay in the heading`);
    if (locale === 'en') continue;
    for (const [name, text, english] of [
      ['hook', dropTitle, en.dropTitle], ['out', front.out, en.front.out], ['stays', front.stays, en.front.stays],
      ['proof.sub', front.proof.sub, en.front.proof.sub], ['proof.link', front.proof.link, en.front.proof.link],
      ['wanted.say', front.wanted.say, en.front.wanted.say], ['wanted.sub', front.wanted.sub, en.front.wanted.sub],
      ['share.say', front.share.say, en.front.share.say], ['share.sub', front.share.sub, en.front.share.sub],
    ] as const) assert.notEqual(text, english, `${locale}: ${name} is translated`);
  }
});

test('"where twins are wanted" names the window and the floor that the totals really use, in every language', () => {
  for (const locale of LOCALES) {
    const sub = MESSAGES[locale].front.wanted.sub;
    assert.match(sub, new RegExp(`\\b${MIN_CROWD}\\b`), `${locale}: the floor of ten cards`);
    assert.match(sub, new RegExp(`\\b${WANTED_DAYS}\\b`), `${locale}: the last ${WANTED_DAYS} days`);
  }
});

test('the proof sentence carries the number it is given, and says the people are invented', () => {
  for (const locale of LOCALES) {
    const proof = MESSAGES[locale].front.proof;
    assert.ok(proof.say('1,234').includes('1,234'), `${locale}: the number is in the sentence`);
    assert.ok(proof.sub.length > 80, `${locale}: says what a try is and that real twins may differ`);
  }
});

test('the invitation links are the plain post, in the reader’s language, with nothing of a card and no tracking', () => {
  for (const locale of LOCALES) {
    const links = invitationLinks(MESSAGES[locale], locale);
    assert.deepEqual(links.map((l) => l.network), ['whatsapp', 'telegram', 'reddit', 'x']);
    for (const { href } of links) {
      assert.match(href, /^https:\/\/(wa\.me|t\.me|www\.reddit\.com|x\.com)\//);
      assert.ok(decodeURIComponent(href.replace(/\+/g, ' ')).includes(MESSAGES[locale].inviteMsg), `${locale}: the words are the reader's own`);
      assert.ok(decodeURIComponent(href).includes(PUBLIC_INVITE_URL), `${locale}: the public address and nothing else`);
      assert.doesNotMatch(href, /utm_|ref=|#\/you|#\/me|k=/, `${locale}: no tracking, no key, no clue of a card`);
    }
  }
});

test('every guide ends with the invitation, before there is a card', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    for (const slug of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS]) {
      const html = guidePage(locale, slug).html;
      assert.ok(html.includes('data-share-end'), `${locale}/${slug}: has the invitation`);
      const end = html.slice(html.lastIndexOf('data-share-end'));
      assert.equal(end.match(/<a [^>]*data-net="/g)?.length, 4, `${locale}/${slug}: the four networks, at the end`);
      assert.ok(plain(end).includes(t.front.share.say), `${locale}/${slug}: says why`);
      assert.doesNotMatch(end, /<script|onclick/, 'plain links');
      for (const [, href] of end.matchAll(/data-net="[a-z]+" href="([^"]+)"/g)) assert.match(href ?? '', /^https:\/\//);
    }
  }
});

test('the match guide says how many pairs of strangers the stress test tried, from the test’s own number', () => {
  for (const locale of LOCALES) {
    const page = guidePage(locale, 'audio-twin-match');
    // Several languages group digits with a no-break space, which `plain` turns into a plain one.
    const said = plain(MESSAGES[locale].front.proof.say(new Intl.NumberFormat(locale).format(STRANGER_TRIES))).trim();
    assert.ok(plain(page.html).includes(said), `${locale}: "${said}"`);
    assert.ok(plain(page.html).includes(plain(MESSAGES[locale].front.proof.sub).trim()), `${locale}: says what a try is`);
    assert.ok(page.html.includes('data-live-line'), `${locale}: leaves the place for the live line`);
  }
  assert.ok(STRANGER_TRIES > 1_000_000, 'the number is the stress test’s population, not a typed one');
});

test('the live line says cards, countries and pairs so far, and says nothing before there is a number', async () => {
  const { liveLine } = await import('../src/client/proof.ts');
  const stand = { day: 0, week: 0, latest: null, twins: 0, countries: 9, places: [], wanted: [], artists: [], genres: [], sign: null, listen: null, age: null };
  const pulse = { entries: 1400, cells: [], mail: false, stand };
  const en = liveLine(MESSAGES.en, 'en', pulse);
  assert.deepEqual(en, { sofar: 'So far', facts: ['1,400 cards', '9 countries', '0 pairs found'] }, 'no pair yet is said, not hidden');
  assert.deepEqual(liveLine(MESSAGES.en, 'en', { ...pulse, stand: { ...stand, countries: 1, twins: 1 } })?.facts, ['1,400 cards', '1 pair found'], 'one country is not "1 countries"');
  assert.equal(liveLine(MESSAGES.en, 'en', null), null);
  assert.equal(liveLine(MESSAGES.en, 'en', { ...pulse, entries: 0 }), null);
  // An answer cached before the totals existed has no stand: the cards alone are still true.
  assert.deepEqual(liveLine(MESSAGES.de, 'de', { ...pulse, stand: undefined as never })?.facts, ['1.400 Karten']);
});

test('the first paint is not held back by font preloads: they shared a slow line with the stylesheet', async () => {
  const { readFileSync } = await import('node:fs');
  const document = readFileSync(new URL('../src/pages/_document.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(document, /rel="preload"[^>]*as="font"|as="font"[^>]*rel="preload"/, 'a preloaded font delays the stylesheet, and with it the first paint (measured: 0.8 s against 0.4 s at 1.6 Mbit/s)');
  const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');
  assert.equal(css.match(/@font-face/g)?.length, css.match(/font-display: swap/g)?.length, 'every font shows the fallback text at once instead of waiting for the file');
});

test('on a short phone the mark keeps to the top and shrinks, so the hook and the drawing are not printed over it; a tall phone and a desktop keep their picture', async () => {
  const { homeScene, shots } = await import('../src/client/scenes.ts');
  const tall = shots({ W: 390, H: 844 }), desktop = shots({ W: 1440, H: 900 }), small = shots({ W: 320, H: 568 });
  assert.equal(homeScene(tall).cy, tall.hero.cy);
  assert.equal(homeScene(tall).cs, tall.hero.cs);
  assert.equal(homeScene(desktop).cy, desktop.hero.cy, 'a wide screen has room beside the text');
  const top = homeScene(small);
  assert.ok((top.cy ?? 0) < small.hero.cy * 0.7 && (top.cs ?? 0) < small.hero.cs * 0.7, 'higher and smaller at 320 x 568');
  // The mark is about 346 units tall: its lower edge stays above the line where the hook starts (a fifth of the screen under it).
  assert.ok((top.cy ?? 0) + 173 * (top.cs ?? 0) < small.H * 0.3, 'its lower edge stays in the top third');
});

test('the mark stands in the room above the label, whatever height the language gives the label, and is left out where there is none', async () => {
  const { homeScene, shots } = await import('../src/client/scenes.ts');
  for (const [W, H, plateTop] of [[390, 844, 321], [390, 844, 395], [1440, 900, 351], [375, 667, 195], [360, 640, 199]] as const) {
    const scene = homeScene(shots({ W, H }), plateTop);
    // The mark reaches 166 units under its centre.
    assert.ok((scene.cy ?? 0) + 166 * (scene.cs ?? 0) <= plateTop - 12 + 0.5, `${W} x ${H}, label at ${plateTop}: the mark ends above the label`);
    assert.ok((scene.cy ?? 0) - 172 * (scene.cs ?? 0) >= 57, 'and starts under the top row');
    assert.equal(scene.cshow, 1);
  }
  assert.equal(homeScene(shots({ W: 320, H: 568 }), 101).cshow, 0, 'English at 320 x 568 leaves a speck of room: left out too');
  assert.equal(homeScene(shots({ W: 320, H: 568 }), 76).cshow, 0, 'five lines of German at 320 x 568 leave no room: no mark rather than a mark under the words');
  assert.equal(homeScene(shots({ W: 390, H: 844 })).cy, shots({ W: 390, H: 844 }).hero.cy, 'unmeasured, the picture is the old one');
});
