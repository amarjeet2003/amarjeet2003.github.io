// Shared namespace, helpers and event bus used by every module.

export const AS = {
    // ?reduce forces the reduced-motion path on the dev server, for checking it without OS settings
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches || (import.meta.env.DEV && /[?&]reduce\b/.test(location.search)),
    fine: matchMedia('(hover: hover) and (pointer: fine)').matches,
    c: {},
    lenis: null,
};

export const EMAIL = 'amarjeetsingh4333@gmail.com';
export const FONT_MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
export const FONT_DISPLAY = '"Host Grotesk Variable", "Host Grotesk", system-ui, sans-serif';

export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const mmss = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

const bus = {};
AS.on = (e, f) => { (bus[e] = bus[e] || []).push(f); };
AS.emit = (e, d) => { (bus[e] || []).forEach((f) => f(d)); };

const KEYS = ['bg', 'bg-2', 'panel', 'panel-2', 'line', 'line-2', 'ink', 'ink-2', 'muted', 'signal', 'mint', 'amber', 'red', 'cobalt'];
export function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const o = {};
    KEYS.forEach((k) => { o[k.replace('-', '')] = cs.getPropertyValue('--' + k).trim(); });
    return o;
}

AS.go = (target) => {
    const el = typeof target === 'string' ? document.getElementById(target) : target;
    if (!el) return;
    if (AS.lenis) AS.lenis.scrollTo(el, { offset: -72, duration: 1.2 });
    else el.scrollIntoView({ behavior: AS.reduce ? 'auto' : 'smooth', block: 'start' });
};

let toastT;
AS.toast = (msg) => {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2200);
};

AS.copy = (text, msg) => {
    const done = () => AS.toast(msg || 'Copied');
    const fallback = () => {
        const t = document.createElement('textarea');
        t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); done(); } catch (e) { AS.toast(text); }
        t.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
};

window.AS = AS;
