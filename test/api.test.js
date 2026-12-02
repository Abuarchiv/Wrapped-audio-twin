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
    for (const f of ['i18n.js', 'places.js', 'field.js', 'tone.js', 'app.js', 'styles.css', 'favicon.svg']) {
      assert.equal((await fetch(`${base}/${f}`)).status, 200, f);
    }
    const page = await fetch(base + '/');
    assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  } finally {
    server.close();
  }
});
