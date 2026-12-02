// Klassische Skripte statt ES-Module: i18n.js, places.js, field.js und tone.js werden vorher geladen
// und teilen sich den globalen Gültigkeitsbereich. So läuft die Oberfläche auch ohne Build-Schritt.
const $ =(s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const main = $('#main');
const field = createField($('#field'));
const wide = () => innerWidth > 900;

let lang = localStorage.getItem('unisono.lang') || (navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en');
let t = T[lang];
const KEY = 'unisono.key';
const getKey = () => localStorage.getItem(KEY);

/* ---------- Orte ---------- */
const fold = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const region = (cc, l = lang) => { try { return new Intl.DisplayNames([l], { type: 'region' }).of(cc); } catch { return cc; } };
const monthName = (m) => new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(2020, m - 1, 1));
const cityName = (p) => (lang === 'en' && p.names[1] ? p.names[1] : p.names[0]);
const placeLabel = (p) => `${cityName(p)}, ${region(p.cc)}`;

const lookup = new Map();
for (const p of PLACES) {
  for (const n of p.names) {
    for (const k of [n, `${n}, ${region(p.cc, 'de')}`, `${n}, ${region(p.cc, 'en')}`, `${n}, ${p.cc}`]) {
      const key = fold(k);
      if (!lookup.has(key)) lookup.set(key, new Set());
      lookup.get(key).add(p);
    }
  }
}
// Eindeutig oder gar nicht: "Valencia" ohne Land bleibt offen, bis das Land gewählt ist.
function resolvePlace(text, cc) {
  if (!text) return null;
  let hits = [...(lookup.get(fold(text)) || [])];
  if (hits.length > 1 && cc) hits = hits.filter((p) => p.cc === cc);
  return hits.length === 1 ? hits[0] : null;
}
function nearestPlace(lat, lon) {
  let best = null, bd = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180));
    if (d < bd) { bd = d; best = p; }
  }
  return bd * 111 < 150 ? best : null;
}
function buildDatalist() {
  let dl = $('#cities');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'cities'; document.body.append(dl); }
  dl.innerHTML = PLACES.map(placeLabel).sort((a, b) => a.localeCompare(b, lang)).map((l) => `<option value="${esc(l)}"></option>`).join('');
}

/* ---------- Entwurf ---------- */
const blank = () => ({
  claim: { place: '', country: '', age: '', sign: '', listen: '', jm: '', jy: '', a1: '', a2: '', shared: '', genre: '', songT: '', songA: '', giftT: '', giftA: '', plays: '' },
  self: { place: '', country: '', geo: null, age: '', sign: '', listen: '', jm: '', jy: '', artists: '', genres: '', songs: '' },
  alias: '', contact: '', adult: false, store: false,
});
let draft = JSON.parse(sessionStorage.getItem('unisono.draft') || 'null') || blank();
let mode = 'new';
let flowStep = 0;
const saveDraft = () => { if (mode === 'new') sessionStorage.setItem('unisono.draft', JSON.stringify(draft)); };
const getPath = (k) => k.split('.').reduce((o, p) => o?.[p], draft);
const setPath = (k, v) => { const ps = k.split('.'); const last = ps.pop(); ps.reduce((o, p) => o[p], draft)[last] = v; };

