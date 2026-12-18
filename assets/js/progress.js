/** "Learned" ticks per command, progress rings per scenario, saved in localStorage. */
import { data, store, toast } from './data.js';
import { confetti } from './confetti.js';
const KEY = 'lct-learned-v1';
let learned = new Set(store.get(KEY, []));
const listeners = [];
export const isLearned = (id) => learned.has(id);
export const onProgress = (fn) => {
    listeners.push(fn);
};
function scenarioDone(sid) {
    const cmds = data().commands.filter((c) => c.s === sid);
    return [cmds.filter((c) => learned.has(c.id)).length, cmds.length];
}
function paint() {
    const all = data().commands;
    // Drop ids that no longer exist in the data.
    learned = new Set([...learned].filter((id) => all.some((c) => c.id === id)));
    for (const c of all) {
        const card = document.getElementById(`c-${c.id}`);
        const on = learned.has(c.id);
        card?.classList.toggle('learned', on);
        const btn = card?.querySelector('.learn');
        if (btn) {
            btn.setAttribute('aria-pressed', String(on));
            const lt = btn.querySelector('.lt');
            if (lt)
                lt.textContent = on ? 'Learned' : 'Mark learned';
        }
    }
    for (const s of data().scenarios) {
        const [done, n] = scenarioDone(s.id);
        const pct = n ? Math.round((done / n) * 100) : 0;
        document.querySelectorAll(`[data-scn="${s.id}"]`).forEach((el) => {
            if (el.classList.contains('scard')) {
                el.style.setProperty('--pct', String(pct));
                el.classList.toggle('complete', done === n);
            }
            if (el.classList.contains('scard') || el.classList.contains('scn')) {
                const d = el.querySelector('.done');
                if (d)
                    d.textContent = String(done);
            }
        });
    }
    const ov = document.querySelector('.overall');
    const pct = all.length ? Math.round((learned.size / all.length) * 100) : 0;
    ov?.style.setProperty('--pct', String(pct));
    const n = document.getElementById('ov-n');
    if (n)
        n.textContent = String(learned.size);
    listeners.forEach((fn) => fn());
}
export function setLearned(id, on, origin) {
    const c = data().commands.find((x) => x.id === id);
    if (!c)
        return;
    const [before, n] = scenarioDone(c.s);
    if (on)
        learned.add(id);
    else
        learned.delete(id);
    store.set(KEY, [...learned]);
    paint();
    const [after] = scenarioDone(c.s);
    if (on && before < n && after === n) {
        const r = origin?.getBoundingClientRect();
        const x = r ? (r.left + r.width / 2) / window.innerWidth : 0.5;
        const y = r ? (r.top + r.height / 2) / window.innerHeight : 0.4;
        confetti(x, y, 160);
        const title = data().scenarios.find((s) => s.id === c.s)?.title ?? 'Scenario';
        toast(`✓ Scenario complete: ${title}`);
    }
}
export function initProgress() {
    paint();
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-learn]');
        if (!btn)
            return;
        const id = btn.dataset.learn ?? '';
        setLearned(id, !learned.has(id), btn);
    });
    // Stay in sync with other tabs.
    window.addEventListener('storage', (e) => {
        if (e.key === KEY) {
            learned = new Set(store.get(KEY, []));
            paint();
        }
    });
}
