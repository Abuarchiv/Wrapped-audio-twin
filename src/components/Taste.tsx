import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../client/api.ts';
import { tasteCut, tasteLink, tasteList, tasteOverlap } from '../client/compare.ts';
import { loadDraft } from '../client/draft.ts';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { useCopy, useTitleFocus } from './hooks.ts';

const lines = (text: string): string[] => text.split('\n');

/**
 * The artists this device already knows for its owner: what is being typed in this tab, else the saved card. They only
 * fill in the box; whatever ends up there is the person's to change, and nothing leaves the device unless they send a link.
 * `undefined` while the saved card is still being looked up.
 */
function useDeviceArtists(): string[] | undefined {
  const { sessionKey } = useApp();
  const [draft] = useState(() => tasteList(lines(loadDraft().self.artists)));
  const [saved, setSaved] = useState<string[] | undefined>(undefined);
  const needSaved = draft.length === 0 && !!sessionKey;
  useEffect(() => {
    if (!needSaved) return;
    let live = true;
    void api.me().then(({ entry }) => entry.self.artists, () => []).then((names) => { if (live) setSaved(tasteList(names)); });
    return () => { live = false; };
  }, [needSaved]);
  return draft.length ? draft : needSaved ? saved : [];
}

/** One box of artists, one per line. It starts with what the device knows, until the person types. */
function useArtistBox(): { text: string; onType(value: string): void; fromDevice: boolean } {
  const device = useDeviceArtists();
  const [typed, setTyped] = useState<string | null>(null);
  return { text: typed ?? (device ?? []).join('\n'), onType: setTyped, fromDevice: typed === null && (device?.length ?? 0) > 0 };
}

/**
 * "How alike do we listen?", the sending side: the person types their top artists and gets a link that carries those
 * names and nothing else, behind the "#", so no server sees it. The friend opens it on the private comparison.
 */
export function TasteSend() {
  const { t } = useApp();
  const box = useArtistBox();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const titleRef = useTitleFocus();
  const artists = tasteList(lines(box.text));
  // The box says "up to ten", but a longer list, a name that looks like a link and a very long name do not travel whole: say so.
  const cut = tasteCut(lines(box.text));
  const link = artists.length ? tasteLink(location.origin, artists) : '';
  const share = async (): Promise<void> => {
    if (!link) { setStatus(t.tasteNone); return; }
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ text: t.tasteMsg, url: link }); return; }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // closing the share sheet is not a failure
    }
    await copy(`${t.tasteMsg} ${link}`);
  };
  return (
    <section className="flow solo compare" aria-labelledby="taste-title">
      <Emblem shape="pair" story="you" />
      <h1 className="title" id="taste-title" tabIndex={-1} ref={titleRef}>{t.tasteTitle}</h1>
      <p className="quiet">{t.tasteSendText}</p>
      <section className="panel sheet" aria-labelledby="taste-mine">
        <h2 id="taste-mine">{t.myArtists}</h2>
        <div className="field wide">
          <label htmlFor="taste-in">{t.tasteLabel}</label>
          <textarea className="input" id="taste-in" data-taste-in rows={6} autoComplete="off" spellCheck={false} value={box.text} onChange={(e) => { box.onType(e.target.value); setStatus(''); }} />
        </div>
        {box.fromDevice && <p className="hint" data-taste-device>{t.tasteFromCard}</p>}
        {cut && <p className="hint" data-taste-cut>{t.tasteCut}</p>}
        <div className="row">
          <button type="button" className="btn" data-taste-share onClick={() => void share()}>{t.tasteSend}</button>
          <button type="button" className="btn-line" data-taste-copy disabled={!link} onClick={() => void copy(link)}>{t.cmpCopy}</button>
        </div>
        <p className="status-live" aria-live="polite" data-taste-status>{status}</p>
      </section>
    </section>
  );
}

/**
 * "How alike do we listen?", the receiving side: a friend's top artists came in a link and stay in this tab. The person
 * gives their own (or uses the ones this device knows) and the overlap is worked out here. Nothing is sent or stored.
 */
export function TasteReply({ theirs, onClear }: { theirs: readonly string[]; onClear(): void }) {
  const { t } = useApp();
  const device = useDeviceArtists();
  const [typed, setTyped] = useState<string | null>(null);
  const [given, setGiven] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const titleRef = useTitleFocus();
  // What the device knows counts as given as soon as it is there: the person arrived with a card, so the answer is the first thing they see.
  const own = given ?? (typed === null && device && device.length ? device : null);
  const text = typed ?? (device ?? []).join('\n');
  const result = own ? tasteOverlap(own, theirs) : null;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const list = tasteList(lines(text));
    if (!list.length) { setError(t.tasteNone); return; }
    setError('');
    setGiven(list);
  };
  return (
    <section className="flow solo compare" aria-labelledby="taste-title">
      <Emblem shape="pair" story={result && result.shared.length ? 'twin' : 'you'} />
      <h1 className="title" id="taste-title" tabIndex={-1} ref={titleRef}>{t.tasteTitle}</h1>
      <p className="quiet">{t.tasteInText}</p>
      {result && (
        <div className="callout cmp-verdict" data-taste-result>
          <p><b>{t.tasteScore(result.percent)}</b></p>
          {result.shared.length ? <p>{t.tasteShared}<br /><b data-taste-shared>{result.shared.join(', ')}</b></p> : <p>{t.tasteNoShared}</p>}
          <p className="hint">{t.tasteBasis}</p>
        </div>
      )}
      {result && <p className="quiet" data-taste-twin><a className="textlink" href="#/add">{t.tasteTwin}</a></p>}
      <section className="panel sheet" aria-labelledby="taste-mine">
        <h2 id="taste-mine">{t.myArtists}</h2>
        <form className="form" noValidate data-taste-form onSubmit={submit}>
          <div className="field wide">
            <label htmlFor="taste-in">{t.tasteLabel}</label>
            <textarea className="input" id="taste-in" data-taste-in rows={6} autoComplete="off" spellCheck={false} value={text} onChange={(e) => { setTyped(e.target.value); setError(''); }} />
          </div>
          {typed === null && (device?.length ?? 0) > 0 && <p className="hint" data-taste-device>{t.tasteFromCard}</p>}
          {tasteCut(lines(text)) && <p className="hint" data-taste-cut>{t.tasteCut}</p>}
          <p className="error" role="alert">{error}</p>
          <div className="flow-nav"><span /><button className="btn" type="submit">{t.cmpOpen}</button></div>
        </form>
      </section>
      <section className="panel sheet" aria-labelledby="taste-theirs">
        <h2 id="taste-theirs">{t.tasteTheirs}</h2>
        <p className="quiet" data-taste-theirs>{theirs.join(', ')}</p>
        <div className="row"><button type="button" className="btn-line" data-taste-clear onClick={onClear}>{t.tasteClear}</button></div>
      </section>
    </section>
  );
}
