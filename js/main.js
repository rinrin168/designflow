import { $, $$, drawOnView, textWidthGuides } from './guides.js';
import { cloneParts, workspace, decisions, closeup, gaps, steps } from './review.js';
import { contrastCheck } from './check.js';
import { openImage, dropTarget } from './picker.js';
import { leave, collect } from './handoff.js';

cloneParts();
decisions();
workspace();
closeup();
gaps();
steps();
textWidthGuides();
contrastCheck();

drawOnView($$('.hero-title, .workspace, .gap-study, .closeup'), el => {
  // After the opening sequence, later selections redraw without the long delays.
  if (el.matches('.workspace')) setTimeout(() => el.classList.add('settled'), 1800);
});

// The hero takes a screenshot straight to the review page.
const startFile = $('#start-file'), startError = $('#start-error');
async function begin(file) {
  if (!file) return;
  startError.hidden = true;
  try { (await openImage(file)).close(); }
  catch (e) { startError.textContent = e.message; startError.hidden = false; return; }
  // Without storage the review page still opens, and asks for the file again.
  await leave(file).catch(() => {});
  location.href = 'review.html';
}
startFile.addEventListener('change', () => { begin(startFile.files[0]); startFile.value = ''; });
dropTarget($('[data-start]'), $('[data-start-drop]'), begin);
collect(); // clears a screenshot that never reached the review page

$('[data-print]').addEventListener('click', () => window.print());
// The printed file is named after the report, not the website.
const siteTitle = document.title;
addEventListener('beforeprint', () => { document.title = 'DesignFlow sample report, checkout page'; });
addEventListener('afterprint', () => { document.title = siteTitle; });

// Past the hero the navigation gains a surface. Its button fills only while no other primary button is in view.
const nav = $('[data-nav]'), inView = new Map();
const watch = new IntersectionObserver(entries => {
  entries.forEach(e => inView.set(e.target, e.isIntersecting));
  nav.classList.toggle('settled', !inView.get($('.hero-head')));
  nav.classList.toggle('calling', ![...inView.values()].some(Boolean));
}, { rootMargin: '-76px 0px 0px' });
[$('.hero-head'), $('#check')].forEach(el => watch.observe(el));

const toggle = $('.nav-toggle'), menu = $('#nav-links');
const setMenu = open => {
  menu.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
  toggle.textContent = open ? 'Close' : 'Menu';
};
toggle.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); toggle.focus(); }
});
