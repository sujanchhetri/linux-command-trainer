/** Quiz: multiple choice or type-the-command, with a streak counter saved in localStorage. */
import { data, shuffle, store } from './data.js';
import { grade } from './match.js';
import { confetti } from './confetti.js';
import { runById } from './terminal.js';
const BEST = 'lct-best-streak-v1';
const MODE = 'lct-quiz-mode-v1';
let mode = store.get(MODE, 'choice') === 'type' ? 'type' : 'choice';
let scope = 'all';
let deck = [];
let q = null;
let answered = false;
let streak = 0;
let best = store.get(BEST, 0);
let right = 0;
let asked = 0;
const $ = (id) => document.getElementById(id);
function pool() {
    const all = data().commands;
    return scope === 'all' ? all : all.filter((c) => c.s === scope);
}
function stat(id, value, bump = false) {
    const el = $(id);
    const b = el?.querySelector('b');
    if (!el || !b)
        return;
    b.textContent = value;
    if (bump) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
    }
}
function paintStats(bump = false) {
    stat('qs-streak', String(streak), bump);
    $('qs-streak')?.classList.toggle('hot', streak >= 5);
    stat('qs-best', String(best));
    stat('qs-score', `${right}/${asked}`);
}
function distractors(c) {
    const all = data().commands.filter((x) => x.id !== c.id && x.name !== c.name);
    const same = shuffle(all.filter((x) => x.s === c.s));
    const other = shuffle(all.filter((x) => x.s !== c.s));
    const picks = [];
    for (const x of [...same.slice(0, 2), ...other]) {
        if (picks.length === 3)
            break;
        if (!picks.some((p) => p.name === x.name))
            picks.push(x);
    }
    return picks;
}
function next() {
    if (!deck.length)
        deck = shuffle(pool());
    q = deck.pop() ?? null;
    answered = false;
    const fb = $('qfb');
    if (fb) {
        fb.textContent = '';
        fb.className = 'qfb';
    }
    const num = $('qnum');
    if (num)
        num.textContent = `Question ${asked + 1}${scope === 'all' ? '' : ` · ${data().scenarios.find((s) => s.id === scope)?.title ?? ''}`}`;
    const text = $('qtext');
    if (text && q)
        text.textContent = `Which command ${q.task}?`;
    const opts = $('qopts');
    const form = $('qform');
    const input = $('qin');
    if (!q || !opts || !form || !input)
        return;
    opts.textContent = '';
    opts.hidden = mode !== 'choice';
    form.hidden = mode !== 'type';
    if (mode === 'choice') {
        const choices = shuffle([q, ...distractors(q)]);
        choices.forEach((c, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'qopt';
            b.dataset.id = c.id;
            const k = document.createElement('kbd');
            k.textContent = String(i + 1);
            const code = document.createElement('code');
            code.textContent = c.ex;
            b.append(k, code);
            opts.append(b);
        });
    }
    else {
        input.value = '';
        input.disabled = false;
        if (document.activeElement && document.getElementById('quiz')?.contains(document.activeElement))
            input.focus();
    }
}
function feedback(kind, html) {
    const fb = $('qfb');
    if (!fb)
        return;
    fb.className = `qfb ${kind}`;
    fb.textContent = '';
    for (const part of html) {
        if (typeof part === 'string') {
            fb.append(part);
        }
        else {
            const c = document.createElement('code');
            c.textContent = part[0];
            fb.append(c);
        }
    }
}
function score(ok) {
    answered = true;
    asked++;
    if (ok && q) {
        right++;
        streak++;
        if (streak > best) {
            best = streak;
            store.set(BEST, best);
        }
        if (streak > 0 && streak % 10 === 0)
            confetti(0.5, 0.3, 120);
        runById(q.id);
    }
    else {
        streak = 0;
    }
    paintStats(ok);
    $('qnext')?.focus({ preventScroll: true });
}
function choose(id) {
    if (answered || !q)
        return;
    const ok = id === q.id;
    document.querySelectorAll('.qopt').forEach((b) => {
        b.disabled = true;
        if (b.dataset.id === q?.id)
            b.classList.add('right');
        else if (b.dataset.id === id)
            b.classList.add('wrong');
    });
    if (ok)
        feedback('ok', ['✓ Correct. ', [q.name], ` ${q.task}.`]);
    else
        feedback('no', ['✗ Not quite. The answer is ', [q.ex], '.']);
    score(ok);
}
function submitTyped() {
    const input = $('qin');
    if (!q || !input)
        return;
    if (answered) {
        next();
        return;
    }
    const v = input.value;
    if (!v.trim())
        return;
    const verdict = grade(v, [q.ex, ...q.ans]);
    if (verdict === 'right') {
        feedback('ok', ['✓ Correct. Example: ', [q.ex]]);
        score(true);
    }
    else if (verdict === 'flags') {
        feedback('close', ['≈ Right command, different flags. Try again, or press Next. One answer: ', [q.ex]]);
        return;
    }
    else if (verdict === 'typo') {
        feedback('close', ['≈ Looks like a typo in the command name. Check the spelling and try again.']);
        return;
    }
    else {
        feedback('no', ['✗ Not this one. Answer: ', [q.ex]]);
        score(false);
    }
    input.disabled = true;
}
function setMode(m) {
    mode = m;
    store.set(MODE, m);
    document.querySelectorAll('[data-qmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.qmode === m)));
    next();
}
export function initQuiz() {
    document.querySelectorAll('[data-qmode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.qmode === 'type' ? 'type' : 'choice')));
    document.querySelectorAll('[data-qmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.qmode === mode)));
    $('qopts')?.addEventListener('click', (e) => {
        const b = e.target.closest('.qopt');
        if (b?.dataset.id)
            choose(b.dataset.id);
    });
    $('qform')?.addEventListener('submit', (e) => {
        e.preventDefault();
        submitTyped();
    });
    $('qnext')?.addEventListener('click', () => {
        if (!answered && q) {
            asked++;
            streak = 0;
            paintStats();
        }
        next();
    });
    $('qscope')?.addEventListener('change', (e) => {
        scope = e.target.value;
        deck = [];
        next();
    });
    document.addEventListener('keydown', (e) => {
        const quiz = document.getElementById('quiz');
        if (!quiz || quiz.hidden || e.metaKey || e.ctrlKey || e.altKey)
            return;
        const typing = e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT';
        if (mode === 'choice' && !typing && /^[1-4]$/.test(e.key)) {
            const b = document.querySelectorAll('.qopt')[Number(e.key) - 1];
            if (b?.dataset.id)
                choose(b.dataset.id);
        }
        else if (answered && !typing && (e.key === 'n' || e.key === 'N' || (e.key === 'Enter' && e.target.id !== 'qnext'))) {
            e.preventDefault();
            next();
        }
    });
    paintStats();
    next();
}
