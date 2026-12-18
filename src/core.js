// Site-wide behaviour: nav, clock, reveals and the small touches.
import { AS, $, $$, clamp, readColors } from './as.js';

/* ---------------- reveals ---------------- */
function reveals() {
    const els = $$('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach((e) => io.observe(e));
}

function clock() {
    const el = $('#clock');
    if (!el) return;
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const tick = () => { el.textContent = 'IST ' + f.format(new Date()); };
    tick();
    setInterval(tick, 1000);
}

/* ---------------- nav ---------------- */
function nav() {
    const navEl = $('#nav'), links = $('#navLinks'), burger = $('#burger');
    const onScroll = () => navEl.classList.toggle('scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    burger?.addEventListener('click', () => {
        const open = links.classList.toggle('open');
        burger.setAttribute('aria-expanded', open);
    });
    // Esc closes the phone menu and hands focus back to the button that opened it
    addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !links?.classList.contains('open')) return;
        links.classList.remove('open');
        burger?.setAttribute('aria-expanded', 'false');
        burger?.focus();
    });

    // in-page anchors go through Lenis when it is running
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#"]');
        if (!a) return;
        const id = a.getAttribute('href').slice(1);
        const target = id ? document.getElementById(id) : null;
        if (!target && id !== 'top') return;
        e.preventDefault();
        links?.classList.remove('open');
        burger?.setAttribute('aria-expanded', 'false');
        if (id === 'top') { AS.lenis ? AS.lenis.scrollTo(0, { duration: 1.2 }) : scrollTo({ top: 0, behavior: AS.reduce ? 'auto' : 'smooth' }); }
        else AS.go(target);
        if (a.classList.contains('skip')) target.setAttribute('tabindex', '-1'), target.focus({ preventScroll: true });
    });

    const map = new Map($$('#navLinks a').map((a) => [a.getAttribute('href').slice(1), a]));
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((es) => es.forEach((e) => {
            if (!e.isIntersecting) return;
            map.forEach((a) => a.classList.remove('active'));
            map.get(e.target.id)?.classList.add('active');
        }), { rootMargin: '-45% 0px -50% 0px' });
        map.forEach((a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
    }

    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!isMac) $$('#paletteKbd, .pk').forEach((k) => { k.textContent = 'Ctrl K'; });
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
}

/* ---------------- project preview, copy, ranges ---------------- */
function cards() {
    const pv = $('#preview');
    if (pv && AS.fine && !AS.reduce) {
        const img = $('img', pv) || pv.appendChild(Object.assign(document.createElement('img'), { alt: '' }));
        let x = 0, y = 0, tx = 0, ty = 0, raf = 0, on = false;
        // critically damped follow, no wobble
        const loop = () => {
            x += (tx - x) * 0.2; y += (ty - y) * 0.2;
            pv.style.transform = `translate3d(${x + 28}px, ${y - 110}px, 0)`;
            raf = on || Math.abs(tx - x) > 0.5 ? requestAnimationFrame(loop) : 0;
        };
        $$('.build[data-img]').forEach((b) => {
            b.addEventListener('pointerenter', (e) => {
                img.src = b.dataset.img; on = true;
                if (!pv.classList.contains('on')) { x = tx = e.clientX; y = ty = e.clientY; }
                pv.classList.add('on');
                if (!raf) raf = requestAnimationFrame(loop);
            });
            b.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; });
            b.addEventListener('pointerleave', () => { on = false; pv.classList.remove('on'); });
        });
    }

    document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-copy]');
        if (!b) return;
        AS.copy(b.dataset.copy, 'Email copied');
        const k = $('.mail-k', b);
        if (!k) return;
        b.classList.add('copied');
        k.textContent = 'Copied';
        clearTimeout(b._t);
        b._t = setTimeout(() => { b.classList.remove('copied'); k.textContent = 'Copy'; }, 1800);
    });

    const fill = (r) => r.style.setProperty('--fill', clamp((r.value - r.min) / (r.max - r.min), 0, 1) * 100 + '%');
    $$('input[type="range"]').forEach((r) => { fill(r); r.addEventListener('input', () => fill(r)); });
    AS.fillRange = fill;
}

export function initCore() {
    AS.c = readColors();
    nav();
    clock();
    cards();
    $('.hero-title')?.classList.add('in');
    reveals();
}
