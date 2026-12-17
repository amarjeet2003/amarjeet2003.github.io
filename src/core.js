// Site-wide behaviour: boot, theme, nav, cursor, reveals and the small touches.
import { AS, $, $$, clamp, fmt, readColors } from './as.js';

const root = document.documentElement;

/* ---------------- theme ---------------- */
function applyTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('theme', t); } catch (e) { }
    const m = $('meta[name="theme-color"]');
    if (m) m.content = t === 'light' ? '#F3F1EC' : '#0A0B0D';
    AS.c = readColors();
    AS.emit('theme', t);
}
AS.theme = () => root.getAttribute('data-theme');
AS.toggleTheme = (origin) => {
    const next = AS.theme() === 'light' ? 'dark' : 'light';
    if (!document.startViewTransition || AS.reduce) { applyTheme(next); return next; }
    const r = origin ? origin.getBoundingClientRect() : { left: innerWidth - 60, top: 30, width: 0, height: 0 };
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => applyTheme(next));
    vt.ready.then(() => {
        root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
            { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)', pseudoElement: '::view-transition-new(root)' }
        );
    }).catch(() => { });
    return next;
};

/* ---------------- boot ---------------- */
const BOOT = [
    '<span class="w">AS-BIOS v26.12</span> · amarjeet.singh',
    '<span class="ok">[ ok ]</span> mounting /dev/portfolio',
    '<span class="ok">[ ok ]</span> go runtime up · GOMAXPROCS = cpu limit',
    '<span class="ok">[ ok ]</span> bigtable grpc pool warmed',
    '<span class="ok">[ ok ]</span> pub/sub subscriptions attached',
    '<span class="ok">[ ok ]</span> prometheus targets healthy',
    '<span class="ok">[ ok ]</span> traffic → gcp <span class="hl">100%</span>',
    '<span class="w">ready.</span> scroll to follow a request ↓',
];

function boot() {
    const el = $('#boot');
    const finish = () => {
        if (finish.done) return;
        finish.done = true;
        try { sessionStorage.setItem('booted', '1'); } catch (e) { }
        if (el) el.classList.add('done');
        setTimeout(() => root.classList.remove('boot-on'), 820);
        AS.booted = true;
        AS.emit('boot:done');
        removeEventListener('keydown', finish);
    };
    if (!root.classList.contains('boot-on') || !el) { finish(); return; }
    const log = $('#bootLog');
    let i = 0;
    const tick = () => {
        if (finish.done) return;
        if (i < BOOT.length) { log.innerHTML += (i ? '\n' : '') + BOOT[i++]; setTimeout(tick, i === BOOT.length ? 360 : 95 + Math.random() * 60); }
        else finish();
    };
    tick();
    el.addEventListener('click', finish);
    addEventListener('keydown', finish);
    setTimeout(finish, 2800);
}

/* ---------------- reveal + scramble + counters ---------------- */
const GLYPHS = '!<>-_\\/[]{}—=+*^?#01';
function scramble(el) {
    if (el._scr) return;
    el._scr = true;
    const text = el.textContent;
    if (AS.reduce) return;
    const n = text.length, dur = 700, t0 = performance.now();
    const step = (t) => {
        const p = clamp((t - t0) / dur, 0, 1);
        const k = Math.floor(p * n);
        let out = text.slice(0, k);
        for (let i = k; i < n; i++) out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.textContent = out;
        if (p < 1) requestAnimationFrame(step); else el.textContent = text;
    };
    requestAnimationFrame(step);
}

function countUp(el) {
    const to = parseFloat(el.dataset.to), dec = +(el.dataset.dec || 0);
    if (AS.reduce) { el.textContent = to.toFixed(dec); return; }
    const t0 = performance.now(), dur = 1500;
    const step = (t) => {
        const p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
        el.textContent = (to * e).toFixed(dec);
        if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

function reveals() {
    const els = $$('.reveal');
    const scr = $$('[data-scramble]');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach((e) => io.observe(e));
    const io2 = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        setTimeout(() => scramble(e.target), 150);
        io2.unobserve(e.target);
    }), { threshold: 0.6 });
    scr.forEach((e) => io2.observe(e));
}

/* ---------------- hero bits ---------------- */
function hero() {
    $('.hero-title')?.classList.add('in');
    $$('.count[data-to]').forEach((el, i) => setTimeout(() => countUp(el), 500 + i * 90));

    // "hold up under load." shakes when you stress it
    const ul = $('#underLoad');
    if (ul && !ul._split) {
        ul._split = true;
        const words = ul.textContent.split(' ');
        ul.textContent = '';
        let i = 0;
        words.forEach((w, wi) => {
            const word = document.createElement('span');
            word.className = 'wd';
            [...w].forEach((ch) => {
                const s = document.createElement('span');
                s.className = 'ch'; s.textContent = ch; s.style.setProperty('--i', i++);
                word.appendChild(s);
            });
            ul.appendChild(word);
            if (wi < words.length - 1) ul.appendChild(document.createTextNode(' '));
        });
        let to;
        const shake = (ms) => { ul.classList.add('shake'); clearTimeout(to); to = setTimeout(() => ul.classList.remove('shake'), ms); };
        ul.addEventListener('mouseenter', () => shake(99999));
        ul.addEventListener('mouseleave', () => shake(0));
        ul.addEventListener('click', () => shake(900));
        if (!AS.reduce) setTimeout(() => shake(700), 1500);
    }
}

