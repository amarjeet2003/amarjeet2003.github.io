// The trace rail. As the hero scrolls away its spans fly down into the story's
// left rail, and a "now" line, scrubbed by scroll, shows where the request is.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AS, $, $$, clamp } from './as.js';
import { SCRUB } from './tokens.js';

gsap.registerPlugin(ScrollTrigger);

const num = (el, prop) => parseFloat(el.style.getPropertyValue(prop)) || 0;

export function initStory() {
    const body = $('#storyBody'), rail = $('#rail');
    if (!body || !rail) return;
    const rows = $$('.rail-row', rail);
    const bars = rows.map((r) => $('.rail-bar', r));
    const key = $('#railKey');
    const spans = rows.map((r) => ({
        key: $('.rk', r).textContent,
        l: num(r, '--l'),
        w: num(r, '--w'),
        el: document.getElementById(r.getAttribute('href').slice(1)),
    }));

    /* ---------- where the request is ---------- */
    let tops = [], H = 1;
    const measure = () => {
        H = body.offsetHeight || 1;
        tops = spans.map((s) => (s.el ? s.el.offsetTop : H));
    };
    // the reading line is the middle of the viewport; each stop owns the stretch
    // from the start of its bar to the start of the next, so "now" only moves forward
    const target = () => {
        const y = innerHeight * 0.5 - body.getBoundingClientRect().top;
        let i = -1;
        for (let k = 0; k < tops.length; k++) if (y >= tops[k]) i = k;
        if (i < 0) return { now: 0, i };
        const next = i + 1 < tops.length ? tops[i + 1] : H;
        const f = clamp((y - tops[i]) / Math.max(1, next - tops[i]), 0, 1);
        const lNext = i + 1 < spans.length ? spans[i + 1].l : 100;
        return { now: spans[i].l + f * (lNext - spans[i].l), i };
    };

    const state = { now: 0 };
    const draw = () => {
        rail.style.setProperty('--now', state.now.toFixed(2) + '%');
        spans.forEach((s, k) => bars[k].style.setProperty('--f', clamp((state.now - s.l) / s.w, 0, 1).toFixed(3)));
    };
    const chase = AS.reduce ? null : gsap.quickTo(state, 'now', { duration: SCRUB, ease: 'power3', onUpdate: draw });

    let active = -2;
    const update = () => {
        const { now, i } = target();
        if (chase) chase(now); else { state.now = now; draw(); }
        if (i === active) return;
        active = i;
        rows.forEach((r, k) => {
            spans[k].el?.classList.toggle('active', k === i);
            r.classList.toggle('on', k === i);
            r.classList.toggle('past', k < i);
            if (k === i) r.setAttribute('aria-current', 'step'); else r.removeAttribute('aria-current');
        });
        if (key) key.textContent = spans[Math.max(0, i)].key;
    };

    measure();
    update();
    let raf = 0;
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });
    addEventListener('resize', () => { measure(); update(); });
    if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); update(); }).observe(body);

    handoff(body, rail, bars);
}

/* ---------- the hand-off: hero spans fly into the rail, scrubbed by scroll ---------- */
function handoff(body, rail, railBars) {
    const trace = $('#trace');
    const heroBars = $$('#traceRows .bar');
    if (AS.reduce || !trace || heroBars.length !== railBars.length) return;

    const layer = document.createElement('div');
    layer.className = 'ghosts';
    layer.setAttribute('aria-hidden', 'true');
    const ghosts = heroBars.map((b, i) => {
        const g = document.createElement('i');
        g.className = 'ghost' + (i === heroBars.length - 1 ? ' end' : '');
        layer.appendChild(g);
        return g;
    });
    document.body.appendChild(layer);
    rail.classList.add('waiting');

    const n = ghosts.length, stagger = 0.06, ease = gsap.parseEase('power3.inOut');
    const state = { p: 0 };
    let flying = false;
    const draw = () => {
        const p = state.p;
        const now = p > 0.002 && p < 0.998;
        if (now !== flying) { flying = now; layer.style.visibility = now ? 'visible' : 'hidden'; }
        trace.classList.toggle('handed', p > 0.002);
        rail.classList.toggle('waiting', p < 0.998);
        if (!flying) return;
        // read every rect first, then write, so the browser lays out once
        const from = heroBars.map((b) => b.getBoundingClientRect());
        const to = railBars.map((b) => b.getBoundingClientRect());
        ghosts.forEach((g, i) => {
            const a = from[i], b = to[i];
            const e = ease(clamp((p - i * stagger) / (1 - (n - 1) * stagger), 0, 1));
            // arc slightly outward on the way, like it is being thrown, not slid
            const lift = Math.sin(e * Math.PI) * -24;
            const x = a.left + (b.left - a.left) * e + lift;
            const y = a.top + (b.top - a.top) * e;
            const w = a.width + (b.width - a.width) * e;
            const h = a.height + (b.height - a.height) * e;
            g.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(w / 100).toFixed(4)}, ${(h / 10).toFixed(4)})`;
            g.style.opacity = (1 - 0.7 * e).toFixed(3);
        });
    };

    gsap.to(state, {
        p: 1, ease: 'none', onUpdate: draw,
        scrollTrigger: { trigger: body, start: 'top bottom', end: 'top 50%', scrub: SCRUB, onRefresh: draw },
    });
    draw();
}
