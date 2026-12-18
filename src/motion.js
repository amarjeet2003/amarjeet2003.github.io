// Scroll choreography: Lenis smooth scroll driven by GSAP's ticker, heading line
// reveals and the hero scroll-out. Timings come from tokens.js.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { AS, $, $$ } from './as.js';
import { T, E, RISE, SCRUB, STAGGER } from './tokens.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

function smooth() {
    const lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1, smoothWheel: true, anchors: false });
    AS.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    return lenis;
}

// The one reveal: heading lines rise out of a mask as they scroll in.
function headlines() {
    const run = () => {
        $$('.sec-title, .contact h2, .chapter h3, .prj h3').forEach((el) => {
            SplitText.create(el, {
                type: 'lines',
                mask: 'lines',
                linesClass: 'split-line',
                autoSplit: true,
                onSplit: (self) => gsap.from(self.lines, {
                    yPercent: 105, duration: T.reveal, ease: E.enter, stagger: STAGGER * 2,
                    scrollTrigger: { trigger: el, start: 'top 90%', once: true },
                }),
            });
        });
    };
    (document.fonts?.ready || Promise.resolve()).then(run);
}

function heroOut() {
    const hero = $('.hero');
    if (!hero) return;
    const st = { trigger: hero, start: 'top top', end: 'bottom top', scrub: SCRUB };
    // only animate opacity on elements that are not .reveal targets, or the tween captures their hidden start state
    gsap.to('.hero > .container', { opacity: 0.2, ease: E.scroll, scrollTrigger: st });
    gsap.to('.hero-copy', { yPercent: -10, ease: E.scroll, scrollTrigger: st });
    gsap.to('.trace', { y: -40, ease: E.scroll, scrollTrigger: st });
}

// Each chapter arrives in order: its span chip, the points, the figures, then the
// playground rises into place as if it were being racked.
function chapters() {
    $$('.chapter').forEach((ch) => {
        const st = (el, start = 'top 85%') => ({ trigger: el, start, once: true });
        const chip = $('.ch-kicker b', ch);
        if (chip) gsap.from(chip, { scale: 0.6, opacity: 0, duration: T.reveal, ease: 'back.out(1.6)', transformOrigin: '0% 50%', scrollTrigger: st(chip, 'top 90%') });
        const pts = $$('.points li', ch);
        if (pts.length) gsap.from(pts, { x: -RISE * 1.5, opacity: 0, duration: T.reveal, ease: E.enter, stagger: 0.07, scrollTrigger: st(pts[0], 'top 90%') });
        const figs = $$('.metrics div', ch);
        if (figs.length) gsap.from(figs, { y: RISE * 1.5, opacity: 0, duration: T.reveal, ease: E.enter, stagger: 0.08, scrollTrigger: st(figs[0], 'top 92%') });
        const play = $('.play', ch);
        if (play) gsap.from(play, { y: 64, scale: 0.96, opacity: 0, duration: 1, ease: 'expo.out', transformOrigin: '50% 0%', scrollTrigger: st(play, 'top 92%') });
        const hint = $('.play-hint', ch);
        if (hint) gsap.from(hint, { y: RISE, opacity: 0, duration: T.reveal, ease: E.enter, scrollTrigger: st(hint, 'top 92%') });
    });
    const end = $('.story-end');
    if (end) {
        const ok = $('.ok', end);
        if (ok) gsap.from(ok, { scale: 0.4, opacity: 0, duration: 0.7, ease: 'back.out(2.2)', scrollTrigger: { trigger: end, start: 'top 85%', once: true } });
    }
}

export function initMotion() {
    if (AS.reduce) return;
    smooth();
    headlines();
    heroOut();
    chapters();
    addEventListener('load', () => ScrollTrigger.refresh());
}