const num = (v) => (v === '' || v == null ? null : Number(v));
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
function placeFor(text, cc, geo) {
  if (geo) return { label: text || null, lat: geo.lat, lon: geo.lon };
  const p = resolvePlace(text, cc);
  if (p) return { label: text, lat: p.lat, lon: p.lon };
  return text ? { label: text } : null;
}
function toPayload(d) {
  const c = d.claim, s = d.self;
  return {
    alias: d.alias, contact: d.contact, lang,
    consent: { adult: d.adult, store: d.store },
    self: {
      country: s.country || null, place: placeFor(s.place, s.country, s.geo), age: num(s.age), sign: s.sign || null, listen: s.listen || null,
      joined: s.jy ? { y: num(s.jy), m: num(s.jm) } : null,
      artists: lines(s.artists).slice(0, 10), genres: lines(s.genres).slice(0, 10), songs: lines(s.songs).slice(0, 10),
    },
    claim: {
      country: c.country || null, place: placeFor(c.place, c.country), age: num(c.age), sign: c.sign || null, listen: c.listen || null,
      joined: c.jy ? { y: num(c.jy), m: num(c.jm) } : null,
      link: { artists: [c.a1, c.a2].map((x) => x.trim()).filter(Boolean), shared: num(c.shared), genre: c.genre || null, song: c.songT ? { title: c.songT, artist: c.songA || null } : null },
      gift: { title: c.giftT || null, artist: c.giftA || null, plays: num(c.plays) },
    },
  };
}
function fromEntry(e) {
  const c = e.claim, s = e.self;
  const v = (x) => (x == null ? '' : String(x));
  return {
    claim: { place: v(c.place?.label), country: v(c.country), age: v(c.age), sign: v(c.sign), listen: v(c.listen), jm: v(c.joined?.m), jy: v(c.joined?.y), a1: v(c.link.artists[0]), a2: v(c.link.artists[1]), shared: v(c.link.shared), genre: v(c.link.genre), songT: v(c.link.song?.title), songA: v(c.link.song?.artist), giftT: v(c.gift.title), giftA: v(c.gift.artist), plays: v(c.gift.plays) },
    self: { place: v(s.place?.label), country: v(s.country), geo: s.place?.lat != null ? { lat: s.place.lat, lon: s.place.lon } : null, age: v(s.age), sign: v(s.sign), listen: v(s.listen), jm: v(s.joined?.m), jy: v(s.joined?.y), artists: s.artists.join('\n'), genres: s.genres.join('\n'), songs: s.songs.map((x) => (x.artist ? `${x.title} – ${x.artist}` : x.title)).join('\n') },
    alias: v(e.alias), contact: v(e.contact), adult: true, store: true,
  };
}

/* ---------- Formularbausteine ---------- */
const idOf = (k) => `f-${k.replace(/\./g, '-')}`;
const labelHtml = (label, optional) => `${esc(label)}${optional ? ` <span class="opt">(${esc(t.optional)})</span>` : ''}`;
function inputF(k, label, { optional = true, wide: w = false, hint = '', attrs = '' } = {}) {
  return `<div class="field${w ? ' wide' : ''}"><label for="${idOf(k)}">${labelHtml(label, optional)}</label>
    <input class="input" id="${idOf(k)}" data-k="${k}" value="${esc(getPath(k))}" autocomplete="off" ${hint ? `aria-describedby="${idOf(k)}-h"` : ''} ${attrs}>
    ${hint ? `<span class="hint" id="${idOf(k)}-h">${esc(hint)}</span>` : ''}</div>`;
}
const numF = (k, label, o = {}) => inputF(k, label, { ...o, attrs: `inputmode="numeric" pattern="[0-9]*" maxlength="6" ${o.attrs || ''}` });
function selectF(k, label, options, { optional = true, wide: w = false, empty = optional ? t.unknown : t.chooseCountry } = {}) {
  const cur = String(getPath(k) ?? '');
  return `<div class="field${w ? ' wide' : ''}"><label for="${idOf(k)}">${labelHtml(label, optional)}</label>
    <select class="input" id="${idOf(k)}" data-k="${k}">
      <option value="">${esc(empty)}</option>
      ${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}
    </select></div>`;
}
const countryOptions = () => COUNTRIES.map((c) => [c, region(c)]).sort((a, b) => a[1].localeCompare(b[1], lang));
const signF = (k) => selectF(k, t.sign, SIGN_KEYS.map((s, i) => [s, t.signs[i]]));
const listenF = (k) => selectF(k, t.listen, LISTEN_KEYS.map((s, i) => [s, t.listens[i]]));
function joinedF(prefix) {
  const years = []; for (let y = 2026; y >= 2008; y--) years.push([y, y]);
  const months = Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)]);
  return `<fieldset class="field wide fieldset"><legend>${labelHtml(t.joined, true)}</legend>
    <div class="pair">${selectF(`${prefix}.jm`, t.month, months, { optional: false, empty: t.unknown })}${selectF(`${prefix}.jy`, t.year, years, { optional: false, empty: t.unknown })}</div></fieldset>`;
}
function areaF(k, label, hint) {
  return `<div class="field wide"><label for="${idOf(k)}">${labelHtml(label, true)}</label>
    <textarea class="input" id="${idOf(k)}" data-k="${k}" rows="5" placeholder="${esc(hint || '')}">${esc(getPath(k))}</textarea></div>`;
}
function checkF(k, label) {
  return `<label class="check wide"><input type="checkbox" data-k="${k}"${getPath(k) ? ' checked' : ''}><span>${esc(label)}</span></label>`;
}

