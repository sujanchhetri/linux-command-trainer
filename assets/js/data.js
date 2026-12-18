/** Typed access to the data the Rust builder embeds in the page, plus small shared helpers. */
let cached = null;
export function data() {
    if (cached)
        return cached;
    const el = document.getElementById('lct-data');
    cached = JSON.parse(el?.textContent ?? '{"scenarios":[],"commands":[]}');
    return cached;
}
export function cmdById(id) {
    return data().commands.find((c) => c.id === id);
}
/** localStorage that never throws (private mode, blocked storage, previews). */
export const store = {
    get(key, fallback) {
        try {
            const raw = window.localStorage.getItem(key);
            return raw === null ? fallback : JSON.parse(raw);
        }
        catch {
            return fallback;
        }
    },
    set(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        }
        catch {
            /* storage unavailable: progress just won't persist */
        }
    },
};
let toastTimer = 0;
export function toast(msg) {
    const el = document.querySelector('.toast');
    if (!el)
        return;
    el.textContent = msg;
    el.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('show'), 2200);
}
export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    }
    catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        }
        catch {
            ok = false;
        }
        ta.remove();
        return ok;
    }
}
export function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
