// Hero system map: the six stops as a live graph with requests flowing through it.
import { AS, $, FONT_MONO } from './as.js';
import { Surface, loop, rr, alpha } from './canvas.js';

const VW = 520, VH = 360, NW = 132, NH = 54;
const NODES = [
    { id: 'sup', x: 95, y: 70, t: 'SUPPLIERS', s: '7 apis · 300+ src', go: 'ingest', d: '7 supplier APIs and 300+ sources feed room content in.' },
    { id: 'ing', x: 260, y: 70, t: 'INGEST', s: 'go workers', go: 'ingest', d: 'Go workers: batched sends, idempotent upserts, streamed .jsonl.gz.' },
    { id: 'q', x: 425, y: 70, t: 'QUEUE', s: 'pub/sub · dlq', go: 'ingest', d: 'Service Bus → Pub/Sub, ~1M events/day, dead-letter replay.' },
    { id: 'm', x: 425, y: 180, t: 'MATCHER', s: 'gemini · cosine', go: 'match', hot: true, d: 'Gemini embeddings + cosine similarity + penalty rules. 13.8M mappings.' },
    { id: 'c', x: 260, y: 180, t: 'CACHE', s: 'bigtable', go: 'serve', d: 'Bigtable: one batched ReadRows per request, per-key TTLs.' },
    { id: 'api', x: 95, y: 180, t: 'MAPPING API', s: 'go · gke · hpa', go: 'serve', d: 'Go on GKE with an HPA. ~5K RPS, p99 ≤10 ms.' },
    { id: 'b', x: 95, y: 290, t: 'BOOKING', s: 'search path', go: 'serve', d: 'Sits in the live booking-search path, ~400M requests/day.' },
    { id: 'p', x: 260, y: 290, t: 'PULSE', s: 'airflow · bq', go: 'analyze', d: 'iOL Pulse: Go APIs + 17 Airflow ETL pipelines, 4.5× faster.' },
    { id: 'o', x: 425, y: 290, t: 'OBSERVE', s: 'prom · grafana', go: 'observe', d: 'Prometheus, Grafana, Elastic APM. Log volume −99%.' },
];
const ROUTE = [[95, 70], [425, 70], [425, 180], [95, 180], [95, 290], [260, 290]];
const STOP = { ingest: '01', match: '02', serve: '03', observe: '04', migrate: '05', analyze: '06' };
const FRAME = { x: 14, y: 22, w: 492, h: 324, label: 'gcp · migrated from azure', go: 'migrate', d: 'All of it moved Azure → GCP: 5 services, ~680 GB of Postgres.' };