const inRange = (v) => v === '' || (/^\d+$/.test(v) && +v >= 18 && +v <= 110);
const STEPS = [
  {
    title: () => t.s1t, intro: () => t.s1,
    body: () => inputF('claim.place', t.twinPlace, { wide: true, optional: false, hint: t.placeHint, attrs: 'list="cities"' })
      + selectF('claim.country', t.country, countryOptions())
      + numF('claim.age', t.age) + signF('claim.sign') + listenF('claim.listen') + joinedF('claim'),
    check: () => (!draft.claim.place && !draft.claim.country ? t.errWhere : !inRange(draft.claim.age) ? t.errAge : null),
  },
  {
    title: () => t.s2t, intro: () => t.s2,
    body: () => inputF('claim.a1', t.linkFrom) + inputF('claim.a2', t.linkTo)
      + numF('claim.shared', t.linkShared) + inputF('claim.genre', t.linkGenre)
      + inputF('claim.songT', `${t.linkSong}: ${t.songTitle}`) + inputF('claim.songA', `${t.linkSong}: ${t.songArtist}`),
    check: () => null,
  },
  {
    title: () => t.s3t, intro: () => t.s3,
    body: () => inputF('claim.giftT', t.songTitle) + inputF('claim.giftA', t.songArtist) + numF('claim.plays', t.plays),
    check: () => null,
  },
  {
    title: () => t.s4t, intro: () => t.s4,
    body: () => selectF('self.country', t.country, countryOptions(), { optional: false })
      + `<div class="field"><label for="${idOf('self.place')}">${labelHtml(t.myPlace, true)}</label>
          <input class="input" id="${idOf('self.place')}" data-k="self.place" list="cities" value="${esc(draft.self.place)}" placeholder="${esc(t.myPlaceHint)}" autocomplete="off">
          <button type="button" class="textlink" data-locate>${esc(t.locate)}</button>
          <span class="hint" id="locate-status" aria-live="polite">${draft.self.geo ? esc(t.located) : ''}</span></div>`
      + numF('self.age', t.myAge, { optional: false }) + signF('self.sign') + listenF('self.listen') + joinedF('self'),
    check: () => (!draft.self.country ? t.errCountry : draft.self.age === '' || !inRange(draft.self.age) ? t.errAge : null),
  },
  {
    title: () => t.s5t, intro: () => t.s5,
    body: () => areaF('self.artists', t.myArtists, 'Trueno\nKacey Musgraves') + areaF('self.genres', t.myGenres, 'latin r&b') + areaF('self.songs', t.mySongs, t.songsHint),
    check: () => null,
  },
  {
    title: () => t.s6t, intro: () => t.s6,
    body: () => inputF('alias', t.alias) + inputF('contact', t.contact, { optional: false, hint: t.contactHint, attrs: 'maxlength="120"' })
      + checkF('adult', t.adult) + checkF('store', t.store),
    check: () => (!draft.contact.trim() ? t.errContact : !draft.adult || !draft.store ? t.errConsent : null),
  },
];

