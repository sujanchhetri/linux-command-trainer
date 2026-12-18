/** Entrance reveals, counters, scroll progress, the hero boot log and pointer glow. */
import { data } from './data.js';
import { finePointer, reducedMotion } from './motion.js';
function reveals() {
    const els = document.querySelectorAll('.reveal');
    if (reducedMotion() || !('IntersectionObserver' in window)) {
        els.forEach((el) => el.classList.add('in'));
        return;
    }
    const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
            if (e.isIntersecting) {
                e.target.classList.add('in');
                io.unobserve(e.target);
            }
        }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    els.forEach((el) => io.observe(el));
}
function counters() {
    const els = document.querySelectorAll('[data-count]');
    if (reducedMotion())
        return;
    els.forEach((el) => {
        const target = Number(el.dataset.count ?? '0');
        const start = performance.now() + 300;
        const dur = 1300;
        el.textContent = '0';
        const tick = (now) => {
            const p = Math.min(1, Math.max(0, (now - start) / dur));
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = String(Math.round(target * eased));
            if (p < 1)
                requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
}
function scrollMotion() {
    const bar = document.querySelector('.scrollbar');
    const root = document.documentElement;
    let ticking = false;
    const update = () => {
        ticking = false;
        const max = root.scrollHeight - window.innerHeight;
        bar?.style.setProperty('--p', String(max > 0 ? window.scrollY / max : 0));
        if (!reducedMotion())
            root.style.setProperty('--sy', String(Math.round(window.scrollY)));
    };
    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(update);
        }
    }, { passive: true });
    update();
}
function bootLog() {
    const box = document.getElementById('bootlog');
    if (!box)
        return;
    const lines = [['sys', '[ 0.000] booting trainer…']];
    for (const s of data().scenarios) {
        lines.push(['ok', `[  OK  ] ${s.title} · ${s.n}`]);
    }
    const risky = data().commands.filter((c) => c.danger === 'destructive').length;
    lines.push(['wn', `[ WARN ] ${risky} destructive: read warnings`]);
    lines.push(['ok', '[  OK  ] Reached target: ready.']);
    lines.push(['sys', 'login: _']);
    const ps = lines.map(([cls, text]) => {
        const p = document.createElement('p');
        p.className = cls;
        p.textContent = text;
        box.append(p);
        return p;
    });
    if (reducedMotion()) {
        ps.forEach((p) => p.classList.add('on'));
        return;
    }
    ps.forEach((p, i) => window.setTimeout(() => p.classList.add('on'), 350 + i * 140));
}
function pointerGlow() {
    if (!finePointer() || reducedMotion())
        return;
    document.querySelectorAll('.scard').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            el.style.setProperty('--mx', `${e.clientX - r.left}px`);
            el.style.setProperty('--my', `${e.clientY - r.top}px`);
        });
    });
}
export function initEffects() {
    reveals();
    counters();
    scrollMotion();
    bootLog();
    pointerGlow();
}