function served() {
    const el = $('#served');
    if (!el) return;
    let n = 0, last = performance.now();
    const t0 = last;
    setInterval(() => {
        const now = performance.now(), dt = (now - last) / 1000;
        last = now;
        const rate = 5000 + 650 * Math.sin((now - t0) / 3100) + 220 * Math.sin((now - t0) / 730);
        n += rate * dt;
        el.textContent = fmt(n);
    }, 70);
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
    const navEl = $('#nav'), bar = $('#progressBar'), links = $('#navLinks'), burger = $('#burger');
    const onScroll = () => {
        const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
        navEl.classList.toggle('scrolled', y > 8);
        if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    burger?.addEventListener('click', () => {
        const open = links.classList.toggle('open');
        burger.setAttribute('aria-expanded', open);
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
        if (id === 'top') { AS.lenis ? AS.lenis.scrollTo(0, { duration: 1.4 }) : scrollTo({ top: 0, behavior: AS.reduce ? 'auto' : 'smooth' }); }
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

    $('#themeBtn')?.addEventListener('click', (e) => AS.toggleTheme(e.currentTarget));
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!isMac) { const k = $('#paletteKbd'); if (k) k.textContent = 'Ctrl K'; }
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
}

/* ---------------- cursor, magnetic, spotlight ---------------- */
function cursor() {
    if (!AS.fine) return;
    root.classList.add('has-cursor');
    const c = $('#cursor'), ring = $('.cursor-ring', c), label = $('.cursor-label', c), spot = $('.spot');
    let mx = -100, my = -100, rx = -100, ry = -100, raf = 0;
    const loop = () => {
        rx += (mx - rx) * 0.22; ry += (my - ry) * 0.22;
        ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
        raf = Math.abs(mx - rx) + Math.abs(my - ry) > 0.2 ? requestAnimationFrame(loop) : 0;
    };
    addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        mx = e.clientX; my = e.clientY;
        c.classList.add('on');
        if (spot) { spot.style.setProperty('--cx', mx + 'px'); spot.style.setProperty('--cy', my + 'px'); }
        if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('mouseleave', () => c.classList.remove('on'));

    const LABELS = { drag: 'drag', peek: 'peek', kill: 'kill', open: 'open', jump: 'jump' };
    let cur = null;
    AS.setCursor = (txt) => {
        c.classList.toggle('label', !!txt);
        if (txt) label.textContent = txt;
    };
    document.addEventListener('pointerover', (e) => {
        const t = e.target.closest('a, button, input[type="range"], [data-cursor], label, .tool, .sys-node');
        if (t === cur) return;
        cur = t;
        c.classList.toggle('hover', !!t);
        const l = t?.dataset.cursor || (t?.classList.contains('pod') ? 'kill' : null) || (t?.classList.contains('cm-h') ? 'open' : null);
        AS.setCursor(l ? LABELS[l] || l : '');
    });
}

function magnetic() {
    if (!AS.fine || AS.reduce) return;
    $$('[data-magnetic]').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            const x = (e.clientX - r.left - r.width / 2) * 0.22, y = (e.clientY - r.top - r.height / 2) * 0.3;
            el.style.transform = `translate(${x}px, ${y}px)`;
        });
        el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
}

/* ---------------- cards, preview, copy, ranges ---------------- */
function cards() {
    $$('.spot-card').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
            el.style.setProperty('--mx', px * 100 + '%');
            el.style.setProperty('--my', py * 100 + '%');
            if (AS.fine && !AS.reduce && el.hasAttribute('data-tilt') && el.classList.contains('in')) {
                el.style.transform = `rotateX(${(0.5 - py) * 5}deg) rotateY(${(px - 0.5) * 6}deg) translateY(-3px)`;
            }
        });
        el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });

    const pv = $('#preview');
    if (pv && AS.fine) {
        const img = $('img', pv);
        let x = 0, y = 0, tx = 0, ty = 0, vx = 0, raf = 0, on = false;
        const loop = () => {
            const nx = x + (tx - x) * 0.18;
            vx = nx - x; x = nx; y += (ty - y) * 0.18;
            pv.style.transform = `translate3d(${x + 28}px, ${y - 110}px, 0) rotate(${clamp(vx * 0.6, -8, 8)}deg)`;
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
        if (b) AS.copy(b.dataset.copy, 'Email copied · ' + b.dataset.copy);
    });

    const fill = (r) => r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
    $$('input[type="range"]').forEach((r) => { fill(r); r.addEventListener('input', () => fill(r)); });
    AS.fillRange = fill;
}

function marquee() {
    const t = $('#band');
    if (t && !t._dup) { t._dup = true; t.innerHTML += t.innerHTML; }
}

export function initCore() {
    AS.c = readColors();
    nav();
    clock();
    served();
    cursor();
    magnetic();
    cards();
    marquee();
    const start = () => { hero(); reveals(); };
    AS.on('boot:done', () => setTimeout(start, root.classList.contains('boot-on') ? 380 : 0));
    boot();
}