/* ---------- Ansichten ---------- */
function focusTitle() { const h = $('h1', main); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
const centre = (cyMobile = 0.32) => (wide() ? { cx: 0.42, cy: 0.06 } : { cx: 0, cy: cyMobile });

function renderHome() {
  main.innerHTML = `
    <section class="hero">
      <h1 class="display">${esc(t.heroTitle)}</h1>
      <p class="lede">${esc(t.heroText)}</p>
      <div class="actions"><a class="btn" href="#/eintragen">${esc(t.start)}</a><a class="textlink" href="#/schluessel">${esc(t.haveKey)}</a></div>
    </section>
    <section class="sheet" aria-labelledby="how">
      <h2 id="how">${esc(t.howTitle)}</h2>
      <ol class="steps">
        <li><h3>${esc(t.how1t)}</h3><p>${esc(t.how1)}</p></li>
        <li><h3>${esc(t.how2t)}</h3><p>${esc(t.how2)}</p></li>
        <li><h3>${esc(t.how3t)}</h3><p>${esc(t.how3)}</p></li>
      </ol>
    </section>
    <section class="sheet" aria-labelledby="promise">
      <h2 id="promise">${esc(t.promiseTitle)}</h2>
      <dl class="promises">
        ${[1, 2, 3, 4].map((i) => `<div><dt>${esc(t[`p${i}t`])}</dt><dd>${esc(t[`p${i}`])}</dd></div>`).join('')}
      </dl>
    </section>
    <footer class="foot"><p>${esc(t.footer)}</p></footer>`;
  field.set({ sep: 1, uni: 0, calm: Math.min(1, scrollY / innerHeight), ...centre() });
  tune(1);
}

function renderFlow() {
  const s = STEPS[flowStep], last = flowStep === STEPS.length - 1;
  main.innerHTML = `
    <section class="flow" aria-labelledby="flow-title">
      <div class="progress" aria-hidden="true"><span></span></div>
      <p class="count">${esc(t.stepOf(flowStep + 1, STEPS.length))}</p>
      <h1 class="title" id="flow-title">${esc(s.title())}</h1>
      <p class="quiet">${esc(s.intro())}</p>
      <form class="form" novalidate data-flow>
        ${s.body()}
        <p class="error" role="alert"></p>
        <div class="flow-nav">
          <button type="button" class="btn-line" data-back>${esc(t.back)}</button>
          <button class="btn" type="submit">${esc(last ? (mode === 'edit' ? t.saveChanges : t.save) : t.next)}</button>
        </div>
      </form>
    </section>`;
  $('.progress span', main).style.setProperty('--p', (flowStep + 1) / STEPS.length);
  const sep = 1 - ((flowStep + 1) / STEPS.length) * 0.72;
  field.set({ sep, uni: 0, calm: 0.9, ...(wide() ? { cx: 0.62, cy: 0 } : { cx: 0, cy: 0.62 }) });
  tune(sep);
  focusTitle();
}

function renderSaved() {
  const link = `${location.origin}/#/ich?k=${getKey()}`;
  main.innerHTML = `
    <section class="flow">
      <h1 class="title">${esc(t.savedTitle)}</h1>
      <p class="quiet">${esc(t.savedText)}</p>
      <div class="keybox">
        <code>${esc(link)}</code>
        <div class="row"><button type="button" class="btn-line" data-copy="${esc(link)}">${esc(t.copy)}</button><a class="btn" href="#/ich">${esc(t.toMine)}</a></div>
        <p class="status-live" aria-live="polite"></p>
      </div>
    </section>`;
  field.set({ sep: 0.3, uni: 0, calm: 0.7, ...centre(0.6) });
  tune(0.3);
  focusTitle();
}

function renderKey(error = '') {
  main.innerHTML = `
    <section class="flow" aria-labelledby="key-title">
      <h1 class="title" id="key-title">${esc(t.keyTitle)}</h1>
      <p class="quiet">${esc(t.keyText)}</p>
      <form class="form" novalidate data-keyform>
        <div class="field wide"><label for="key-in">${esc(t.keyTitle)}</label><input class="input" id="key-in" autocomplete="off" spellcheck="false"></div>
        <p class="error" role="alert">${esc(error)}</p>
        <div class="flow-nav"><a class="btn-line" href="#/">${esc(t.back)}</a><button class="btn" type="submit">${esc(t.keyOpen)}</button></div>
      </form>
    </section>`;
  field.set({ sep: 0.8, uni: 0, calm: 0.85, ...centre(0.6) });
  focusTitle();
}

let meData = null;
async function renderMe() {
  if (!getKey()) return renderKey();
  try {
    meData = await api('GET', '/api/me');
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem(KEY); updateChrome(); return renderKey(e.message); }
    main.innerHTML = `<section class="flow"><h1 class="title">${esc(e.message)}</h1></section>`;
    return;
  }
  drawMe();
}