// precompute route lengths
const SEG = [];
let TOTAL = 0;
for (let i = 1; i < ROUTE.length; i++) {
    const [x0, y0] = ROUTE[i - 1], [x1, y1] = ROUTE[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    SEG.push({ x0, y0, x1, y1, len, at: TOTAL });
    TOTAL += len;
}
const along = (d) => {
    for (const s of SEG) if (d <= s.at + s.len) { const k = (d - s.at) / s.len; return [s.x0 + (s.x1 - s.x0) * k, s.y0 + (s.y1 - s.y0) * k]; }
    return ROUTE[ROUTE.length - 1];
};

export function initSysmap() {
    const cv = $('#sysmap'), tip = $('#sysmapTip');
    if (!cv) return;
    const stage = cv.parentElement;
    const sf = new Surface(cv);
    const parts = [];
    let hover = null, spawn = 0, t = 0, scrape = 0;
    const pulses = [];

    const scale = () => Math.min(sf.w / VW, sf.h / VH);
    const toV = (e) => {
        const r = cv.getBoundingClientRect(), k = scale();
        const ox = (sf.w - VW * k) / 2, oy = (sf.h - VH * k) / 2;
        return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k];
    };
    const hitTest = ([x, y]) => {
        for (const n of NODES) if (Math.abs(x - n.x) <= NW / 2 && Math.abs(y - n.y) <= NH / 2) return n;
        if (x >= FRAME.x + 6 && x <= FRAME.x + 180 && y >= FRAME.y - 10 && y <= FRAME.y + 10) return FRAME;
        return null;
    };

    const draw = (dt) => {
        t += dt;
        const { ctx } = sf, k = scale(), c = AS.c;
        sf.clear();
        ctx.save();
        ctx.translate((sf.w - VW * k) / 2, (sf.h - VH * k) / 2);
        ctx.scale(k, k);

        // migration frame
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = hover === FRAME ? c.signal : alpha(c.muted, 0.55);
        ctx.lineWidth = 1;
        rr(ctx, FRAME.x, FRAME.y, FRAME.w, FRAME.h, 14); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `600 9px ${FONT_MONO}`;
        const lw = ctx.measureText(FRAME.label.toUpperCase()).width + 14;
        ctx.fillStyle = c.panel; ctx.fillRect(FRAME.x + 14, FRAME.y - 7, lw, 14);
        ctx.fillStyle = hover === FRAME ? c.signal : c.muted;
        ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.fillText(FRAME.label.toUpperCase(), FRAME.x + 21, FRAME.y + 0.5);

        // route
        ctx.strokeStyle = alpha(c.ink, 0.16); ctx.lineWidth = 1.5;
        ctx.beginPath(); ROUTE.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        // observe taps (dotted): from api, matcher and pulse
        ctx.setLineDash([2, 4]); ctx.strokeStyle = alpha(c.cobalt, 0.5);
        ctx.beginPath(); ctx.moveTo(260, 290); ctx.lineTo(425, 290); ctx.moveTo(425, 180); ctx.lineTo(425, 290); ctx.stroke();
        ctx.setLineDash([]);

        // particles along the route
        if (!AS.reduce) {
            spawn -= dt;
            if (spawn <= 0) { spawn = 0.12 + Math.random() * 0.12; parts.push({ d: 0, v: 120 + Math.random() * 60, j: (Math.random() - 0.5) * 6 }); }
            scrape -= dt;
            if (scrape <= 0) { scrape = 0.9; pulses.push({ from: Math.random() < 0.5 ? [425, 180] : [260, 290], p: 0 }); }
        }
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.d += p.v * dt;
            if (p.d >= TOTAL) { parts.splice(i, 1); continue; }
            const [x, y] = along(p.d), [tx, ty] = along(Math.max(0, p.d - 22));
            const g = ctx.createLinearGradient(tx, ty, x, y);
            g.addColorStop(0, alpha(c.signal, 0)); g.addColorStop(1, alpha(c.signal, 0.9));
            ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
            ctx.fillStyle = c.signal; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
            const q = pulses[i];
            q.p += dt * 1.4;
            if (q.p >= 1) { pulses.splice(i, 1); continue; }
            const [fx, fy] = q.from, x = fx + (425 - fx) * q.p, y = fy + (290 - fy) * q.p;
            ctx.fillStyle = alpha(c.cobalt, 1 - q.p * 0.6); ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
        }

        // nodes
        ctx.textAlign = 'center';
        for (const n of NODES) {
            const x = n.x - NW / 2, y = n.y - NH / 2, h = hover === n || (hover === FRAME);
            if (n.hot) {
                const r = (t * 0.8) % 1;
                ctx.strokeStyle = alpha(c.signal, 0.45 * (1 - r)); ctx.lineWidth = 1;
                rr(ctx, x - r * 10, y - r * 10, NW + r * 20, NH + r * 20, 12 + r * 6); ctx.stroke();
            }
            ctx.fillStyle = c.panel2; rr(ctx, x, y, NW, NH, 11); ctx.fill();
            ctx.strokeStyle = hover === n ? c.signal : n.hot ? alpha(c.signal, 0.7) : n.id === 'o' ? alpha(c.cobalt, 0.6) : c.line2;
            ctx.lineWidth = hover === n ? 1.6 : 1; ctx.stroke();
            if (hover === n) { ctx.shadowColor = c.signal; ctx.shadowBlur = 18; ctx.stroke(); ctx.shadowBlur = 0; }
            ctx.fillStyle = hover === n || n.hot ? c.signal : c.ink;
            ctx.font = `700 11px ${FONT_MONO}`; ctx.fillText(n.t, n.x, n.y - 7);
            ctx.fillStyle = c.muted; ctx.font = `400 9.5px ${FONT_MONO}`; ctx.fillText(n.s, n.x, n.y + 10);
            if (h && hover !== FRAME) { ctx.fillStyle = c.signal; ctx.font = `600 8px ${FONT_MONO}`; ctx.fillText('→ STOP ' + STOP[n.go], n.x, n.y + NH / 2 + 10); }
        }
        ctx.restore();
    };

    loop(cv, draw);
    AS.on('theme', () => draw(0));

    const showTip = (n, e) => {
        if (!n) { tip.classList.remove('on'); return; }
        tip.innerHTML = `<b>${n === FRAME ? 'migration' : n.t.toLowerCase()}</b>${n.d}<small>stop ${STOP[n.go]} · click to jump</small>`;
        const r = stage.getBoundingClientRect();
        let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
        if (x + 236 > r.width) x = e.clientX - r.left - 240;
        if (y + 110 > r.height) y = e.clientY - r.top - 110;
        tip.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
        tip.classList.add('on');
    };
    cv.style.pointerEvents = 'auto';
    cv.addEventListener('pointermove', (e) => {
        const n = hitTest(toV(e));
        if (n !== hover) { hover = n; cv.style.cursor = n ? 'pointer' : ''; AS.setCursor(n ? 'jump' : ''); }
        showTip(n, e);
    });
    cv.addEventListener('pointerleave', () => { hover = null; showTip(null); AS.setCursor(''); });
    cv.addEventListener('click', (e) => { const n = hitTest(toV(e)); if (n) AS.go(n.go); });
}
