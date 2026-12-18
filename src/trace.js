// Hero trace: one request drawn as seven spans, kept warm by a live request
// stream (rendered by hero-gl.js), with drill-in to the system behind each span.
//
// The stream is a deterministic model shared with the GPU: every particle has a
// row, speed, gap and phase, so the CPU knows exactly when one lands on a span
// and can light that span up, even before (or without) WebGL.
import { AS, $, $$, clamp, esc } from './as.js';
import { T, CURVE } from './tokens.js';

const PAD = 40;            // px a particle travels off-canvas before it appears
const HIT = 0.26;          // heat a span gains per arriving request
const COOL = 2.6;          // heat decay rate, per second
const FOCUS_SHARE = 0.55;  // share of traffic that bends toward a hovered span

function makeModel(n, rows) {
    const r = Math.random;
    const m = {
        n, rows, iceRow: rows - 1,
        row: new Float32Array(n), v: new Float32Array(n), gap: new Float32Array(n),
        phase: new Float32Array(n), y0: new Float32Array(n), len: new Float32Array(n), seed: new Float32Array(n),
    };
    for (let i = 0; i < n; i++) {
        m.row[i] = r() < 0.3 ? 2 : Math.floor(r() * rows);   // api.serve is the busy one
        m.v[i] = 260 + r() * 360;
        m.gap[i] = 0.25 + r() * 1.4;
        m.phase[i] = r();
        m.y0[i] = r();
        m.len[i] = 30 + r() * 70;
        m.seed[i] = r();
    }
    return m;
}