const songText = (s) => (s.artist ? `${s.title} – ${s.artist}` : s.title);
function factRows(card, checks) {
  const st = (k) => checks?.[k] || 'unknown';
  const rows = [];
  const place = card.place ? (card.place.includes(',') || !card.country ? card.place : `${card.place}, ${region(card.country)}`) : card.country ? region(card.country) : null;
  if (place) rows.push([t.f.place, place, checks.place || checks.country || 'unknown']);
  if (card.age != null) rows.push([t.f.age, card.age, st('age')]);
  if (card.sign) rows.push([t.f.sign, t.signs[SIGN_KEYS.indexOf(card.sign)], st('sign')]);
  if (card.listen) rows.push([t.f.listen, t.listens[LISTEN_KEYS.indexOf(card.listen)], st('listen')]);
  if (card.joined) rows.push([t.f.joined, `${card.joined.m ? `${monthName(card.joined.m)} ` : ''}${card.joined.y}`, st('joined')]);
  card.link.artists.forEach((a, i) => rows.push([t.f[`linkArtist${i}`], a, st(`linkArtist${i}`)]));
  if (card.link.genre) rows.push([t.f.linkGenre, card.link.genre, st('linkGenre')]);
  if (card.link.song) rows.push([t.f.linkSong, songText(card.link.song), st('linkSong')]);
  if (card.gift.title) rows.push([t.f.giftSong, songText(card.gift), st('giftSong')]);
  return rows;
}
const OUT = () => ({ agree: t.agree, near: t.near, disagree: t.disagree, unknown: t.unknownCheck });
const factsHtml = (rows) => `<ul class="facts">${rows.map(([k, v, o]) => `<li><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="s ${o}">${esc(OUT()[o])}</span></li>`).join('')}</ul>`;

const stageOf = (l) => (l.contact ? 3 : l.me.confirm === 1 && l.them.confirm === 1 ? 2 : 1);
const titleOf = (l) => (l.contact ? t.foundTitle : { mutual: t.mutualTitle, inbound: t.inboundTitle, outbound: t.outboundTitle }[l.kind]);

function linkCard(l, i, ownClaim) {
  const rows = l.aboutMe ? factRows(l.aboutMe.card, l.aboutMe.checks) : factRows({ ...ownClaim, place: ownClaim.place?.label }, l.myCard);
  const intro = l.contact ? t.foundText : { mutual: t.mutualText, inbound: t.inboundText, outbound: t.outboundText }[l.kind];
  let actions = '';
  if (l.contact) {
    actions = `<div class="contact"><span class="who">${esc(l.contact.alias || '—')}</span><span class="how">${esc(l.contact.contact)}</span>
      <div class="row"><button type="button" class="btn-line" data-copy="${esc(l.contact.contact)}">${esc(t.copy)}</button></div></div>`;
  } else if (l.me.confirm == null) {
    actions = `${l.contradictions ? `<p class="callout">${esc(t.contradiction)}</p>` : ''}
      <label class="check"><input type="checkbox" data-share checked><span>${esc(t.shareOnConfirm)}</span></label>
      <div class="row"><button type="button" class="btn" data-yes="${esc(l.pair)}">${esc(t.yes)}</button><button type="button" class="btn-line btn-danger" data-no="${esc(l.pair)}">${esc(t.no)}</button></div>`;
  } else if (l.them.confirm !== 1) {
    actions = `<p class="quiet">${esc(t.waiting)}</p>`;
  } else {
    actions = `<p class="quiet">${esc(t.waitShare)}</p>${l.me.share ? '' : `<div class="row"><button type="button" class="btn" data-sharenow="${esc(l.pair)}">${esc(t.shareNow)}</button></div>`}`;
  }
  return `<article class="link-card" aria-label="${esc(titleOf(l))}">
    ${i > 0 ? `<h2>${esc(titleOf(l))}</h2>` : ''}
    <p class="quiet">${esc(intro)}</p>
    ${l.contact ? '' : factsHtml(rows)}
    ${l.kind === 'mutual' && !l.contact ? `<p class="note">${esc(t.myCardFits)}</p>` : ''}
    ${actions}
    <p class="status-live" aria-live="polite"></p>
  </article>`;
}

