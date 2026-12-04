// Shows the sentence in the visitor's language only (English if there is no match); without script all nine stay visible.
const paragraphs = [...document.querySelectorAll('main p')];
const mine = paragraphs.find((p) => navigator.language.startsWith(p.lang)) ?? paragraphs[0];
for (const p of paragraphs) p.hidden = p !== mine;
