import { useMemo } from 'react';
import { SITE_NAMES, searchesFor } from '../client/elsewhere.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { useApp } from './app-context.ts';

/**
 * "Where else your twin may have posted": ordinary searches on other sites, with the words of the card. They are built here
 * and are plain links, so nothing is sent to us, nothing is requested from those sites until a tap, and the page says so.
 * `noreferrer` keeps this address (and with it the hash around it) from reaching them, `noopener` the page from them.
 */
export function Elsewhere({ claim }: { claim: PosterClaim }) {
  const { t } = useApp();
  const { sites, city } = useMemo(() => searchesFor(claim), [claim]);
  if (sites.length === 0 && !city) return null;
  return (
    <section className="elsewhere" aria-labelledby="where-h" data-elsewhere>
      <h2 className="say part-title" id="where-h">{t.elsewhere.title}</h2>
      <p className="hint">{t.elsewhere.hint}</p>
      <div className="row nets">
        {sites.map(({ site, url }) => (
          // "Search Reddit", not "Reddit": the share links above already name the same sites, and these do something else.
          <a key={site} className="btn-line" data-search={site} href={url} target="_blank" rel="noreferrer noopener">{t.elsewhere.search(SITE_NAMES[site])}</a>
        ))}
        {city && <a className="btn-line" data-search="communities" href={city.url} target="_blank" rel="noreferrer noopener">{t.elsewhere.communities(city.name)}</a>}
      </div>
    </section>
  );
}