function describeClaim(c) {
  const parts = [];
  if (c.age != null) parts.push(c.age);
  if (c.sign) parts.push(t.signs[SIGN_KEYS.indexOf(c.sign)]);
  if (c.place?.label) parts.push(`${t.nearPlace} ${c.place.label}`);
  else if (c.country) parts.push(region(c.country));
  if (c.joined) parts.push(`${t.since} ${c.joined.m ? `${monthName(c.joined.m)} ` : ''}${c.joined.y}`);
  return parts.join(', ');
}

function drawMe() {
  const { entry, status } = meData;
  const links = [...status.links].sort((a, b) => stageOf(b) - stageOf(a));
  const stage = links.length ? stageOf(links[0]) : 0;
  const head = stage === 0 ? t.openTitle : titleOf(links[0]);
  const sub = stage === 0 ? `${t.openText} ${t.count(status.search.entries)}` : '';
  const inviteText = t.inviteMsg(describeClaim(entry.claim));
  main.innerHTML = `
    <section class="me">
      <header class="me-head"><h1 class="display">${esc(head)}</h1>${sub ? `<p class="lede">${esc(sub)}</p>` : ''}</header>
      ${stage === 0 && !status.search.hasRareDetail ? `<div class="callout"><p>${esc(t.thin)}</p><a class="textlink" href="#/bearbeiten">${esc(t.addDetail)}</a></div>` : ''}
      ${links.map((l, i) => linkCard(l, i, entry.claim)).join('')}
      ${stage < 3 ? `<section class="panel" aria-labelledby="inv"><h2 id="inv">${esc(t.invite)}</h2><p class="quiet">${esc(t.inviteText)}</p>
        <p class="callout">${esc(inviteText)}</p>
        <div class="row"><button type="button" class="btn-line" data-invite="${esc(inviteText)}">${esc(t.shareBtn)}</button></div><p class="status-live" aria-live="polite"></p></section>` : ''}
      <section class="panel" aria-labelledby="mng"><h2 id="mng">${esc(t.manage)}</h2>
        <div class="row">
          <a class="btn-line" href="#/bearbeiten">${esc(t.edit)}</a>
          <button type="button" class="btn-line" data-copy="${esc(`${location.origin}/#/ich?k=${getKey()}`)}">${esc(t.copyKey)}</button>
          <button type="button" class="btn-line" data-logout>${esc(t.logout)}</button>
          <button type="button" class="btn-line btn-danger" data-delete>${esc(t.del)}</button>
        </div><p class="status-live" aria-live="polite"></p></section>
    </section>`;
  const looks = [{ sep: 0.85, uni: 0, calm: 0.35 }, { sep: 0.34, uni: 0.1, calm: 0.4 }, { sep: 0.12, uni: 0.55, calm: 0.4 }, { sep: 0, uni: 1, calm: 0.3 }][stage];
  field.set({ ...looks, ...centre(0.45) });
  tune(looks.sep);
  focusTitle();
}

/* ---------- Server ---------- */
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(getKey() && { authorization: `Bearer ${getKey()}` }) }, body: body && JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error(t.netError), { status: 0 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || res.statusText), { status: res.status });
  return json;
}

async function finishFlow(form) {
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    if (mode === 'edit') {
      await api('PUT', '/api/me', toPayload(draft));
      draft = blank(); mode = 'new';
      location.hash = '#/ich';
    } else {
      const { token } = await api('POST', '/api/entries', toPayload(draft));
      localStorage.setItem(KEY, token);
      sessionStorage.removeItem('unisono.draft');
      draft = blank();
      location.hash = '#/gespeichert';
    }
  } catch (e) {
    form.querySelector('.error').textContent = e.message;
    btn.disabled = false;
  }
}

async function verdict(pair, confirm, share, card) {
  try {
    const { status } = await api('POST', '/api/me/verdict', { pair, confirm, share });
    meData.status = status;
    drawMe();
  } catch (e) {
    card.querySelector('.status-live').textContent = e.message;
  }
}

async function copy(text, el) {
  const live = el.closest('.keybox, .panel, .link-card')?.querySelector('.status-live');
  try { await navigator.clipboard.writeText(text); if (live) live.textContent = t.copied; } catch { if (live) live.textContent = text; }
}

/* ---------- Ereignisse ---------- */
main.addEventListener('input', (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  setPath(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  if (k === 'self.place') { draft.self.geo = null; const s = $('#locate-status'); if (s) s.textContent = ''; }
  e.target.removeAttribute('aria-invalid');
  saveDraft();
});
main.addEventListener('change', (e) => {
  const k = e.target.dataset.k;
  if (k !== 'claim.place' && k !== 'self.place') return;
  const who = k.split('.')[0];
  const p = resolvePlace(draft[who].place, draft[who].country);
  const sel = $(`#${idOf(`${who}.country`)}`);
  const hint = $(`#${idOf(k)}-h`);
  if (p && sel) { draft[who].country = p.cc; sel.value = p.cc; }
  if (hint) hint.textContent = draft[who].place && !p ? t.placeUnknown : t.placeHint;
  saveDraft();
});
main.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.matches('[data-keyform]')) {
    const m = /([A-Za-z0-9_-]{43})\s*$/.exec($('#key-in').value.trim());
    if (!m) { form.querySelector('.error').textContent = t.keyBad; return; }
    localStorage.setItem(KEY, m[1]);
    updateChrome();
    if (location.hash === '#/ich') renderMe(); else location.hash = '#/ich';
    return;
  }
  if (!form.matches('[data-flow]')) return;
  const err = STEPS[flowStep].check();
  if (err) { form.querySelector('.error').textContent = err; return; }
  if (flowStep < STEPS.length - 1) { flowStep++; renderFlow(); scrollTo(0, 0); } else finishFlow(form);
});
main.addEventListener('click', (e) => {
  const b = e.target.closest('button, a');
  if (!b) return;
  const d = b.dataset;
  if ('back' in d) { if (flowStep === 0) location.hash = mode === 'edit' ? '#/ich' : '#/'; else { flowStep--; renderFlow(); } }
  else if ('copy' in d) copy(d.copy, b);
  else if ('invite' in d) {
    if (navigator.share) navigator.share({ text: d.invite, url: location.origin }).catch(() => {});
    else copy(`${d.invite} ${location.origin}`, b);
  } else if ('locate' in d) locate();
  else if (d.yes) { const card = b.closest('.link-card'); verdict(d.yes, true, card.querySelector('[data-share]').checked, card); }
  else if (d.no) {
    const card = b.closest('.link-card');
    if (b.dataset.armed) verdict(d.no, false, false, card);
    else { b.dataset.armed = '1'; b.textContent = t.noSure; }
  } else if (d.sharenow) verdict(d.sharenow, true, true, b.closest('.link-card'));
  else if ('logout' in d) { localStorage.removeItem(KEY); updateChrome(); location.hash = '#/'; }
  else if ('delete' in d) {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = t.delSure; return; }
    api('DELETE', '/api/me').then(() => {
      localStorage.removeItem(KEY); updateChrome();
      main.innerHTML = `<section class="flow"><h1 class="title">${esc(t.deleted)}</h1><div class="actions"><a class="btn-line" href="#/">${esc(t.back)}</a></div></section>`;
      field.set({ sep: 1, uni: 0, calm: 0.6 }); focusTitle();
    }).catch((err) => { b.closest('.panel').querySelector('.status-live').textContent = err.message; });
  }
});

