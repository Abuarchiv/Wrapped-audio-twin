import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const A = {
  alias: 'Ana', contact: 'ana@example.org', lang: 'de', consent: { adult: true, store: true },
  self: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Trueno', 'Kacey Musgraves'], genres: ['latin r&b'], songs: [] },
  claim: { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B' }, gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 } },
};
const B = {
  alias: 'Bea', contact: '@bea.listens', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'ES', place: { lat: 41.5, lon: 2.1 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artists: ['Trueno', 'Kacey Musgraves', 'Karol G'], genres: ['latin r&b'], songs: ['Bby Wow - Karol G'] },
  claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: 'latin r&b' } },
};

test('API: eintragen, finden, bestätigen, Kontakt erst nach zweifachem Ja, löschen', async () => {
  const server = await createApp({ dbFile: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { code: res.status, json: await res.json(), headers: res.headers };
  };
  try {
    const bad = await call('POST', '/api/entries', { ...A, self: { ...A.self, age: 16 } });
    assert.equal(bad.code, 400);

    const a = await call('POST', '/api/entries', A);
    assert.equal(a.code, 201);
    const ta = a.json.token;
    let me = await call('GET', '/api/me', null, ta);
    assert.equal(me.json.status.links.length, 0, 'allein: Suche bleibt offen');
    assert.equal(me.headers.get('cache-control'), 'no-store');

    // Zweite Person kommt später dazu.
    const tb = (await call('POST', '/api/entries', B)).json.token;
    me = await call('GET', '/api/me', null, ta);
    const link = me.json.status.links[0];
    assert.equal(link.kind, 'mutual');
    assert.equal(link.contact, null);
    assert.equal(JSON.stringify(me.json).includes('bea.listens'), false, 'kein Kontakt vor Zustimmung');

    assert.equal((await call('POST', '/api/me/verdict', { pair: 'fremd:paar', confirm: true, share: true }, ta)).code, 404);
    await call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, ta);
    let bme = await call('GET', '/api/me', null, tb);
    assert.equal(bme.json.status.links[0].them.confirm, 1);
    assert.equal(bme.json.status.links[0].contact, null);

    const after = await call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, tb);
    assert.equal(after.json.status.links[0].contact.contact, 'ana@example.org');
    me = await call('GET', '/api/me', null, ta);
    assert.equal(me.json.status.links[0].contact.contact, '@bea.listens');

    assert.equal((await call('GET', '/api/me', null, 'x'.repeat(43))).code, 401);
    assert.equal((await call('DELETE', '/api/me', null, tb)).code, 200);
    assert.equal((await call('GET', '/api/me', null, tb)).code, 401);
    me = await call('GET', '/api/me', null, ta);
    assert.equal(me.json.status.links.length, 0, 'nach dem Löschen ist die Verbindung weg');

    const traversal = await fetch(base + '/..%2fserver.js');
    assert.notEqual(traversal.status, 200);
    assert.equal((await fetch(base + '/%E0')).status, 403, 'kaputte Kodierung bringt den Server nicht zum Absturz');
    for (const f of ['i18n.js', 'places.js', 'field.js', 'app.js', 'styles.css', 'favicon.svg']) {
      assert.equal((await fetch(`${base}/${f}`)).status, 200, f);
    }
    const page = await fetch(base + '/');
    assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  } finally {
    server.close();
  }
});

