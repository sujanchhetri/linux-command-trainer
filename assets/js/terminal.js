/** The CRT terminal: types a command character by character, then prints its sample output. */
import { cmdById, data } from './data.js';
import { rand, reducedMotion } from './motion.js';
const PROMPT = 'sujan@trainer:~$ ';
const MAX_RUNS = 8;
let out = null;
let current = null;
let token = 0;
let fast = false;
let cursor = null;
class Cancelled extends Error {
}
function wait(ms, t) {
    return new Promise((resolve, reject) => {
        const done = () => (t === token ? resolve() : reject(new Cancelled()));
        if (fast || ms <= 0) {
            done();
        }
        else {
            window.setTimeout(done, ms);
        }
    });
}
function span(cls, text = '') {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    return s;
}
function stickToBottom() {
    if (out)
        out.scrollTop = out.scrollHeight;
}
function newPrompt() {
    if (!out)
        return;
    cursor?.remove();
    const line = document.createElement('div');
    line.className = 'run';
    line.append(span('pr', PROMPT));
    cursor = span('tcur');
    line.append(cursor);
    out.append(line);
    // Keep the DOM small: drop the oldest runs.
    const runs = out.querySelectorAll('.run');
    for (let i = 0; i < runs.length - MAX_RUNS; i++)
        runs[i].remove();
    stickToBottom();
}
function setNote(c) {
    const note = document.getElementById('tnote');
    const title = document.getElementById('term-title');
    if (title)
        title.textContent = c ? `sujan@trainer: ~ — ${c.name}` : 'sujan@trainer: ~';
    if (!note)
        return;
    if (!c) {
        note.textContent = 'Press ▶ Run on any command to watch it here.';
        return;
    }
    const src = c.sample === 'sandbox' ? '● real output from the build sandbox' : '◌ format from the man page (not runnable in the sandbox)';
    const warn = c.danger === 'destructive' ? ' · ⚠ destructive' : c.danger === 'careful' ? ' · careful' : '';
    note.textContent = src + warn;
}
function markActive(id) {
    document.querySelectorAll('.cmd.active').forEach((el) => el.classList.remove('active'));
    if (id)
        document.getElementById(`c-${id}`)?.classList.add('active');
}
export async function run(c) {
    if (!out)
        return;
    const t = ++token;
    fast = reducedMotion();
    current = c;
    markActive(c.id);
    setNote(c);
    // Reuse the waiting prompt line if there is one.
    let line = cursor?.parentElement ?? null;
    if (!line || line.querySelector('.cm')) {
        newPrompt();
        line = cursor?.parentElement ?? null;
    }
    if (!line || !cursor)
        return;
    const typed = span('cm');
    line.insertBefore(typed, cursor);
    try {
        await wait(220, t);
        for (const ch of c.ex) {
            typed.textContent += ch;
            stickToBottom();
            await wait(ch === ' ' ? rand(40, 90) : rand(18, 55), t);
        }
        await wait(260, t);
    }
    catch (e) {
        if (e instanceof Cancelled) {
            typed.after(span('bad', '^C'));
            return;
        }
        else {
            throw e;
        }
    }
    cursor.remove();
    cursor = null;
    const block = document.createElement('div');
    block.className = c.danger === 'destructive' ? 'o dg' : 'o';
    line.append(block);
    const lines = c.out.split('\n');
    const step = Math.max(8, Math.min(45, 700 / lines.length));
    try {
        for (const l of lines) {
            const isPrompt = l.startsWith('$ ');
            const row = document.createElement('div');
            if (isPrompt) {
                row.append(span('pr', PROMPT), span('cm', l.slice(2)));
            }
            else {
                row.textContent = l === '' ? '\u00a0' : l;
            }
            block.append(row);
            stickToBottom();
            await wait(step, t);
        }
    }
    catch (e) {
        if (!(e instanceof Cancelled))
            throw e;
        if (t !== token) {
            // Superseded: print the rest at once so the history stays complete.
            const shown = block.childElementCount;
            for (const l of lines.slice(shown)) {
                const row = document.createElement('div');
                row.textContent = l || '\u00a0';
                block.append(row);
            }
            return;
        }
    }
    fast = false;
    if (t === token)
        newPrompt();
}
export function skip() {
    fast = true;
}
export function replay() {
    if (current)
        void run(current);
}
export function runById(id) {
    const c = cmdById(id);
    if (c)
        void run(c);
}
export function randomRun() {
    const all = data().commands;
    let c = all[Math.floor(Math.random() * all.length)];
    if (current && all.length > 1 && c.id === current.id)
        c = all[(all.indexOf(c) + 1) % all.length];
    void run(c);
    document.getElementById(`c-${c.id}`)?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
}
export function clear() {
    if (!out)
        return;
    token++;
    out.textContent = '';
    cursor = null;
    current = null;
    markActive(null);
    setNote(null);
    newPrompt();
}
function banner() {
    if (!out)
        return;
    const n = data().commands.length;
    const s = data().scenarios.length;
    const lines = [
        'Linux Command Trainer — tty1',
        `${n} commands · ${s} scenarios loaded`,
        'Tip: ▶ Run types a command out, then prints what it shows.',
        '',
    ];
    const b = document.createElement('div');
    b.className = 'sys';
    for (const l of lines) {
        const row = document.createElement('div');
        row.textContent = l || '\u00a0';
        b.append(row);
    }
    out.append(b);
    newPrompt();
}
export function initTerminal() {
    out = document.getElementById('tout');
    if (!out)
        return;
    banner();
    document.getElementById('t-replay')?.addEventListener('click', replay);
    document.getElementById('t-skip')?.addEventListener('click', skip);
    document.getElementById('t-clear')?.addEventListener('click', clear);
    document.getElementById('t-random')?.addEventListener('click', randomRun);
    out.addEventListener('click', skip);
    // A one-off demo the first time the terminal scrolls into view (unless a deep link already ran something).
    const crt = document.getElementById('crt');
    if (crt && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
                io.disconnect();
                if (!current)
                    runById('df');
            }
        }, { threshold: 0.4 });
        io.observe(crt);
    }
}
