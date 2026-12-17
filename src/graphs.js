// Experience as a git graph, and the stack ↔ systems dependency graph.
import { AS, $, $$, esc } from './as.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };

/* ---------------- git log ---------------- */
export function initGitlog() {
    const root = $('#gitlog'), svg = $('#glGraph'), list = $('#glList');
    if (!root) return;
    const commits = $$('.cm', list), tags = $$('.cm-tag', list);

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
        svg.appendChild(svgEl('path', { class: 'l0', d: `M${X[0]} ${y0} L${X[0]} ${yEnd}` }));
        if (merge && side.length) {
            const ym = yOf(merge), ys = yOf(side[side.length - 1]), yr = yEnd;
            svg.appendChild(svgEl('path', {
                class: 'l1',
                d: `M${X[0]} ${ym} C${X[0]} ${ym + 22} ${X[1]} ${ym + 14} ${X[1]} ${ym + 40} L${X[1]} ${ys} C${X[1]} ${ys + 40} ${X[0]} ${yr - 40} ${X[0]} ${yr}`,
            }));
        }
        tags.forEach((t) => {
            const lane = +t.dataset.lane, y = yTag(t), x = X[lane];
            svg.appendChild(svgEl('rect', { class: 'l' + lane, x: x - 5, y: y - 5, width: 10, height: 10, rx: 2, transform: `rotate(45 ${x} ${y})` }));
        });
        commits.forEach((c, i) => {
            const lane = +c.dataset.lane;
            const cls = ['l' + lane, i === 0 ? 'head' : '', c.classList.contains('dim') ? 'dim' : ''].join(' ');
            svg.appendChild(svgEl('circle', { class: cls, cx: X[lane], cy: yOf(c), r: c.hasAttribute('data-merge') ? 6 : 5 }));
        });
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
    const idle = `${tools.length} tools · ${systems.length} systems · hover anything`;
    out.textContent = idle;
    let pinned = null;

    const sysName = (s) => esc($('b', s).textContent);
    const line = (a, b) => {
        const w = wrap.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const x1 = ra.right - w.left, y1 = ra.top + ra.height / 2 - w.top, x2 = rb.left - w.left, y2 = rb.top + rb.height / 2 - w.top;
        const mx = (x1 + x2) / 2;
        svg.appendChild(svgEl('path', { d: `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}` }));
        svg.appendChild(svgEl('circle', { cx: x1, cy: y1, r: 2.5 }));
        svg.appendChild(svgEl('circle', { cx: x2, cy: y2, r: 2.5 }));
    };
    const clear = () => {
        svg.innerHTML = '';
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
            ? `<b>${name(t)}</b> · daily driver, used to build everything here`
            : hits.length ? `<b>${name(t)}</b> → powers ${hits.length} system${hits.length > 1 ? 's' : ''}: ${hits.map(sysName).join(', ')}`
                : `<b>${name(t)}</b> · used in coursework and side projects, not in these systems`;
    };
    const showSys = (s) => {
        clear();
        const ids = uses.get(s);
        const hits = tools.filter((t) => ids.includes(t.dataset.t));
        wrap.classList.add('active');
        s.classList.add('hl', 'src');
        hits.forEach((t) => { t.classList.add('hl'); line(t, s); });
        out.innerHTML = `<b>${sysName(s)}</b> ← built with ${hits.length} tools: ${hits.map(name).join(', ')}`;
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
