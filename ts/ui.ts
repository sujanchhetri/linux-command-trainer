/** Views, search and filters, copy buttons, deep links. */
import { cmdById, copyText, data, toast } from './data.js';
import { isLearned, onProgress } from './progress.js';
import { runById } from './terminal.js';
import { reducedMotion } from './motion.js';

type View = 'learn' | 'quiz' | 'sheet';
const VIEWS: View[] = ['learn', 'quiz', 'sheet'];

const behavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

export function showView(v: View, scroll = true): void {
  for (const name of VIEWS) {
    const panel = document.getElementById(name);
    if (panel) panel.hidden = name !== v;
    document.getElementById(`tab-${name}`)?.setAttribute('aria-selected', String(name === v));
  }
  document.querySelectorAll<HTMLElement>(`#${v} .reveal:not(.in)`).forEach((el) => el.classList.add('in'));
  if (scroll) document.getElementById(v)?.scrollIntoView({ behavior: behavior(), block: 'start' });
}

/* ---------- search & filters ---------- */
let danger = 'all';
let hideLearned = false;

function applyFilters(): void {
  const q = (document.getElementById('q') as HTMLInputElement | null)?.value.trim().toLowerCase() ?? '';
  const words = q.split(/\s+/).filter(Boolean);
  let shown = 0;
  document.querySelectorAll<HTMLElement>('.cmd').forEach((card) => {
    const hay = card.dataset.search ?? '';
    const ok =
      words.every((w) => hay.includes(w)) &&
      (danger === 'all' || card.dataset.danger === danger) &&
      !(hideLearned && isLearned(card.dataset.id ?? ''));
    card.classList.toggle('hide', !ok);
    if (ok) {
      shown++;
      card.classList.add('in');
    }
  });
  document.querySelectorAll<HTMLElement>('.scn').forEach((s) => {
    s.classList.toggle('hide', !s.querySelector('.cmd:not(.hide)'));
  });
  const count = document.getElementById('count');
  if (count) count.textContent = `${shown} of ${data().commands.length} commands`;
  const empty = document.getElementById('empty');
  if (empty) empty.hidden = shown > 0;
}

function initFilters(): void {
  document.getElementById('q')?.addEventListener('input', applyFilters);
  document.querySelectorAll<HTMLButtonElement>('.chip[data-danger]').forEach((b) =>
    b.addEventListener('click', () => {
      danger = b.dataset.danger ?? 'all';
      document.querySelectorAll<HTMLButtonElement>('.chip[data-danger]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      applyFilters();
    }),
  );
  const hl = document.getElementById('hide-learned');
  hl?.addEventListener('click', () => {
    hideLearned = !hideLearned;
    hl.setAttribute('aria-pressed', String(hideLearned));
    applyFilters();
  });
  onProgress(() => {
    if (hideLearned) applyFilters();
  });
}

/* ---------- running commands ---------- */
function bringTerminalIntoView(): void {
  const crt = document.getElementById('crt');
  if (!crt) return;
  // On wide screens the terminal is sticky beside the list; on phones it sits above it.
  if (window.matchMedia('(max-width: 1079px)').matches) {
    const r = crt.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight) crt.scrollIntoView({ behavior: behavior(), block: 'start' });
  }
}

function openCommand(id: string, run: boolean): void {
  const card = document.getElementById(`c-${id}`);
  if (!card || !cmdById(id)) return;
  showView('learn', false);
  card.classList.remove('hide');
  card.closest('.scn')?.classList.remove('hide');
  card.classList.add('in');
  const det = card.querySelector('details');
  if (det) det.open = true;
  card.scrollIntoView({ behavior: behavior(), block: 'center' });
  card.classList.remove('flash');
  void card.offsetWidth;
  card.classList.add('flash');
  if (run) window.setTimeout(() => runById(id), reducedMotion() ? 0 : 450);
}

function handleHash(): void {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('c-')) {
    openCommand(h.slice(2), true);
  } else if (h.startsWith('s-')) {
    showView('learn', false);
    window.setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: behavior(), block: 'start' }), 30);
  } else if (h === 'quiz' || h === 'sheet') {
    showView(h);
  }
}

function initClicks(): void {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const run = t.closest<HTMLButtonElement>('[data-run]');
    if (run?.dataset.run) {
      runById(run.dataset.run);
      bringTerminalIntoView();
      return;
    }
    const copy = t.closest<HTMLButtonElement>('[data-copy]');
    if (copy) {
      void copyText(copy.dataset.copy ?? '').then((ok) => toast(ok ? 'Copied to clipboard' : 'Copy failed: select the text instead'));
      return;
    }
    const perma = t.closest<HTMLAnchorElement>('a.perma');
    if (perma) {
      const url = new URL(perma.getAttribute('href') ?? '', location.href).href;
      void copyText(url).then((ok) => ok && toast('Link copied'));
      return;
    }
    const view = t.closest<HTMLElement>('[data-view]');
    if (view?.dataset.view && (VIEWS as string[]).includes(view.dataset.view)) {
      showView(view.dataset.view as View);
      return;
    }
    const go = t.closest<HTMLElement>('[data-goto]');
    if (go) showView('learn', false);
  });
  window.addEventListener('hashchange', handleHash);
  document.getElementById('print')?.addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => document.getElementById('sheet')?.removeAttribute('hidden'));
  window.addEventListener('afterprint', () => {
    const sel = document.querySelector('.tab[aria-selected="true"]') as HTMLElement | null;
    showView((sel?.dataset.view as View) ?? 'learn', false);
  });
}

export function initUI(): void {
  initFilters();
  initClicks();
  if (location.hash) window.setTimeout(handleHash, 60);
}