function locate() {
  const status = $('#locate-status');
  if (!navigator.geolocation) { status.textContent = t.locateFail; return; }
  status.textContent = t.locating;
  navigator.geolocation.getCurrentPosition((pos) => {
    const lat = Math.round(pos.coords.latitude * 10) / 10, lon = Math.round(pos.coords.longitude * 10) / 10;
    const p = nearestPlace(lat, lon);
    draft.self.geo = { lat, lon };
    if (p) { draft.self.place = placeLabel(p); if (!draft.self.country) draft.self.country = p.cc; }
    saveDraft();
    renderFlow();
    $('#locate-status').textContent = t.located;
  }, () => { status.textContent = t.locateFail; }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 6e5 });
}

addEventListener('scroll', () => { if (route.current === 'home') field.set({ calm: Math.min(1, scrollY / innerHeight) }); }, { passive: true });

/* ---------- Kopfzeile, Sprache, Ton ---------- */
function updateChrome() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t[el.dataset.t];
  const langBtn = $('#lang');
  langBtn.textContent = lang === 'de' ? 'EN' : 'DE';
  langBtn.lang = lang === 'de' ? 'en' : 'de';
  langBtn.setAttribute('aria-label', lang === 'de' ? 'Switch to English' : 'Auf Deutsch wechseln');
  const snd = $('#sound');
  snd.textContent = snd.getAttribute('aria-pressed') === 'true' ? t.soundOff : t.soundOn;
  $('#mine').hidden = !getKey() || route.current === 'me';
}
$('#lang').addEventListener('click', () => {
  lang = lang === 'de' ? 'en' : 'de';
  t = T[lang];
  localStorage.setItem('unisono.lang', lang);
  buildDatalist();
  updateChrome();
  if (route.current === 'me' && meData) drawMe(); else route();
});
$('#sound').addEventListener('click', (e) => {
  const on = toggleTone();
  e.currentTarget.setAttribute('aria-pressed', String(on));
  updateChrome();
});

