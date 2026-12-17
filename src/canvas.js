// Canvas helpers: DPR-aware surfaces, one shared visibility-gated rAF loop, sparklines.
import { AS } from './as.js';

export class Surface {
    constructor(canvas, onFit) {
        this.cv = canvas;
        this.ctx = canvas.getContext('2d');
        this.w = 0; this.h = 0; this.dpr = 1;
        this.onFit = onFit;
        this.fit();
        if ('ResizeObserver' in window) new ResizeObserver(() => this.fit()).observe(canvas);
        else addEventListener('resize', () => this.fit());
    }
    fit() {
        const r = this.cv.getBoundingClientRect();
        const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (w === this.w && h === this.h && dpr === this.dpr) return;
        this.w = w; this.h = h; this.dpr = dpr;
        this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (this.onFit) this.onFit(this);
    }
    clear() { this.ctx.clearRect(0, 0, this.w, this.h); }
}

// One rAF for every canvas. Each job runs only while its element is on screen.
const jobs = [];
let raf = 0, last = 0;
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    es.forEach((e) => jobs.forEach((j) => { if (j.el === e.target) j.vis = e.isIntersecting; }));
    kick();
}, { rootMargin: '120px 0px' }) : null;

function frame(t) {
    raf = 0;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
    last = t;
    let any = false;
    for (const j of jobs) if (j.vis) { any = true; j.fn(dt, t); }
    if (any && !document.hidden) raf = requestAnimationFrame(frame);
    else last = 0;
}
function kick() { if (!raf && !document.hidden && jobs.some((j) => j.vis)) raf = requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', kick);

export function loop(el, fn) {
    const j = { el, fn, vis: !io };
    jobs.push(j);
    if (io) io.observe(el);
    kick();
    return j;
}
AS.loopVisible = (el) => jobs.some((j) => j.el === el && j.vis) && !document.hidden;

export function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

export function alpha(color, a) {
    if (!color) return `rgba(128,128,128,${a})`;
    if (color.startsWith('#')) {
        let h = color.slice(1);
        if (h.length === 3) h = h.split('').map((c) => c + c).join('');
        const n = parseInt(h.slice(0, 6), 16);
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }
    const m = color.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(',').map((s) => s.trim()); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
    return color;
}

// Sparkline: keeps its own Surface on the canvas element.
export function spark(canvas, data, color, opts = {}) {
    const s = canvas._s || (canvas._s = new Surface(canvas));
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    if (!data.length) return;
    const max = opts.max ?? Math.max(...data, opts.floor ?? 1e-9);
    const min = opts.min ?? 0;
    const n = opts.n || data.length;
    const step = w / Math.max(1, n - 1);
    const off = n - data.length;
    const y = (v) => h - 2 - ((v - min) / Math.max(1e-9, max - min)) * (h - 5);
    ctx.beginPath();
    data.forEach((v, i) => { const X = (i + off) * step, Y = y(v); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.lineWidth = 1.5; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineTo((data.length - 1 + off) * step, h); ctx.lineTo(off * step, h); ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, alpha(color, 0.22)); g.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = g; ctx.fill();
    if (opts.limit != null) {
        const Y = y(opts.limit);
        ctx.setLineDash([3, 3]); ctx.strokeStyle = alpha(AS.c.muted, 0.7); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, Y); ctx.lineTo(w, Y); ctx.stroke(); ctx.setLineDash([]);
    }
}