export function initTrace() {
    const hero = $('.hero'), canvas = $('#heroGl'), traceEl = $('#trace'), copy = $('#heroCopy');
    const rowEls = $$('#traceRows .row');
    if (!hero || !traceEl || !rowEls.length) return;
    const bars = rowEls.map((r) => $('.bar', r));
    const N = rowEls.length;

    const model = makeModel(innerWidth < 900 ? 140 : 340, N);
    const geo = { W: 1, H: 1, tx: 700, cr: 0, rows: new Array(N).fill(0), stacked: false, fade: 1, focus: -1, focusAmt: 0, share: 0 };
    const heat = new Float32Array(N);
    const cyc = new Float64Array(model.n).fill(NaN);
    let renderer = null, hovered = -1;

    /* ---------- geometry, read each frame while the hero is on screen ---------- */
    const measure = () => {
        if (!canvas) return;
        const c = canvas.getBoundingClientRect(), t = traceEl.getBoundingClientRect(), cp = copy?.getBoundingClientRect();
        geo.W = c.width || 1; geo.H = c.height || 1;
        geo.tx = t.left - c.left;
        geo.stacked = geo.tx < geo.W * 0.3;
        geo.cr = cp ? cp.right - c.left : 0;
        rowEls.forEach((r, i) => { const b = r.getBoundingClientRect(); geo.rows[i] = b.top + b.height / 2 - c.top; });
        geo.fade = 1 - clamp(scrollY / (hero.offsetHeight || 1), 0, 1) * 0.75;
    };

    /* ---------- the stream model: who lands where, and when ---------- */
    let t = 0;
    const arrive = () => {
        const tx = geo.stacked ? 700 : geo.tx;
        const share = geo.share;
        for (let i = 0; i < model.n; i++) {
            const L = (tx + PAD) * (1 + model.gap[i]);
            const c = Math.floor(model.phase[i] + (t * model.v[i]) / L);
            if (c !== cyc[i]) {
                if (cyc[i] === cyc[i]) {
                    const row = model.seed[i] < share ? geo.focus : model.row[i];
                    heat[row] = Math.min(1, heat[row] + HIT);
                }
                cyc[i] = c;
            }
        }
    };
    const glow = () => bars.forEach((b, i) => b.style.setProperty('--h', heat[i].toFixed(3)));

    let raf = 0, last = 0, visible = true;
    const frame = (now) => {
        raf = 0;
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        t += dt;
        measure();
        // ease the pull out before it moves to another span, so streaks bend rather than jump
        if (hovered >= 0 && geo.focus < 0) geo.focus = hovered;
        const want = hovered >= 0 && hovered === geo.focus ? 1 : 0;
        geo.focusAmt += (want - geo.focusAmt) * (1 - Math.exp(-dt / 0.14));
        if (!want && geo.focusAmt < 0.01) { geo.focusAmt = 0; geo.focus = hovered; }
        geo.share = geo.focus >= 0 ? geo.focusAmt * FOCUS_SHARE : 0;
        arrive();
        for (let i = 0; i < N; i++) heat[i] *= Math.exp(-dt * COOL);
        glow();
        renderer?.render(t, geo, model);
        kick();
    };
    const kick = () => {
        if (raf || AS.reduce || !visible || document.hidden) { if (!raf) last = 0; return; }
        raf = requestAnimationFrame(frame);
    };
    const still = () => {
        measure();
        heat.fill(0.35);
        glow();
        renderer?.render(3.2, geo, model);
    };

    new IntersectionObserver((es) => { visible = es[0].isIntersecting; kick(); }).observe(hero);
    document.addEventListener('visibilitychange', kick);
    if (canvas && 'ResizeObserver' in window) {
        new ResizeObserver(() => { measure(); renderer?.resize(geo); cyc.fill(NaN); if (AS.reduce) still(); }).observe(canvas);
    }

    /* ---------- hovering a span pulls traffic toward it ---------- */
    rowEls.forEach((r, i) => {
        const on = () => { hovered = i; rowEls.forEach((x) => x.classList.toggle('focus', x === r)); };
        const off = () => { if (hovered === i) hovered = -1; r.classList.remove('focus'); };
        r.addEventListener('pointerenter', on);
        r.addEventListener('focus', on);
        r.addEventListener('pointerleave', off);
        r.addEventListener('blur', off);
    });

    /* ---------- first paint: the spans draw in behind a sweeping cursor ---------- */
    const intro = () => {
        if (AS.reduce) return;
        const cur = $('#traceCur'), track = $('.rt', rowEls[0]);
        bars.forEach((b, i) => b.animate(
            [{ transform: 'scaleX(0)', opacity: 0.4 }, { transform: 'scaleX(1)', opacity: 1 }],
            { duration: 760, delay: 260 + i * 120, easing: CURVE.enter, fill: 'backwards' }));
        $$('.rv', traceEl).forEach((v, i) => v.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: T.enter * 1000, delay: 680 + i * 120, easing: CURVE.enter, fill: 'backwards' }));
        $$('.rk', traceEl).forEach((k, i) => k.animate(
            [{ opacity: 0, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'none' }],
            { duration: T.enter * 1000, delay: 160 + i * 60, easing: CURVE.enter, fill: 'backwards' }));
        if (cur && track) {
            const w = track.getBoundingClientRect().width;
            cur.animate(
                [{ opacity: 0, transform: 'translateX(0)' }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { opacity: 0, transform: `translateX(${w}px)` }],
                { duration: 1900, delay: 220, easing: 'linear' });
        }
        heat.fill(0);
    };
    $('#traceReplay')?.addEventListener('click', intro);

    /* ---------- drill-in: the bar grows into the panel and goes back the same way ---------- */
    const drill = $('#drill'), body = $('#traceBody');
    const dKey = $('#drillKey'), dTitle = $('#drillTitle'), dText = $('#drillText'), dFigs = $('#drillFigs'), dGo = $('#drillGo');
    let openRow = null, anim = null;
    const fill = (row) => {
        const id = row.dataset.target, ch = document.getElementById(id);
        dKey.textContent = $('.rk', row).textContent;
        if (id === 'response') {
            dTitle.textContent = '200 OK';
            dText.textContent = ch ? $('p', ch).textContent : '';
            dFigs.innerHTML = '';
            dGo.textContent = 'Go to the end';
        } else {
            dTitle.textContent = ch ? $('h3', ch).textContent : '';
            dText.textContent = ch ? $('.problem', ch)?.textContent || '' : '';
            dFigs.innerHTML = ch ? $$('.metrics > div', ch).map((d) => `<div><b>${esc($('b', d).textContent)}</b><span>${esc($('span', d).textContent)}</span></div>`).join('') : '';
            dGo.textContent = 'Go to this stop';
        }
        dGo.setAttribute('href', '#' + id);
    };
    const map = (from, to) => `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${Math.max(from.width / to.width, 0.02)}, ${Math.max(from.height / to.height, 0.02)})`;

    const open = (row) => {
        fill(row);
        openRow = row;
        row.setAttribute('aria-expanded', 'true');
        drill.hidden = false;
        body.inert = true;
        anim?.cancel();
        const bar = $('.bar', row), from = bar.getBoundingClientRect(), to = drill.getBoundingClientRect();
        if (!AS.reduce) {
            const bg = getComputedStyle(bar).backgroundColor;
            anim = drill.animate(
                [{ transform: map(from, to), backgroundColor: bg, borderRadius: '4px' }, { transform: 'none', backgroundColor: getComputedStyle(drill).backgroundColor, borderRadius: '14px' }],
                { duration: T.drill * 1000, easing: CURVE.drill });
            [...drill.children].forEach((c, k) => c.animate(
                [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
                { duration: T.enter * 1000, delay: 380 + k * 45, easing: CURVE.enter, fill: 'backwards' }));
            $$('b', dFigs).forEach((b, k) => b.animate(
                [{ opacity: 0, transform: 'translateY(60%)' }, { opacity: 1, transform: 'none' }],
                { duration: 520, delay: 520 + k * 80, easing: CURVE.enter, fill: 'backwards' }));
        } else {
            anim = drill.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
        }
        dTitle.focus({ preventScroll: true });
    };
    const close = (instant) => {
        if (drill.hidden || !openRow) return;
        const row = openRow;
        openRow = null;
        row.setAttribute('aria-expanded', 'false');
        body.inert = false;
        anim?.cancel();
        const done = () => { drill.hidden = true; if (!instant) row.focus({ preventScroll: true }); };
        if (instant) { done(); return; }
        const bar = $('.bar', row), from = bar.getBoundingClientRect(), to = drill.getBoundingClientRect();
        anim = AS.reduce
            ? drill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120 })
            : drill.animate(
                [{ transform: 'none', borderRadius: '14px' }, { transform: map(from, to), backgroundColor: getComputedStyle(bar).backgroundColor, borderRadius: '4px', opacity: 0.5 }],
                { duration: T.back * 1000, easing: CURVE.back });
        anim.onfinish = done;
    };
    rowEls.forEach((r) => r.addEventListener('click', () => open(r)));
    $('#drillBack')?.addEventListener('click', () => close());
    traceEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    dGo?.addEventListener('click', () => setTimeout(() => close(true), 50));

    AS.trace = {
        model, geo, PAD,
        attach(r) {
            renderer = r;
            measure();
            r.resize(geo);
            canvas?.classList.add('ready');
            if (AS.reduce) still(); else kick();
        },
    };

    measure();
    if (AS.reduce) { heat.fill(0.35); glow(); }
    else {
        (document.fonts?.ready || Promise.resolve()).then(intro);
        kick();
    }
}
