// Motion tokens, the GSAP side of the --t-* / --e-* custom properties in styles.css.
// Durations are in seconds. Every animation on the site picks one of these.
export const T = {
    press: 0.1,    // pointer-down feedback, scale .97
    state: 0.18,   // hover, toggles, selection
    enter: 0.32,   // things arriving, 12px rise
    exit: 0.22,    // things leaving, faster than they came
    reveal: 0.6,   // heading line reveals on scroll
    drill: 0.6,    // drill-in (Flip)
    back: 0.42,    // drill-in return, along the same path
};

export const E = {
    press: 'power1.out',
    state: 'power2.out',
    enter: 'expo.out',
    exit: 'power2.in',
    drill: 'power3.inOut',
    scroll: 'none',
};

export const RISE = 12;       // px an entering element travels
export const SCRUB = 0.6;     // scroll-linked smoothing
export const STAGGER = 0.04;  // between words or rows
