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
        $$('.sec-title, .contact h2, .chapter h3').forEach((el) => {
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
    gsap.to('.sysmap', { y: -40, ease: E.scroll, scrollTrigger: st });
}

function stops() {
    $$('.chapter .metrics div').forEach((el, i) => {
        gsap.from(el, { y: RISE, opacity: 0, duration: T.enter, ease: E.enter, delay: (i % 3) * STAGGER, scrollTrigger: { trigger: el, start: 'top 92%', once: true } });
    });
}

export function initMotion() {
    if (AS.reduce) return;
    smooth();
    headlines();
    heroOut();
    stops();
    addEventListener('load', () => ScrollTrigger.refresh());
}
