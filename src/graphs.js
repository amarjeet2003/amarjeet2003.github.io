// Experience as a git graph, and the stack ↔ systems dependency graph.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AS, $, $$, esc } from './as.js';
import { SCRUB } from './tokens.js';

gsap.registerPlugin(ScrollTrigger);

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };

/* ---------------- git log ---------------- */
export function initGitlog() {
    const root = $('#gitlog'), svg = $('#glGraph'), list = $('#glList');
    if (!root) return;
    const commits = $$('.cm', list), tags = $$('.cm-tag', list);
    // p is how far down the history the graph has drawn, 0..1, scrubbed by scroll
    const st = { p: AS.reduce ? 1 : 0 };
    let geo = null;

    // light everything above the drawing head; the head itself is a glowing dot
    const paint = () => {
        if (!geo) return;
        const head = geo.y0 + st.p * (geo.yEnd - geo.y0);
        const frac = (a, b) => Math.max(0, Math.min(1, (head - a) / Math.max(1, b - a)));
        geo.l0?.style.setProperty('stroke-dashoffset', 1 - frac(geo.y0, geo.yEnd));
        geo.l1?.style.setProperty('stroke-dashoffset', 1 - frac(geo.ym, geo.yr));
        geo.marks.forEach(([el, y]) => el.classList.toggle('lit', y <= head + 2));
        commits.forEach((c) => c.classList.toggle('lit', geo.yc.get(c) <= head + 24));
        tags.forEach((t) => t.classList.toggle('lit', geo.yt.get(t) <= head + 24));
        if (geo.dot) {
            geo.dot.setAttribute('cy', head);
            geo.dot.style.opacity = st.p > 0.002 && st.p < 0.998 ? 1 : 0;
        }
    };

    const draw = () => {
        const small = innerWidth <= 640;
        const X = [small ? 14 : 24, small ? 30 : 48];
        const top = list.offsetTop;
        svg.setAttribute('height', list.offsetHeight + top);
        svg.innerHTML = '';
        const yOf = (li) => top + li.offsetTop + ($('.cm-h', li)?.offsetHeight || 40) / 2;
        const yTag = (li) => top + li.offsetTop + 18;
        const main = commits.filter((c) => c.dataset.lane === '0');
        const side = commits.filter((c) => c.dataset.lane === '1');
        const merge = commits.find((c) => c.hasAttribute('data-merge'));
        const rootC = commits.find((c) => c.hasAttribute('data-root'));
        const y0 = tags.length ? yTag(tags[0]) : yOf(main[0]);
        const yEnd = yOf(rootC || main[main.length - 1]);
        const g = { y0, yEnd, ym: 0, yr: 1, marks: [], yc: new Map(), yt: new Map() };
        // faint full track underneath, the drawn line on top
        svg.appendChild(svgEl('path', { class: 'trk', d: `M${X[0]} ${y0} L${X[0]} ${yEnd}` }));
        g.l0 = svg.appendChild(svgEl('path', { class: 'l0', d: `M${X[0]} ${y0} L${X[0]} ${yEnd}`, pathLength: 1 }));
        if (merge && side.length) {
            const ym = yOf(merge), ys = yOf(side[side.length - 1]), yr = yEnd;
            const d = `M${X[0]} ${ym} C${X[0]} ${ym + 22} ${X[1]} ${ym + 14} ${X[1]} ${ym + 40} L${X[1]} ${ys} C${X[1]} ${ys + 40} ${X[0]} ${yr - 40} ${X[0]} ${yr}`;
            svg.appendChild(svgEl('path', { class: 'trk', d }));
            g.l1 = svg.appendChild(svgEl('path', { class: 'l1', d, pathLength: 1 }));
            g.ym = ym; g.yr = yr;
        }
        tags.forEach((t) => {
            const lane = +t.dataset.lane, y = yTag(t), x = X[lane];
            g.yt.set(t, y);
            g.marks.push([svg.appendChild(svgEl('rect', { class: 'l' + lane, x: x - 5, y: y - 5, width: 10, height: 10, rx: 2, transform: `rotate(45 ${x} ${y})` })), y]);
        });
        commits.forEach((c, i) => {
            const lane = +c.dataset.lane, y = yOf(c);
            const cls = ['l' + lane, i === 0 ? 'head' : '', c.classList.contains('dim') ? 'dim' : ''].join(' ');
            g.yc.set(c, y);
            g.marks.push([svg.appendChild(svgEl('circle', { class: cls, cx: X[lane], cy: y, r: c.hasAttribute('data-merge') ? 6 : 5, style: `transform-origin: ${X[lane]}px ${y}px` })), y]);
        });
        g.dot = svg.appendChild(svgEl('circle', { class: 'gl-dot', cx: X[0], cy: y0, r: 4 }));
        geo = g;
        paint();
    };

    // smooth redraws while a commit body expands
    let until = 0, raf = 0;
    const animateDraw = (ms = 480) => {
        until = performance.now() + ms;
        const f = () => { draw(); raf = performance.now() < until ? requestAnimationFrame(f) : 0; };
        if (!raf) raf = requestAnimationFrame(f);
    };

    commits.forEach((c) => {
        const h = $('.cm-h', c);
        h.addEventListener('click', () => {
            const open = c.classList.toggle('open');
            h.setAttribute('aria-expanded', open);
            animateDraw();
        });
    });
    const filters = $$('.gl-filters button', root);
    filters.forEach((b) => b.addEventListener('click', () => {
        const f = b.dataset.f;
        filters.forEach((x) => x.setAttribute('aria-pressed', x === b));
        commits.forEach((c) => c.classList.toggle('dim', f !== 'all' && !(c.dataset.kind || '').split(/\s+/).includes(f)));
        draw();
    }));

    // open HEAD so the first story is already showing
    const head = commits[0];
    if (head) { head.classList.add('open'); $('.cm-h', head).setAttribute('aria-expanded', 'true'); }
    draw();
    if (!AS.reduce) {
        root.classList.add('drawing');
        gsap.to(st, {
            p: 1, ease: 'none', onUpdate: paint,
            scrollTrigger: { trigger: list, start: 'top 72%', end: 'bottom 62%', scrub: SCRUB },
        });
    }
    addEventListener('resize', () => animateDraw(100));
    document.fonts?.ready.then(draw);
    if ('ResizeObserver' in window) new ResizeObserver(() => animateDraw(60)).observe(list);
}