/* ---------- Routen ---------- */
function route() {
  const k = /[?&]k=([A-Za-z0-9_-]{43})/.exec(location.hash);
  if (k) { localStorage.setItem(KEY, k[1]); history.replaceState(null, '', '#/ich'); }
  const h = location.hash.replace(/\?.*$/, '') || '#/';
  if (h === '#main') return;
  const prev = route.current;
  route.current = { '#/eintragen': 'flow', '#/bearbeiten': 'edit', '#/ich': 'me', '#/schluessel': 'key', '#/gespeichert': 'saved' }[h] || 'home';
  updateChrome();
  if (route.current !== prev) scrollTo(0, 0);
  switch (route.current) {
    case 'flow':
      if (mode !== 'new') { mode = 'new'; draft = JSON.parse(sessionStorage.getItem('unisono.draft') || 'null') || blank(); flowStep = 0; }
      return renderFlow();
    case 'edit':
      if (!getKey()) return renderKey();
      return api('GET', '/api/me').then(({ entry }) => { mode = 'edit'; draft = fromEntry(entry); flowStep = 0; renderFlow(); }).catch((e) => renderKey(e.message));
    case 'me': return renderMe();
    case 'key': return renderKey();
    case 'saved': return getKey() ? renderSaved() : renderHome();
    default: return renderHome();
  }
}

buildDatalist();
addEventListener('hashchange', route);
route();