test('Puls: öffentlich nur Anzahl und grobe 5°-Zellen, nie ein eingetragener Ort', async () => {
  const server = await createApp({ dbFile: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(A) });
    const pr = await fetch(`${base}/api/pulse`), pulse = await pr.json();
    assert.match(pr.headers.get('netlify-cdn-cache-control'), /max-age=300/, 'der Zähler darf am CDN liegen');
    assert.equal((await fetch(`${base}/api/me`)).headers.get('cache-control'), 'no-store', 'alles Persönliche nie');
    assert.equal(pulse.entries, 1);
    assert.deepEqual(pulse.cells, [[12.5, 52.5, 0.7]]); // Berlin (13.4, 52.52) wird zur Zellenmitte
    assert.doesNotMatch(JSON.stringify(pulse), /Berlin|ana@|13\.4/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('E-Mail-Bescheid: erst nach Bestätigung, jedes Ereignis einmal, nie Kartendaten in der Mail, Abmelden löscht die Adresse', async () => {
  const sent = [];
  const server = await createApp({ dbFile: ':memory:', publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', host: 'boese.example', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { code: res.status, json: await res.json() };
  };
  const codeOf = (m) => /[?&]c=([A-Za-z0-9_-]+)/.exec(m.text)[1];
  try {
    assert.equal((await call('POST', '/api/entries', { ...A, email: 'keine-adresse' })).code, 400);
    const a = await call('POST', '/api/entries', { ...A, email: 'Ana@Example.org' });
    assert.equal(a.json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'ana@example.org');
    assert.match(sent[0].text, /https:\/\/twin\.example\/de\/#\/mail\?do=ok&c=/, 'link comes from PUBLIC_URL (not the Host header) and opens the German site');

    // Unbestätigt: Der Treffer löst keine Mail aus.
    const tb = (await call('POST', '/api/entries', B)).json.token;
    assert.equal(sent.length, 1);
    assert.equal((await call('GET', '/api/me', null, a.json.token)).json.mail, 'asked');

    assert.equal((await call('POST', '/api/mail', { code: 'falsch', action: 'ok' })).code, 404);
    assert.equal((await call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' })).json.state, 'ok');
    assert.equal((await call('GET', '/api/me', null, a.json.token)).json.mail, 'ok');

    // The match already existed before Ana confirmed: confirming reports it once, saving Bea's card again does not repeat it.
    assert.equal(sent.length, 2);
    await call('PUT', '/api/me', B, tb);
    await call('PUT', '/api/me', B, tb);
    assert.equal(sent.length, 2);
    assert.match(sent[1].subject, /passt zu deiner Karte/);
    assert.doesNotMatch(JSON.stringify(sent[1]), /Bea|bea\.listens|Barcelona|Trueno|virgo/i, 'keine Kartendaten in der Mail');
    assert.match(sent[1].text, /do=stop&c=/);

    const pair = (await call('GET', '/api/me', null, tb)).json.status.links[0].pair;
    await call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.match(sent[2].subject, /Ja gesagt/);
    await call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal(sent.length, 3, 'dasselbe Ereignis nicht zweimal');

    assert.equal((await call('POST', '/api/mail', { code: codeOf(sent[1]), action: 'stop' })).json.state, 'stopped');
    const me = (await call('GET', '/api/me', null, a.json.token)).json;
    assert.equal(me.mail, null);
    assert.equal(me.entry.email, null);
    assert.equal(JSON.stringify((await call('GET', '/api/me', null, tb)).json).includes('ana@example.org'), false, 'die Adresse sieht sonst niemand');
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('Notify me later: add, change and remove only the notification address from the search page', async () => {
  const sent = [];
  const server = await createApp({ dbFile: ':memory:', publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { code: res.status, json: await res.json() };
  };
  try {
    const ta = (await call('POST', '/api/entries', A)).json.token;
    assert.equal(sent.length, 0, 'no address, no mail');
    assert.equal((await call('PUT', '/api/me/email', { email: 'Ana@Example.org' })).code, 401);
    assert.equal((await call('PUT', '/api/me/email', { email: 'nope' }, ta)).code, 400);
    assert.equal((await call('PUT', '/api/me/email', { email: 'Ana@Example.org' }, ta)).json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /bestätige/);
    const me = (await call('GET', '/api/me', null, ta)).json;
    assert.equal(me.entry.email, 'ana@example.org');
    assert.equal(me.entry.claim.gift.title, 'Bby Wow', 'the card itself is unchanged');
    assert.equal(me.mail, 'asked');
    assert.equal((await call('PUT', '/api/me/email', { email: '' }, ta)).json.mail, null);
    assert.equal((await call('GET', '/api/me', null, ta)).json.mail, null);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('Bremse: höchstens 8 neue Karten pro Stunde und Verbindung', async () => {
  const server = await createApp({ dbFile: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const codes = [];
    for (let i = 0; i < 9; i++) codes.push((await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(A) })).status);
    assert.deepEqual(codes, [201, 201, 201, 201, 201, 201, 201, 201, 429]);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('API: Musikhinweise reichen zur Anmeldung ohne Ort, nicht zur erzwungenen Kontaktfreigabe', async () => {
  const server = await createApp({ dbFile: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const add = (body) => fetch(url + '/api/entries', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
  const me = (token) => fetch(url + '/api/me', {headers: {authorization: 'Bearer ' + token}}).then(r => r.json());
  try {
    assert.equal((await add({...A, claim: {link: {artists: ['Neon Heron', 'neon heron']}}})).status, 400);
    assert.equal((await add({...A, claim: {gift: {title: 'Afterlight'}}})).status, 400);
    const good = await add({...A, claim: {gift: {title: 'Afterlight', artist: 'Neon Heron'}}});
    assert.equal(good.status, 201);
    const a = (await good.json()).token;
    assert.equal((await me(a)).status.links.length, 0);
    assert.equal((await add(B)).status, 201);
    const match = (await me(a)).status.links[0];
    assert.equal(match.kind, 'inbound');
    assert.equal(match.contact, null);
  } finally { await new Promise(r => server.close(r)); }
});
