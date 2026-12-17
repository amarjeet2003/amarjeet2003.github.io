// Scroll choreography: Lenis smooth scroll driven by GSAP's ticker, split-text
// headline reveals, hero scroll-out, velocity-skewed ticker, variable-font footer.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { AS, $, $$, clamp } from './as.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

function smooth() {
    const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, smoothWheel: true, anchors: false });
    AS.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    if (document.documentElement.classList.contains('boot-on')) {
        lenis.stop();
        AS.on('boot:done', () => setTimeout(() => lenis.start(), 600));
    }
    return lenis;
}

function headlines() {
    const run = () => {
        $$('.sec-title, .contact h2').forEach((el) => {
            SplitText.create(el, {
                type: 'lines, words',
                mask: 'lines',
                linesClass: 'split-line',
                autoSplit: true,
                onSplit: (self) => gsap.from(self.words, {
                    yPercent: 110, rotate: 4, duration: 1.05, ease: 'expo.out', stagger: 0.035,
                    scrollTrigger: { trigger: el, start: 'top 88%', once: true },
                }),
            });
        });
        $$('.chapter h3').forEach((el) => {
            SplitText.create(el, {
                type: 'words', mask: 'words', autoSplit: true,
                onSplit: (self) => gsap.from(self.words, {
                    yPercent: 105, duration: 0.9, ease: 'expo.out', stagger: 0.04,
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
    const st = { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.6 };
    // only animate opacity on elements that are not .reveal targets, or the tween captures their hidden start state
    gsap.to('.hero > .container', { opacity: 0.15, ease: 'none', scrollTrigger: st });
    gsap.to('.hero-copy', { yPercent: -14, ease: 'none', scrollTrigger: st });
    gsap.to('.sysmap', { y: -60, rotateX: 14, scale: 0.94, transformPerspective: 900, transformOrigin: '50% 100%', ease: 'none', scrollTrigger: st });
    gsap.to('.scroll-cue', { opacity: 0, ease: 'none', scrollTrigger: { ...st, end: '15% top' } });
}

function stops() {
    $$('.chapter .stop').forEach((el) => {
        gsap.from(el, { scale: 0.4, rotate: -45, opacity: 0, duration: 0.8, ease: 'back.out(2)', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
    });
    $$('.chapter .metrics div').forEach((el, i) => {
        gsap.from(el, { y: 18, opacity: 0, duration: 0.7, ease: 'power3.out', delay: (i % 3) * 0.08, scrollTrigger: { trigger: el, start: 'top 92%', once: true } });
    });
}

function band(lenis) {
    const el = $('#bandSkew'), track = $('#band');
    if (!el || !track) return;
    const skew = gsap.quickTo(el, 'skewX', { duration: 0.5, ease: 'power3' });
    const anim = track.getAnimations?.()[0];
    let v = 0, rate = 1;
    lenis.on('scroll', ({ velocity }) => { v = velocity; skew(clamp(velocity * -0.35, -12, 12)); });
    // the ticker speeds up with scroll velocity and runs backwards when you scroll up
    gsap.ticker.add(() => {
        v *= 0.92;
        const target = clamp(1 + v * 0.22, -7, 9);
        rate += (target - rate) * 0.08;
        if (anim) anim.playbackRate = Math.abs(rate) < 0.05 ? 0.05 : rate;
    });
}

function footmark() {
    const fm = $('#footmark');
    if (!fm) return;
    // wrap every glyph so each can respond to the cursor via the weight axis
    const wrap = (node) => {
        [...node.childNodes].forEach((n) => {
            if (n.nodeType === 3) {
                const frag = document.createDocumentFragment();
                [...n.textContent].forEach((ch) => { const s = document.createElement('span'); s.className = 'fm-ch'; s.textContent = ch; frag.appendChild(s); });
                n.replaceWith(frag);
            } else if (n.nodeType === 1 && n.tagName !== 'EM') wrap(n);
        });
    };
    wrap(fm);
    const chars = $$('.fm-ch', fm);
    const w = chars.map(() => 380);
    let mx = -9999, my = -9999, lastMove = 0, raf = 0, vis = false, t = 0;
    const tick = () => {
        raf = 0;
        t += 0.016;
        const idle = performance.now() - lastMove > 1800;
        const r = fm.getBoundingClientRect();
        const cx = idle ? r.left + r.width * (0.5 + 0.45 * Math.sin(t * 0.9)) : mx;
        fm.style.setProperty('--mx', (cx - r.left) + 'px');
        fm.style.setProperty('--my', (idle ? r.height * 0.55 : my - r.top) + 'px');
        let moving = false;
        const centers = chars.map((c) => { const b = c.getBoundingClientRect(); return b.left + b.width / 2; });
        chars.forEach((c, i) => {
            const d = Math.abs(centers[i] - cx);
            const target = 300 + 500 * Math.max(0, 1 - d / (r.width * 0.16));
            w[i] += (target - w[i]) * 0.16;
            if (Math.abs(target - w[i]) > 1) moving = true;
            c.style.fontVariationSettings = `"wght" ${w[i].toFixed(0)}, "opsz" 96`;
        });
        if (vis && (moving || idle)) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf && vis) raf = requestAnimationFrame(tick); };
    addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; lastMove = performance.now(); kick(); }, { passive: true });
    new IntersectionObserver((es) => { vis = es[0].isIntersecting; kick(); }).observe(fm);
    gsap.from(fm, { yPercent: 35, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: fm, start: 'top 98%', once: true } });
}

export function initMotion() {
    if (AS.reduce) return;
    const lenis = smooth();
    headlines();
    heroOut();
    stops();
    band(lenis);
    footmark();
    addEventListener('load', () => ScrollTrigger.refresh());
}
