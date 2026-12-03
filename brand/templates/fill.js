// Fills a template from its URL: ?place=Lima,%20Peru&age=29&chapter=twin
// Every element with data-slot="key" gets the value of ?key=. Unknown keys are ignored, text only (no HTML).
const q = new URLSearchParams(location.search);
for (const el of document.querySelectorAll('[data-slot]')) if (q.has(el.dataset.slot)) el.textContent = q.get(el.dataset.slot);
if (/^(you|twin|proof|match)$/.test(q.get('chapter'))) document.body.className = document.body.className.replace(/\bch-\w+/, '') + ' ch-' + q.get('chapter');
