// WebGL hero: the live request stream. Requests enter from the left as lime
// streaks, converge on the trace's spans and land at its edge. Everything is
// computed on the GPU from the shared model in trace.js, in canvas pixels.
import {
    WebGLRenderer, Scene, Camera, BufferGeometry, BufferAttribute, ShaderMaterial, Mesh, Points, AdditiveBlending,
} from 'three';
import { AS } from './as.js';

const MAX_ROWS = 8;

const COMMON = /* glsl */`
uniform float uTime;
uniform float uTx;
uniform float uCr;
uniform float uW;
uniform float uH;
uniform float uPad;
uniform float uFade;
uniform float uShare;
uniform float uFocusY;
uniform float uIceRow;
uniform float uRows[${MAX_ROWS}];
attribute vec4 aP;   // row, speed px/s, gap, phase
attribute vec4 aQ;   // y0 (0..1), tail length px, end (0 tail, 1 head), side (-1, 1)
attribute float aS;  // seed
varying float vA;
varying float vIce;

float ease(float t) { return t * t * (3.0 - 2.0 * t); }
float yAt(float x, float y0, float ty) { float k = clamp(x / uTx, 0.0, 1.0); return y0 + (ty - y0) * ease(k); }
vec4 clip(vec2 p) { return vec4(p.x / uW * 2.0 - 1.0, 1.0 - p.y / uH * 2.0, 0.0, 1.0); }

// head position, target y, how far across it is, and its strength
void particle(out vec2 head, out float ty, out float k, out float a) {
    float L = (uTx + uPad) * (1.0 + aP.z);
    float u = mod(aP.w * L + uTime * aP.y, L);
    float hx = uTx - L + u;
    float pull = clamp((uShare - aS) * 8.0, 0.0, 1.0);
    ty = mix(uRows[int(aP.x + 0.5)], uFocusY, pull);
    head = vec2(hx, yAt(hx, aQ.x * uH, ty));
    k = clamp(hx / uTx, 0.0, 1.0);
    // faint behind the headline, brightening over the copy's last stretch into the trace
    float x0 = uCr - 280.0;
    float q = clamp((hx - x0) / max(1.0, uTx - x0), 0.0, 1.0);
    a = (0.09 + 0.86 * pow(q, 1.35)) * uFade * (1.0 + pull * 0.6);
    vIce = step(abs(aP.x - uIceRow), 0.5) * (1.0 - pull);
}
`;

const TRAIL_VERT = /* glsl */`
${COMMON}
void main() {
    vec2 head; float ty, k, a;
    particle(head, ty, k, a);
    vec2 tail = vec2(head.x - aQ.y, yAt(head.x - aQ.y, aQ.x * uH, ty));
    vec2 d = normalize(head - tail + vec2(1e-4, 0.0));
    vec2 n = vec2(-d.y, d.x);
    float w = 0.7 + k * 0.9;
    vec2 p = mix(tail, head, aQ.z) + n * aQ.w * w;
    vA = a * aQ.z;
    gl_Position = clip(p);
}
`;

const TRAIL_FRAG = /* glsl */`
uniform vec3 uLime;
uniform vec3 uIce;
varying float vA;
varying float vIce;
void main() { gl_FragColor = vec4(mix(uLime, uIce, vIce), vA); }
`;

const HEAD_VERT = /* glsl */`
${COMMON}
uniform float uDpr;
void main() {
    vec2 head; float ty, k, a;
    particle(head, ty, k, a);
    vA = a;
    gl_PointSize = (2.0 + 3.0 * k) * uDpr;
    gl_Position = clip(head);
}
`;

const HEAD_FRAG = /* glsl */`
uniform vec3 uLime;
uniform vec3 uIce;
varying float vA;
varying float vIce;
void main() {
    float r = length(gl_PointCoord - 0.5);
    if (r > 0.5) discard;
    vec3 c = mix(mix(uLime, vec3(1.0), 0.65), mix(uIce, vec3(1.0), 0.5), vIce);
    gl_FragColor = vec4(c, vA * smoothstep(0.5, 0.1, r));
}
`;

