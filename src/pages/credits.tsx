import type { GetStaticProps } from 'next';
import Head from 'next/head';
import { GuideArticle } from '../components/GuideArticle.tsx';
import { DEFAULT_LOCALE } from '../domain/locales.ts';

// The licences of what the site is built with. English only; the legal notice of every language links here.
const CREDITS = `<h1 class="title">Licences</h1>
<ul>
  <li>Place names and coordinates: <a class="textlink" href="https://www.geonames.org/">GeoNames</a>, <a class="textlink" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The app transforms the source files into a compact list and groups the entries by initial letter.</li>
  <li>Continental outlines: <a class="textlink" href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>, public domain.</li>
  <li>Fonts: <a class="textlink" href="/fonts/OFL.txt">Anybody</a> and <a class="textlink" href="/fonts/OFL-Figtree.txt">Figtree</a>, SIL Open Font License.</li>
  <li>Heat looks of the background (arcs, ribbons, rainbow): <a class="textlink" href="https://ittybitty.dev/shaders/wrap">Wrap by Blake Cyze</a>, <a class="textlink" href="/vendor/wrap/LICENSE.txt">MIT License</a>.</li>
  <li>On-device text recognition: <a class="textlink" href="/vendor/tesseract/LICENSE-tesseract.js.md">Tesseract.js</a>, Apache License 2.0.</li>
  <li>This site’s own code: <a class="textlink" href="https://github.com/Abuarchiv/Wrapped-audio-twin">Wrapped Audio Twin on GitHub</a>, Apache License 2.0.</li>
</ul>
<p class="row"><a class="textlink" href="/">Wrapped Audio Twin</a></p>`;

export const getStaticProps: GetStaticProps = ({ locale }) => (locale === DEFAULT_LOCALE ? { props: {} } : { notFound: true });

export default function Credits() {
  return (
    <>
      <Head>
        <title>Licences | Wrapped Audio Twin</title>
        <meta name="robots" content="noindex,follow" />
      </Head>
      <GuideArticle html={CREDITS} className="" />
    </>
  );
}
