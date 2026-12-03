import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { MouseEvent } from 'react';
import { monthName } from '../client/cards.ts';
import { go } from '../client/hash-route.ts';
import { placeLabel } from '../client/places.ts';
import { HOME_SHOTS, REEL, meetAt, reelPosition } from '../client/scenes.ts';
import type { PulseCell } from '../domain/types.ts';
import { AUTHOR_URL } from '../domain/locales.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion, usePlaces } from './hooks.ts';

const NO_CELLS: readonly PulseCell[] = [];
// Only the very first picture after loading the page opens out of the colour.
let opened = false;

function Card({ rows }: { rows: [label: string, value: string][] }) {
  return <dl className="wcard">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

/** The home page: a Wrapped story to scroll through, seven pictures on a fixed stage. */
export function HomeReel() {
  const { t, locale, stage, layout, pulse, pulseNew } = useApp();
  const index = usePlaces();
  const reelRef = useRef<HTMLElement>(null), stageRef = useRef<HTMLDivElement>(null);
  const [act, setAct] = useState(0);
  const cells = pulse?.cells ?? NO_CELLS, waiting = pulse?.entries ?? 0;

  useEffect(() => {
    let shot = -1, open: [number, number] = [0, 0];
    const update = (force = false): void => {
      const reel = reelRef.current, el = stageRef.current;
      if (!reel || !el) return;
      const s = stage.shots();
      const at = reelPosition(reel.getBoundingClientRect().top, s.H, prefersReducedMotion());
      const name = REEL[at.act] ?? 'intro';
      if (at.act !== shot || force) {
        shot = at.act;
        setAct(at.act);
        const target = HOME_SHOTS[name](s, at.f);
        open = [target.orx ?? 0, target.ory ?? 0];
        stage.show({ ...target, spin: name === 'intro' || name === 'now' ? 2.4 : 0, pts: name === 'now' ? cells : [] });
      }
      // At the boundary between two pictures the opening is almost shut and the text is gone.
      el.style.setProperty('--k', at.k.toFixed(3));
      stage.field.set({ orx: open[0] * (0.08 + 0.92 * at.k), ory: open[1] * (0.08 + 0.92 * at.k), ...(name === 'meet' ? meetAt(at.f) : {}) });
    };
    if (!opened) {
      opened = true;
      stage.show({ ...HOME_SHOTS.intro(stage.shots(), 0.5), orx: 20, ory: 20 }, { snap: true });
    }
    update(true);
    const onScroll = (): void => update();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, [stage, layout, cells]);

  // The colour closes over the picture, then the form opens.
  const start = (e: MouseEvent<HTMLAnchorElement>): void => {
    if (!stage.field.ok || prefersReducedMotion()) return;
    e.preventDefault();
    stage.field.set({ orx: 0, ory: 0 });
    setTimeout(() => go('#/add'), 480);
  };
  const startButton = <a className="btn" href="#/add" data-go onClick={start}>{t.start}</a>;
  const barcelona = index.resolve('Barcelona', 'ES');

  return (
    <section className="reel" data-how ref={reelRef}>
      <div className="reel-stage" data-act={act} ref={stageRef}>
        <div className="scene">
          <h1 className="say">{t.r1}</h1><p className="sub">{t.r1s}</p>
          <div className="go">
            {startButton}
            <Link className="textlink" href="/audio-twin-card-checklist/" locale={locale}>{t.cardHelp}</Link>
            <Link className="textlink" href="/audio-twin-not-showing/" locale={locale}>{t.missingTwinHelp}</Link>
            <a className="textlink" href="#/key">{t.haveKey}</a>
            <a className="textlink" href="#/compare">{t.cmpNav}</a>
          </div>
        </div>
        <div className="scene top"><h2 className="say">{t.r2}</h2><p className="sub">{t.r2s}</p></div>
        <div className="scene">
          <p className="sub">{t.exNear}</p><h2 className="say">{barcelona ? placeLabel(barcelona, locale) : 'Barcelona'}</h2>
          <Card rows={[[t.age, '33'], [t.sign, t.signs[5] ?? ''], [t.listen, t.listens[3] ?? ''], [t.joined, `${monthName(6, locale)} 2020`]]} />
          <p className="sub">{t.r3s}</p>
        </div>
        <div className="scene low"><h2 className="say">{t.r4}</h2><p className="sub">{t.r4s}</p></div>
        <div className="scene low"><h2 className="say">{t.r5}</h2><p className="sub">{t.r5s}</p></div>
        <div className="scene low"><h2 className="say">{t.r6}</h2><Card rows={[[t.v1k, t.v1], [t.v2k, t.v2], [t.v3k, t.v3], [t.v4k, t.v4]]} /></div>
        <div className="scene">
          <p className="num" id="pulse-n">{waiting}</p><h2 className="say" id="pulse">{t.pulse(waiting)}</h2>
          <p className="sub fresh" id="pulse-new">{pulseNew > 0 ? t.newSince(pulseNew) : ''}</p>
          <div className="go">{startButton}</div>
          <p className="foot"><Link className="textlink" href="/spotify-wrapped-2026/" locale={locale}>Spotify Wrapped 2026</Link> · <Link className="textlink" href="/contact-audio-twin/" locale={locale}>{t.contactGuide}</Link> · <Link className="textlink" href="/audio-twin-match/" locale={locale}>{t.matchGuide}</Link><br /><span className="byline">{t.builtBy} <a className="textlink" href={AUTHOR_URL} aria-label="Abuarchiv on GitHub">Abuarchiv</a>.</span></p>
        </div>
        <p className="next" aria-hidden="true">{t.next} <span>↓</span></p>
      </div>
      {REEL.map((name) => <i className="snap" key={name} />)}
    </section>
  );
}
