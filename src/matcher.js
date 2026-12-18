// Stop 02: embedding similarity, penalty rules and a draggable match threshold.
import { AS, $, $$, esc } from './as.js';
import { spring, jump } from './spring.js';

const DATA = [
    [
        ['DLX KING CITYVIEW NON-SMOKING', 0.94, 0, ''],
        ['Deluxe Room, 1 King Bed', 0.91, 0.02, 'view unknown'],
        ['Deluxe Twin Room, City View', 0.90, 0.15, 'bed type'],
        ['Executive King Suite', 0.81, 0.10, 'room class'],
        ['Standard Queen Room', 0.68, 0.15, 'bed type'],
    ],
    [
        ['SUP TWIN 2 SINGLE BEDS', 0.93, 0, ''],
        ['Superior Room, 2 Twin Beds, Garden View', 0.90, 0, ''],
        ['Superior King Room', 0.88, 0.15, 'bed type'],
        ['Standard Twin Room', 0.86, 0.10, 'room class'],
        ['Family Room', 0.61, 0, ''],
    ],
    [
        ['JR SUITE SEA VIEW BALCONY', 0.95, 0, ''],
        ['Junior Suite, Ocean View', 0.92, 0, ''],
        ['Junior Suite, City View', 0.89, 0.08, 'view'],
        ['One-Bedroom Suite, Sea View', 0.84, 0.10, 'room class'],
        ['Deluxe Room, Balcony', 0.72, 0.10, 'room class'],
    ],
];
const pct = (v) => Math.max(0, Math.min(100, ((v - 0.5) / 0.5) * 100));

export function initMatcher() {
    const root = $('#matcher');
    if (!root) return;
    const tabs = $$('#mQuery button'), list = $('#mList'), th = $('#mTh'), thVal = $('#mThVal'), count = $('#mCount');
    const pipe = $$('.m-pipe span', root);
    let q = 0, timer = [];

    const verdicts = () => {
        const t = parseFloat(th.value);
        thVal.textContent = t.toFixed(2);
        let n = 0;
        $$('.m-row', list).forEach((row) => {
            const s = parseFloat(row.dataset.score), hit = s >= t;
            if (hit) n++;
            row.classList.toggle('hit', hit);
            $('.m-verdict', row).textContent = hit ? 'match' : 'no match';
            $('.m-th', row).style.setProperty('--x', (pct(t) / 100).toFixed(4));
        });
        count.textContent = `${n} of ${DATA[q].length} match`;
    };

    const render = (animate) => {
        const rows = DATA[q].map(([name, cos, pen, why]) => ({ name, cos, pen, why, score: +(cos - pen).toFixed(2) })).sort((a, b) => b.score - a.score);
        list.innerHTML = rows.map((r) => `
            <li class="m-row" data-score="${r.score}">
                <span class="m-name" title="${esc(r.name)}">${esc(r.name)}</span>
                <span class="m-verdict">…</span>
                <span class="m-bar"><span class="m-cos"></span><span class="m-pen"></span><span class="m-th"></span></span>
                <span class="m-meta"><span>cos <b>${r.cos.toFixed(2)}</b> ${r.pen ? `<span class="pen">− ${r.pen.toFixed(2)} ${esc(r.why)}</span>` : '<span class="pen none">no penalty</span>'}</span><span>score <b>${r.score.toFixed(2)}</b></span></span>
            </li>`).join('');
        const apply = () => $$('.m-row', list).forEach((row, i) => {
            const r = rows[i], cos = $('.m-cos', row), pen = $('.m-pen', row);
            // the cosine bar grows first; the penalty then bites back from its end
            setTimeout(() => spring(cos, '--p', pct(r.cos) / 100, { response: 0.6 }), i * 60);
            setTimeout(() => { spring(pen, '--b', pct(r.cos) / 100, { response: 0.6 }); spring(pen, '--a', pct(r.score) / 100, { response: 0.7 }); }, i * 60 + 220);
        });
        const reset = () => $$('.m-row', list).forEach((row) => { jump($('.m-cos', row), '--p', 0); jump($('.m-pen', row), '--a', 0); jump($('.m-pen', row), '--b', 0); });
        verdicts();
        reset();
        if (animate && !AS.reduce) requestAnimationFrame(apply);
        else apply();
    };

    const run = (i) => {
        q = i;
        tabs.forEach((b, j) => b.setAttribute('aria-selected', j === i));
        timer.forEach(clearTimeout); timer = [];
        list.style.opacity = '.35';
        pipe.forEach((p) => p.classList.remove('on'));
        const stepMs = AS.reduce ? 0 : 120;
        pipe.forEach((p, j) => timer.push(setTimeout(() => { pipe.forEach((x) => x.classList.remove('on')); p.classList.add('on'); }, j * stepMs)));
        timer.push(setTimeout(() => { list.style.opacity = ''; render(true); }, pipe.length * stepMs * 0.6));
        timer.push(setTimeout(() => pipe.forEach((x) => x.classList.remove('on')), pipe.length * stepMs + 500));
    };

    tabs.forEach((b, i) => b.addEventListener('click', () => run(i)));
    $('#mQuery').addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = (q + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[n].focus(); run(n);
    });
    th.addEventListener('input', verdicts);
    list.style.transition = 'opacity .25s';
    render(false);
    // animate the first time it scrolls into view
    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); run(0); } }, { threshold: 0.4 }).observe(root);
}
