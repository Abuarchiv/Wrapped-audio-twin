// Validierung und Normalisierung eines Eintrags. Alles, was vom Browser kommt, ist untrusted.
import { MAIL_LANGS } from './mail.js';

export const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
export const LISTEN = ['morning', 'afternoon', 'evening', 'latenight'];

export class ValidationError extends Error {}

const fail = (msg) => { throw new ValidationError(msg); };

function str(v, max, field) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') fail(`${field}: Text erwartet`);
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) fail(`${field}: höchstens ${max} Zeichen`);
  return s || null;
}

function int(v, min, max, field) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(`${field}: Zahl zwischen ${min} und ${max} erwartet`);
  return n;
}

function oneOf(v, list, field) {
  if (v == null || v === '') return null;
  if (!list.includes(v)) fail(`${field}: unbekannter Wert`);
  return v;
}

function country(v, field) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !/^[A-Z]{2}$/.test(v)) fail(`${field}: Ländercode erwartet`);
  return v;
}

function place(v, field, round) {
  if (v == null) return null;
  if (typeof v !== 'object') fail(`${field}: Ort erwartet`);
  const label = str(v.label, 80, field);
  let lat = v.lat == null ? null : Number(v.lat);
  let lon = v.lon == null ? null : Number(v.lon);
  if (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) fail(`${field}: Breitengrad ungültig`);
  if (lon != null && (!Number.isFinite(lon) || lon < -180 || lon > 180)) fail(`${field}: Längengrad ungültig`);
  if ((lat == null) !== (lon == null)) lat = lon = null;
  // Eigener Standort wird auf ~10 km gerundet: genau genug für den Abgleich, nicht genug für eine Adresse.
  if (lat != null && round) { lat = Math.round(lat * 10) / 10; lon = Math.round(lon * 10) / 10; }
  if (!label && lat == null) return null;
  return { label, lat, lon };
}

export function email(v, field = 'E-Mail') {
  const s = str(v, 254, field);
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(`${field}: Das sieht nicht wie eine E-Mail-Adresse aus`);
  return s ? s.toLowerCase() : null;
}

function joined(v, field) {
  if (v == null) return null;
  const y = int(v.y, 2006, 2030, `${field} (Jahr)`);
  const m = int(v.m, 1, 12, `${field} (Monat)`);
  if (y == null) return null; // Monat ohne Jahr trägt keine Information
  return { y, m };
}

function list(v, max, field, itemMax = 80) {
  if (v == null) return [];
  if (!Array.isArray(v)) fail(`${field}: Liste erwartet`);
  if (v.length > max) fail(`${field}: höchstens ${max} Einträge`);
  return v.map((x, i) => str(x, itemMax, `${field} ${i + 1}`)).filter(Boolean);
}

function song(v, field) {
  if (v == null) return null;
  if (typeof v !== 'object') fail(`${field}: Song erwartet`);
  const title = str(v.title, 120, `${field} (Titel)`);
  const artist = str(v.artist, 120, `${field} (Artist)`);
  return title ? { title, artist } : null;
}

export function normalizeEntry(input) {
  if (!input || typeof input !== 'object') fail('Eintrag fehlt');
  const s = input.self || {};
  const c = input.claim || {};
  const link = c.link || {};
  const gift = c.gift || {};
  const consent = input.consent || {};

  if (consent.adult !== true) fail('Bestätige, dass du mindestens 18 bist');
  if (consent.store !== true) fail('Stimme der Speicherung deines Eintrags zu');

  const entry = {
    alias: str(input.alias, 40, 'Name'),
    contact: str(input.contact, 120, 'Kontaktweg'),
    // Nur für den Bescheid bei einem Treffer. Wird nie einer anderen Person gezeigt.
    email: email(input.email, 'E-Mail für den Bescheid'),
    lang: MAIL_LANGS.includes(input.lang) ? input.lang : 'de',
    self: {
      country: country(s.country, 'Dein Land'),
      place: place(s.place, 'Dein Ort', true),
      age: int(s.age, 18, 110, 'Dein Alter'),
      sign: oneOf(s.sign, SIGNS, 'Dein Sternzeichen'),
      listen: oneOf(s.listen, LISTEN, 'Deine Hörzeit'),
      joined: joined(s.joined, 'Dein Beitritt'),
      artists: list(s.artists, 10, 'Deine Artists'),
      genres: list(s.genres, 10, 'Deine Genres'),
      songs: list(s.songs, 10, 'Deine Songs', 240).map((t) => splitSong(t)).filter(Boolean),
    },
    claim: {
      country: country(c.country, 'Land des Twins'),
      place: place(c.place, 'Ort des Twins', false),
      age: int(c.age, 18, 110, 'Alter des Twins'),
      sign: oneOf(c.sign, SIGNS, 'Sternzeichen des Twins'),
      listen: oneOf(c.listen, LISTEN, 'Hörzeit des Twins'),
      joined: joined(c.joined, 'Beitritt des Twins'),
      link: {
        artists: list(link.artists, 2, 'Artists der Verbindungskarte'),
        shared: int(link.shared, 0, 50, 'Gemeinsame Top-Artists'),
        genre: str(link.genre, 80, 'Gemeinsames Genre'),
        song: song(link.song, 'Gemeinsamer Song'),
      },
      gift: { ...(song(gift, 'Geschenk-Song') || { title: null, artist: null }), plays: int(gift.plays, 0, 100000, 'Wiedergaben') },
    },
  };

  if (!entry.contact) fail('Gib einen Kontaktweg an. Er bleibt verborgen, bis ihr beide zustimmt');
  if (!entry.self.country) fail('Wähle dein Land');
  if (entry.self.age == null) fail('Gib dein Alter an');
  const { claim } = entry;
  const artistPair = new Set(claim.link.artists.map((a) => a.toLowerCase())).size === 2;
  const fullSong = (s) => Boolean(s?.title && s.artist);
  if (!claim.country && !claim.place && !artistPair && !fullSong(claim.link.song) && !fullSong(claim.gift)) {
    fail('Ohne Ortsangabe brauchen wir zwei verschiedene Künstler oder Songtitel und Künstler');
  }
  return entry;
}

// "Titel – Artist" oder "Titel - Artist"
export function splitSong(t) {
  if (!t) return null;
  if (typeof t === 'object') return t.title ? { title: t.title, artist: t.artist || null } : null;
  const m = t.split(/\s+[–—-]\s+/);
  return { title: m[0].trim(), artist: m.slice(1).join(' - ').trim() || null };
}
