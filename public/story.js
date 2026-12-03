// Der Treffer als kleine Geschichte zum Durchtippen, wie in Wrapped: ein Satz pro Bild, die Szene erzählt mit.
// Läuft einmal je Paar und Stufe, danach nur noch über "Nochmal ansehen". Nutzt Bausteine aus app.js
// (scene, shots, stageOf, factRows …), die erst beim Aufruf gebraucht werden.
const STORY_KEY = 'wat.story';
const storySeen = () => { try { return JSON.parse(localStorage.getItem(STORY_KEY) || '{}'); } catch { return {}; } };
// Stufe 1: neuer Treffer, über den noch nicht entschieden ist. Stufe 3: Kontakt offen.
const storyId = (l) => `${(getKey() || '').slice(0, 8)}|${l.pair}`; // je Karte, falls ein Gerät mehrere kennt
const storyDue = (l) => { const seen = storySeen()[storyId(l)] || 0; return stageOf(l) === 3 ? seen < 3 : l.me.confirm == null && seen < 1; };

function storySlides(l, entry) {
  const s = shots(), { W, H } = s;
  const geo = (p) => (p?.lat != null ? [p.lon, p.lat] : null);
  const a = geo(entry.claim.place), b = geo(entry.self.place);
  const focus = (a && b ? mid(a, b) : a || b) || [10, 40];
  const cy = H * (s.m ? 0.3 : 0.33);
  const cr = Math.min(W * 0.14, H * 0.1, 84);
  const cells = (sep, heat) => ({ cx: W / 2, cy, cr, cshow: 1, sep, twin: 1, heat, warm: heat });
  const gr = Math.min(W * 0.3, H * 0.19);
  const port = (o) => ({ gx: W / 2, gy: cy, gr, halo: 1, ...s.open(W / 2, cy + gr * 0.4, gr * (s.m ? 2.7 : 3.4), gr * 3), a: a || [0, 0], b: b || [0, 0], ...o });
  const far = (o) => ({ ...s.horizon(s.m ? 0.9 : 0.86), ...s.tight, lon: focus[0], lat: focus[1], ...o });
  const small = { cy: H * (s.m ? 0.2 : 0.29), cr: cr * (s.m ? 0.6 : 0.72) }; // neben der Faktenliste rücken die Zellen nach oben

  if (stageOf(l) === 3) {
    return [
      { title: t.yYes, scene: { ...far({ warm: 0.5 }), ...cells(0.95, 0.5) } },
      { title: t.foundTitle, text: t.yFound, scene: { ...far({ warm: 1 }), ...cells(0.5, 1) }, last: t.yOpen },
    ];
  }
  const rows = l.aboutMe ? factRows(l.aboutMe.card, l.aboutMe.checks) : factRows({ ...entry.claim, place: entry.claim.place?.label }, l.myCard);
  return [
    { title: t.y1a, text: t.y1b, scene: far({ spin: 6, pts: pulseData.cells }) },
    { title: l.aboutMe ? t.y2a : t.y2c, text: l.aboutMe ? t.y2b : t.y2d, scene: port({ lon: (b || focus)[0], lat: (b || focus)[1] - 4, bS: b ? 1 : 0 }) },
    l.myCard && a && entry.claim.place.label && { title: t.y3, text: entry.claim.place.label, scene: port({ lon: focus[0], lat: focus[1] - 4, aS: 1, bS: b ? 1 : 0, arc: b ? 1 : 0 }) },
    { title: l.aboutMe ? t.y4in : t.y4out, facts: rows.slice(0, s.m ? 5 : 6), scene: { ...far({ warm: 0.15 }), ...cells(1.5, 0.15), ...small } },
    { title: titleOf(l), text: t.y5, scene: { ...far({ warm: 0.5 }), ...cells(0.95, 0.5) }, last: t.yGo },
  ].filter(Boolean);
}

let story = null;
function playStory(l, entry, done) {
  localStorage.setItem(STORY_KEY, JSON.stringify({ ...storySeen(), [storyId(l)]: stageOf(l) === 3 ? 3 : 1 }));
  story = { l, entry, done, i: 0, timer: 0, slides: storySlides(l, entry) };
  main.dataset.view = 'story';
  scrollTo(0, 0);
  main.innerHTML = `
    <section class="story" aria-roledescription="${esc(t.yRole)}">
      <div class="story-bars" aria-hidden="true"></div>
      <button type="button" class="textlink story-skip" data-story="skip">${esc(t.ySkip)}</button>
      <div class="story-text" aria-live="polite"></div>
      <div class="story-nav">
        <button type="button" class="btn-line" data-story="prev">${esc(t.back)}</button>
        <button type="button" class="btn" data-story="next"></button>
      </div>
    </section>`;
  showSlide();
  $('[data-story=next]', main).focus({ preventScroll: true });
}

function showSlide() {
  const { slides, i } = story, sl = slides[i];
  const auto = !sl.last && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('.story', main).setAttribute('aria-label', t.yOf(i + 1, slides.length));
  $('.story', main).classList.toggle('has-facts', !!sl.facts);
  $('.story-bars', main).innerHTML = slides.map((x, k) => `<span class="${k < i || (k === i && !auto) ? 'done' : k === i ? `run${x.facts ? ' long' : ''}` : ''}"></span>`).join('');
  $('.story-text', main).innerHTML = `<h1 class="${sl.facts ? 'title' : 'say'}">${esc(sl.title)}</h1>
    ${sl.text ? `<p class="lede">${esc(sl.text)}</p>` : ''}
    ${sl.facts ? `<ul class="story-facts">${sl.facts.map(([k, v, o]) => `<li><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="s ${o}">${esc(OUT()[o])}</span></li>`).join('')}</ul>` : ''}`;
  $('[data-story=prev]', main).hidden = i === 0;
  $('[data-story=next]', main).textContent = sl.last || t.next;
  field.flood(); // jedes Bild kommt aus der Farbe, wie in Wrapped
  scene(sl.scene);
  clearTimeout(story.timer);
  if (auto) story.timer = setTimeout(() => stepStory(1), sl.facts ? 8000 : 4800);
}

function stepStory(d) {
  if (!story) return;
  const i = story.i + d;
  if (i < 0) return;
  if (i >= story.slides.length) return endStory();
  story.i = i;
  showSlide();
}

function endStory(render = true) {
  if (!story) return;
  clearTimeout(story.timer);
  const { done } = story;
  story = null;
  if (render) { updateChrome(); done(); }
}

document.addEventListener('keydown', (e) => {
  if (!story) return;
  const onControl = e.target.closest?.('button, a, input'); // Knöpfe reagieren selbst auf Enter und Leertaste
  if (e.key === 'ArrowRight' || (!onControl && (e.key === ' ' || e.key === 'Enter'))) { e.preventDefault(); stepStory(1); }
  else if (e.key === 'ArrowLeft') stepStory(-1);
  else if (e.key === 'Escape') endStory();
});
