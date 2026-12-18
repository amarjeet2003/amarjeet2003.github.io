// Springs for values that answer an input: bar lengths, gauges, traffic splits.
// Critically damped by default (no overshoot), interruptible, and they keep their
// velocity when the target moves mid-flight. Written as CSS custom properties so
// the stylesheet decides what the number drives (a scale, a translate, a clip).
import { AS } from './as.js';

const states = new WeakMap();   // el -> Map(prop -> state)
const active = new Set();
let raf = 0, last = 0;

function step(now) {
    raf = 0;
    const dt = Math.min(0.064, last ? (now - last) / 1000 : 0.016);
    last = now;
    for (const s of active) {
        const w = (2 * Math.PI) / s.response;
        if (s.zeta >= 1) {
            // exact step for a critically damped spring
            const x = s.x - s.to, e = Math.exp(-w * dt), c = s.v + w * x;
            s.x = s.to + (x + c * dt) * e;
            s.v = (s.v - w * c * dt) * e;
        } else {
            // semi-implicit Euler with substeps for the bouncy case
            const n = 4, h = dt / n;
            for (let i = 0; i < n; i++) {
                s.v += (-w * w * (s.x - s.to) - 2 * s.zeta * w * s.v) * h;
                s.x += s.v * h;
            }
        }
        const done = Math.abs(s.x - s.to) < s.eps && Math.abs(s.v) < s.eps * 10;
        if (done) { s.x = s.to; s.v = 0; active.delete(s); }
        s.el.style.setProperty(s.prop, s.x.toFixed(4));
    }
    if (active.size) raf = requestAnimationFrame(step);
    else last = 0;
}

/**
 * Move a CSS custom property toward `to` on a spring, starting from wherever it
 * is on screen right now. response: seconds to (mostly) arrive. bounce: 0 for
 * none; about 0.2 only when the input itself carried momentum.
 */
export function spring(el, prop, to, { response = 0.35, bounce = 0 } = {}) {
    if (!el) return;
    let m = states.get(el);
    if (!m) states.set(el, (m = new Map()));
    let s = m.get(prop);
    if (!s) m.set(prop, (s = { el, prop, x: to, v: 0, to }));
    s.to = to;
    s.response = response;
    s.zeta = 1 - Math.max(0, Math.min(0.9, bounce));
    s.eps = Math.max(1e-4, Math.abs(to) * 1e-4);
    if (AS.reduce || s.x === to) {
        s.x = to; s.v = 0; active.delete(s);
        el.style.setProperty(prop, String(to));
        return;
    }
    active.add(s);
    if (!raf) raf = requestAnimationFrame(step);
}

/** Set a value with no motion, and make it the spring's new resting point. */
export function jump(el, prop, to) {
    let m = states.get(el);
    if (!m) states.set(el, (m = new Map()));
    const s = m.get(prop);
    if (s) { s.x = s.to = to; s.v = 0; active.delete(s); }
    else m.set(prop, { el, prop, x: to, v: 0, to });
    el.style.setProperty(prop, String(to));
}
