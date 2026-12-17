// Stop 04: the launch-day incident. Ship the three real fixes, watch the graphs recover.
import { AS, $, $$ } from './as.js';
import { spark } from './canvas.js';

const FIX = {
    pool: { lat: 0.22, err: 0.3, on: 'grpc pool 4 → sized for load · Bigtable reads stop queueing', off: 'reverted grpc pool to 4 conns' },
    gomax: { lat: 0.6, err: 0.5, on: 'GOMAXPROCS = container CPU limit · CFS throttling gone', off: 'reverted GOMAXPROCS' },
    logs: { lat: 0.7, err: 0.1, on: 'request logs sampled, Warning floor · hot-path I/O gone', off: 'reverted to logging every request' },
};
const BASE_LAT = 50, BASE_ERR = 1.4, N = 70;

export function initIncident() {
    const root = $('#incident');
    if (!root) return;
    const btns = $$('.fix', root), sev = $('#incSev'), logEl = $('#incLog');
    const errB = $('#incErr'), latB = $('#incLat'), errG = $('#incErrG'), latG = $('#incLatG'), errS = $('#incErrS'), latS = $('#incLatS');
    const on = { pool: false, gomax: false, logs: false };
    let lat = BASE_LAT, err = BASE_ERR;
    const hl = [], he = [];
    for (let i = 0; i < N; i++) { hl.push(BASE_LAT * (0.9 + Math.random() * 0.2)); he.push(BASE_ERR * (0.85 + Math.random() * 0.3)); }

    const target = () => {
        let l = BASE_LAT, e = BASE_ERR;
        Object.keys(on).forEach((k) => { if (on[k]) { l *= FIX[k].lat; e *= FIX[k].err; } });
        return [l, e];
    };
    const log = (html, cls) => {
        const p = document.createElement('p');
        p.innerHTML = `<span class="${cls}">${html}</span>`;
        logEl.appendChild(p);
        while (logEl.children.length > 3) logEl.firstChild.remove();
    };
    const status = () => {
        const n = Object.values(on).filter(Boolean).length;
        sev.className = 'sev' + (n === 3 ? ' ok' : n ? ' warn' : '');
        sev.textContent = n === 3 ? 'resolved' : n ? `sev-2 · mitigating ${n}/3` : 'sev-2 · open';
        if (n === 3) {
            root.classList.remove('resolved'); void root.offsetWidth; root.classList.add('resolved');
            setTimeout(() => log('✓ incident resolved within a day · 5xx 1.4% → ~0 · cache reads ~50 ms → under 5 ms', 'ok'), 900);
        }
    };

    btns.forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.fix;
        on[k] = !on[k];
        b.setAttribute('aria-pressed', on[k]);
        log(on[k] ? '→ ' + FIX[k].on : '↶ ' + FIX[k].off, on[k] ? 'ok' : 'warn');
        status();
    }));
    $('#incReset')?.addEventListener('click', () => {
        Object.keys(on).forEach((k) => (on[k] = false));
        btns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
        logEl.innerHTML = '';
        log('incident reopened · pager going off', 'bad');
        status();
    });
    log('launch day · 5xx climbing, median cache reads at ~50 ms', 'bad');
    let vis = false;
    new IntersectionObserver((es) => { vis = es[0].isIntersecting; }).observe(root);

    setInterval(() => {
        const [tl, te] = target();
        lat += (tl - lat) * 0.18;
        err += (te - err) * 0.18;
        const l = lat * (1 + (Math.random() - 0.5) * 0.12), e = Math.max(0, err * (1 + (Math.random() - 0.5) * 0.25));
        hl.push(l); he.push(e);
        if (hl.length > N) { hl.shift(); he.shift(); }
        if (!vis || document.hidden) return;
        latB.textContent = l < 10 ? l.toFixed(1) : Math.round(l);
        errB.textContent = e < 0.1 ? e.toFixed(3) : e.toFixed(2);
        errG.className = 'gauge big' + (e > 0.5 ? ' bad' : e > 0.05 ? ' warn' : '');
        latG.className = 'gauge big' + (l > 30 ? ' bad' : l > 10 ? ' warn' : '');
        const c = AS.c;
        spark(errS, he, e > 0.5 ? c.red : e > 0.05 ? c.amber : c.mint, { n: N, max: 1.8 });
        spark(latS, hl, l > 30 ? c.red : l > 10 ? c.amber : c.mint, { n: N, max: 62, limit: 10 });
    }, 200);
}
