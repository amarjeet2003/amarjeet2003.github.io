// WebGL hero: a field of request "packets" flowing across a living data terrain.
// Rows carry traffic left → right, the cursor lifts and ripples the field.
import {
    WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, ShaderMaterial,
    Points, Color, Vector2, Vector3, Raycaster, Plane, NormalBlending,
} from 'three';
import { AS } from './as.js';

const VERT = /* glsl */`
uniform float uTime;
uniform vec2  uMouse;
uniform float uMouseOn;
uniform float uIntro;
uniform float uPx;
uniform float uSize;
attribute float aRow;
attribute float aSeed;
varying float vHot;
varying float vFade;

float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
    vec3 p = position;
    float t = uTime;

    // gentle terrain
    float h = sin(p.x * 0.33 + t * 0.55) * 0.26
            + sin(p.z * 0.41 - t * 0.42) * 0.22
            + sin((p.x + p.z) * 0.17 + t * 0.28) * 0.34;

    // cursor: a lift plus a ripple
    float d = distance(p.xz, uMouse);
    float bump = exp(-d * d * 0.16) * uMouseOn;
    h += bump * 1.15 + sin(d * 2.1 - t * 3.2) * 0.13 * exp(-d * 0.32) * uMouseOn;

    // traffic: ~1 in 4 rows carries packets moving +x, each with a long tail
    float rh = hash(aRow + 3.7);
    float on = step(0.74, rh);
    float span = 64.0;
    float speed = 3.0 + rh * 7.0;
    float head = mod(t * speed + rh * 97.0, span) - span * 0.5;
    float dx = head - p.x;
    float k = dx > 0.0 ? dx * 0.42 : -dx * 2.6;
    float pk = exp(-k * k) * on;
    // a second, slower packet on some rows
    float head2 = mod(t * speed * 0.63 + rh * 41.0 + 20.0, span) - span * 0.5;
    float dx2 = head2 - p.x;
    float k2 = dx2 > 0.0 ? dx2 * 0.5 : -dx2 * 2.6;
    pk = max(pk, exp(-k2 * k2) * on * step(0.86, rh));

    h += pk * 0.22;
    h *= uIntro;
    p.y += h - (1.0 - uIntro) * 0.6;

    vHot = clamp(max(pk, bump * 0.85), 0.0, 1.0);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    vFade = smoothstep(34.0, 9.0, depth) * smoothstep(0.6, 3.5, depth) * uIntro;
    gl_PointSize = max(1.0, uSize * uPx * (0.75 + aSeed * 0.5 + vHot * 1.8) / depth);
}`;

const FRAG = /* glsl */`
uniform vec3 uBase;
uniform vec3 uHot;
uniform float uOpacity;
varying float vHot;
varying float vFade;
void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, r);
    vec3 col = mix(uBase, uHot, clamp(vHot * 1.4, 0.0, 1.0));
    float a = soft * vFade * uOpacity * (0.42 + vHot * 1.35);
    gl_FragColor = vec4(col, a);
}`;

export function initHeroGL(canvas) {
    if (!canvas) return;
    let renderer;
    try {
        renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { return; }
    if (!renderer.getContext()) return;

    const hero = canvas.closest('.hero');
    const small = Math.min(innerWidth, innerHeight) < 700 || !AS.fine;
    const COLS = small ? 96 : 176, ROWS = small ? 46 : 72, S = 0.31;
    const N = COLS * ROWS;
    const pos = new Float32Array(N * 3), row = new Float32Array(N), seed = new Float32Array(N);
    let i = 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++, i++) {
            pos[i * 3] = (c - COLS / 2) * S + (r % 2) * S * 0.5;
            pos[i * 3 + 1] = 0;
            pos[i * 3 + 2] = 5 - r * S;
            row[i] = r;
            seed[i] = Math.random();
        }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aRow', new BufferAttribute(row, 1));
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1));

    const u = {
        uTime: { value: 0 }, uMouse: { value: new Vector2(0, -6) }, uMouseOn: { value: 0 }, uIntro: { value: AS.reduce ? 1 : 0 },
        uPx: { value: 800 }, uSize: { value: small ? 0.05 : 0.042 }, uBase: { value: new Color() }, uHot: { value: new Color() }, uOpacity: { value: 1 },
    };
    const mat = new ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: NormalBlending });
    const pts = new Points(geo, mat);
    pts.frustumCulled = false;
    const scene = new Scene();
    scene.add(pts);
    const cam = new PerspectiveCamera(48, 1, 0.1, 100);

    const setColors = () => {
        const light = AS.theme() === 'light';
        u.uBase.value.set(light ? '#2A2D33' : '#AEB4BE');
        u.uHot.value.set(AS.c.signal || '#FF5A1F');
        u.uOpacity.value = light ? 0.5 : 0.9;
    };
    setColors();

    const fit = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        u.uPx.value = (h * dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    };
    fit();
    new ResizeObserver(fit).observe(canvas);

    // pointer → point on the ground plane
    const ray = new Raycaster(), plane = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3(), ndc = new Vector2();
    const target = new Vector2(0, -6);
    let lastMove = -1e9, mouseOn = 0;
    addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        if (e.clientY > r.bottom || e.clientY < r.top) return;
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, cam);
        if (ray.ray.intersectPlane(plane, hit)) { target.set(hit.x, hit.z); lastMove = performance.now(); }
    }, { passive: true });

    let visible = true, raf = 0, t = 0, last = 0, intro = AS.reduce ? 1 : 0, started = AS.reduce;
    const place = () => {
        const sp = hero ? Math.min(1, Math.max(0, scrollY / (hero.offsetHeight || 1))) : 0;
        cam.position.set(Math.sin(t * 0.05) * 0.6, 2.35 + sp * 2.2, 8.2 - sp * 1.5);
        cam.lookAt(0, 0.15 - sp * 1.2, -7.5);
        u.uOpacity.value = (AS.theme() === 'light' ? 0.5 : 0.9) * (1 - sp * 0.65);
    };
    const render = () => { place(); renderer.render(scene, cam); };
    const frame = (now) => {
        raf = 0;
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        t += dt;
        if (started) intro = Math.min(1, intro + dt / 2.2);
        u.uIntro.value = 1 - Math.pow(1 - intro, 3);
        u.uTime.value = t;
        const active = now - lastMove < 2200;
        mouseOn += ((active ? 1 : 0) - mouseOn) * Math.min(1, dt * 3);
        u.uMouseOn.value = mouseOn;
        u.uMouse.value.lerp(target, Math.min(1, dt * 6));
        render();
        if (visible && !document.hidden) raf = requestAnimationFrame(frame);
        else last = 0;
    };
    const kick = () => { if (!raf && visible && !document.hidden && !AS.reduce) raf = requestAnimationFrame(frame); };

    new IntersectionObserver((es) => { visible = es[0].isIntersecting; kick(); }).observe(canvas);
    document.addEventListener('visibilitychange', kick);
    AS.on('theme', () => { setColors(); if (AS.reduce) render(); });
    const go = () => { started = true; canvas.classList.add('ready'); };
    if (AS.booted) go(); else AS.on('boot:done', () => setTimeout(go, 300));

    if (AS.reduce) { t = 6; u.uTime.value = t; canvas.classList.add('ready'); render(); addEventListener('resize', () => requestAnimationFrame(render)); }
    else kick();
}