/* ---------------- stack graph ---------------- */
export function initStack() {
    const wrap = $('#stackGraph'), svg = $('#sgLines'), out = $('#sgReadout');
    if (!wrap) return;
    const tools = $$('.tool', wrap), systems = $$('.sys-node', wrap);
    const name = (el) => esc((el.firstChild?.nodeType === 3 ? el.firstChild.textContent : el.childNodes[1]?.textContent || $('b', el)?.textContent || el.textContent).trim());
    const uses = new Map(systems.map((s) => [s, s.dataset.uses.split(/\s+/)]));
    const EVERYWHERE = ['claude', 'cursor'];
    const idle = `${tools.length} tools and ${systems.length} systems. Hover or tap anything.`;
    out.textContent = idle;
    let pinned = null;

    const sysName = (s) => esc($('b', s).textContent);
    let n = 0;
    const line = (a, b) => {
        const w = wrap.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const x1 = ra.right - w.left, y1 = ra.top + ra.height / 2 - w.top, x2 = rb.left - w.left, y2 = rb.top + rb.height / 2 - w.top;
        const mx = (x1 + x2) / 2, d = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`, i = `--i:${n++}`;
        svg.appendChild(svgEl('path', { class: 'base', d, pathLength: 1, style: i }));
        svg.appendChild(svgEl('path', { class: 'pkt', d, pathLength: 1, style: i }));
        svg.appendChild(svgEl('circle', { cx: x1, cy: y1, r: 2.5 }));
        svg.appendChild(svgEl('circle', { cx: x2, cy: y2, r: 2.5, style: i }));
    };
    const clear = () => {
        svg.innerHTML = '';
        n = 0;
        wrap.classList.remove('active');
        [...tools, ...systems].forEach((e) => e.classList.remove('hl', 'src'));
        out.textContent = idle;
    };
    const showTool = (t) => {
        clear();
        const id = t.dataset.t;
        const hits = EVERYWHERE.includes(id) ? systems : systems.filter((s) => uses.get(s).includes(id));
        wrap.classList.add('active');
        t.classList.add('hl', 'src');
        hits.forEach((s) => { s.classList.add('hl'); line(t, s); });
        out.innerHTML = EVERYWHERE.includes(id)
            ? `<b>${name(t)}</b> is a daily driver, used to build everything here.`
            : hits.length ? `<b>${name(t)}</b> powers ${hits.length} system${hits.length > 1 ? 's' : ''}: ${hits.map(sysName).join(', ')}.`
                : `<b>${name(t)}</b> came from coursework and side projects, not these systems.`;
    };
    const showSys = (s) => {
        clear();
        const ids = uses.get(s);
        const hits = tools.filter((t) => ids.includes(t.dataset.t));
        wrap.classList.add('active');
        s.classList.add('hl', 'src');
        hits.forEach((t) => { t.classList.add('hl'); line(t, s); });
        out.innerHTML = `<b>${sysName(s)}</b> is built with ${hits.length} tools: ${hits.map(name).join(', ')}.`;
    };

    const bind = (el, show) => {
        el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !pinned) show(el); });
        el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pinned) clear(); });
        el.addEventListener('focus', () => { if (!pinned) show(el); });
        el.addEventListener('blur', () => { if (!pinned) clear(); });
        el.addEventListener('click', () => {
            if (pinned === el) { pinned = null; clear(); return; }
            pinned = el; show(el);
        });
    };
    tools.forEach((t) => bind(t, showTool));
    systems.forEach((s) => bind(s, showSys));
    document.addEventListener('click', (e) => { if (pinned && !wrap.contains(e.target)) { pinned = null; clear(); } });
    addEventListener('resize', () => { if (pinned) (pinned.classList.contains('tool') ? showTool : showSys)(pinned); else clear(); });
}
