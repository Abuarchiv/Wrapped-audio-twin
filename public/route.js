// Runs before the first paint, as a file: the Content Security Policy forbids inline scripts.
// The server can only send the page's own content (the home page, a guide): everything the app shows lives behind the
// "#", which no server ever sees. For a link into the app (a view, or the key of a card) that content would show first
// and then be swapped out, with a jump. This marks such a link, and the stylesheet keeps the page's content back until
// the app has taken over (Shell.tsx removes the mark). Works with any "#/name": no list of views to keep in step.
(function () {
  var hash = location.hash;
  var view = /^#\/[^/?]/.test(hash);
  // The bare home page of a person with a card is taken to "my search" (Shell.tsx), so it is not the page to show either.
  var home = /^\/(?:[a-z]{2}\/)?(?:you\/)?$/.test(location.pathname) && (hash === '' || hash === '#' || hash === '#/');
  var key = false;
  try { key = Boolean(localStorage.getItem('wat.key')); } catch { /* storage refused: the cookie below still counts */ }
  if (!key) key = /(?:^|;\s*)wat_key=[\w-]{43}(?:;|$)/.test(document.cookie);
  if (view || (home && key)) document.documentElement.setAttribute('data-app', '');
})();
