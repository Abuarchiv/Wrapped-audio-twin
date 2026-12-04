/** The site's mark: the eight cells in iridescent chrome, rendered from the stage shader (public/brand/mark.png). */
export function Mark() {
  // eslint-disable-next-line @next/next/no-img-element -- a 12 KB file drawn at 30 × 25 px: nothing for next/image to optimise
  return <img src="/brand/mark.png" width="30" height="25" alt="" aria-hidden="true" decoding="async" />;
}