const rgb = (hex, fb) => {
    const h = (hex || fb).replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function initHeroGL(canvas, trace) {
    if (!canvas || !trace) return null;
    let renderer;
    try {
        renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch (e) {
        return null;
    }
    renderer.setClearColor(0x000000, 0);
    const m = trace.model, n = m.n;

    const uniforms = {
        uTime: { value: 0 }, uTx: { value: 700 }, uCr: { value: 0 }, uW: { value: 1 }, uH: { value: 1 },
        uPad: { value: trace.PAD }, uFade: { value: 1 }, uShare: { value: 0 }, uFocusY: { value: 0 },
        uIceRow: { value: m.iceRow }, uRows: { value: new Array(MAX_ROWS).fill(0) }, uDpr: { value: 1 },
        uLime: { value: rgb(AS.c.signal, '#C8FF3D') }, uIce: { value: rgb(AS.c.mint, '#4FE0C0') },
    };

    // trails: one quad per particle
    const P = new Float32Array(n * 16), Q = new Float32Array(n * 16), S = new Float32Array(n * 4), idx = new Uint32Array(n * 6);
    const corners = [[0, -1], [0, 1], [1, -1], [1, 1]];
    for (let i = 0; i < n; i++) {
        for (let c = 0; c < 4; c++) {
            const o = (i * 4 + c) * 4;
            P.set([m.row[i], m.v[i], m.gap[i], m.phase[i]], o);
            Q.set([m.y0[i], m.len[i], corners[c][0], corners[c][1]], o);
            S[i * 4 + c] = m.seed[i];
        }
        idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    const trailGeo = new BufferGeometry();
    trailGeo.setAttribute('position', new BufferAttribute(new Float32Array(n * 12), 3));
    trailGeo.setAttribute('aP', new BufferAttribute(P, 4));
    trailGeo.setAttribute('aQ', new BufferAttribute(Q, 4));
    trailGeo.setAttribute('aS', new BufferAttribute(S, 1));
    trailGeo.setIndex(new BufferAttribute(idx, 1));

    // heads: one point per particle
    const hP = new Float32Array(n * 4), hQ = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        hP.set([m.row[i], m.v[i], m.gap[i], m.phase[i]], i * 4);
        hQ.set([m.y0[i], m.len[i], 1, 0], i * 4);
    }
    const headGeo = new BufferGeometry();
    headGeo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    headGeo.setAttribute('aP', new BufferAttribute(hP, 4));
    headGeo.setAttribute('aQ', new BufferAttribute(hQ, 4));
    headGeo.setAttribute('aS', new BufferAttribute(m.seed, 1));

    const mat = (vertexShader, fragmentShader) => new ShaderMaterial({
        uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
    });
    const trails = new Mesh(trailGeo, mat(TRAIL_VERT, TRAIL_FRAG));
    const heads = new Points(headGeo, mat(HEAD_VERT, HEAD_FRAG));
    trails.frustumCulled = false;
    heads.frustumCulled = false;
    const scene = new Scene();
    scene.add(trails, heads);
    const cam = new Camera();

    return {
        resize(geo) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            renderer.setPixelRatio(dpr);
            renderer.setSize(geo.W, geo.H, false);
            uniforms.uDpr.value = dpr;
        },
        render(t, geo) {
            if (geo.stacked) { renderer.clear(); return; }
            uniforms.uTime.value = t;
            uniforms.uTx.value = geo.tx;
            uniforms.uCr.value = geo.cr;
            uniforms.uW.value = geo.W;
            uniforms.uH.value = geo.H;
            uniforms.uFade.value = geo.fade;
            uniforms.uShare.value = geo.share || 0;
            uniforms.uFocusY.value = geo.focus >= 0 ? geo.rows[geo.focus] : 0;
            const r = uniforms.uRows.value;
            for (let i = 0; i < MAX_ROWS; i++) r[i] = geo.rows[i] ?? 0;
            renderer.render(scene, cam);
        },
    };
}
