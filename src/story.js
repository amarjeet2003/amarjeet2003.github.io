// The request's path: a packet rides the spine as you scroll, lighting each stop; a HUD shows the trace.
import { AS, $, $$, clamp } from './as.js';

export function initStory() {
    const body = $('#storyBody'), fill = $('#spineFill'), packet = $('#packet'), hud = $('#hud');
    if (!body) return;
    const stops = [...$$('.chapter', body), $('.story-end', body)].filter(Boolean);
    const span = $('#hudSpan'), bar = $('#hudBar'), step = $('#hudStep');
    let centers = [], H = 0, lastIdx = -2;

    const measure = () => {
        H = body.offsetHeight;
        centers = stops.map((el) => {
            const s = $('.stop', el);
            return el.offsetTop + (s ? s.offsetTop + s.offsetHeight / 2 : 0);
        });
    };
    const update = () => {
        const r = body.getBoundingClientRect();
        const y = clamp(innerHeight * 0.5 - r.top, 0, H);
        fill.style.height = y + 'px';
        packet.style.transform = `translateY(${y}px) rotate(45deg)`;
        let idx = -1;
        centers.forEach((c, i) => { const lit = y >= c - 2; stops[i].classList.toggle('lit', lit); if (lit) idx = i; });
        const inView = r.top < innerHeight * 0.55 && r.bottom > innerHeight * 0.45;
        hud.classList.toggle('on', inView && idx >= 0);
        if (idx !== lastIdx && idx >= 0) {
            lastIdx = idx;
            const end = idx === stops.length - 1;
            span.textContent = end ? 'http.response · 200' : stops[idx].dataset.span;
            step.textContent = end ? '✓ done' : String(idx + 1).padStart(2, '0') + '/06';
            AS.emit('stop', stops[idx].id || 'end');
        }
        bar.style.width = (H ? (y / H) * 100 : 0) + '%';
    };

    measure();
    update();
    let raf = 0;
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', () => { measure(); update(); });
    if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); update(); }).observe(body);
}
