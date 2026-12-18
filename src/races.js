// Stop 06: before/after numbers raced at their real proportions.
import { AS, $, $$ } from './as.js';

const DUR = 3600;

export function initRaces() {
    const root = $('#races');
    if (!root) return;
    const races = $$('.race', root);
    let token = 0;

    const label = (race, which, v, final) => {
        const d = race.dataset, dec = +(d.dec || 0);
        if (final && d[which === 'before' ? 'bl' : 'al']) return d[which === 'before' ? 'bl' : 'al'];
        return v.toFixed(dec) + ' ' + d.unit;
    };

    const run = () => {
        const my = ++token;
        races.forEach((race, i) => {
            const before = +race.dataset.before, after = +race.dataset.after;
            const lanes = { before: $('.lane.before', race), after: $('.lane.after', race) };
            race.classList.remove('done');
            lanes.after.classList.remove('fin');
            Object.entries(lanes).forEach(([k, l]) => { $('.bar', l).style.setProperty('--p', 0); $('.t', l).textContent = label(race, k, 0); });
            const durs = { before: DUR, after: DUR * (after / before) };
            const vals = { before, after };
            const start = performance.now() + i * 160;
            const frame = (t) => {
                if (my !== token) return;
                let all = true;
                ['before', 'after'].forEach((k) => {
                    const l = lanes[k], p = AS.reduce ? 1 : Math.max(0, Math.min(1, (t - start) / durs[k]));
                    if (p < 1) all = false;
                    $('.bar', l).style.setProperty('--p', p.toFixed(4));
                    $('.t', l).textContent = label(race, k, vals[k] * p, p >= 1);
                    if (k === 'after' && p >= 1) l.classList.add('fin');
                });
                if (lanes.after.classList.contains('fin')) race.classList.add('done');
                if (!all) requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
        });
    };

    $('#raceBtn')?.addEventListener('click', run);
    AS.races = run;
    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); run(); } }, { threshold: 0.35 }).observe(root);
}
