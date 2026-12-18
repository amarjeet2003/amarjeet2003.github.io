// Stop 03: a simulated GKE deployment with an HPA, a ReplicaSet that heals killed pods,
// Bigtable node autoscaling and request particles from the load balancer.
import { AS, $, clamp, fmt } from './as.js';
import { Surface, loop, spark, alpha } from './canvas.js';
import { spring } from './spring.js';

const CAP = 1000;           // req/s one pod can serve
const TARGET = 0.6;         // HPA cpu target
const MIN = 2, MAX = 12;
const TICK = 250;
const HIST = 60;

const rid = () => 'rm-' + Math.random().toString(36).slice(2, 7).padEnd(5, '0');
const hhmmss = () => new Date().toTimeString().slice(0, 8);

export function initCluster() {
    const root = $('#cluster');
    if (!root) return;
    const podsEl = $('#clPods'), stage = $('#clStage'), cv = $('#clCanvas'), evEl = $('#clEvents'), status = $('#clStatus');
    const rpsIn = $('#rps'), rpsVal = $('#rpsVal');
    const g = { rps: $('#gRps'), p99: $('#gP99'), err: $('#gErr'), pods: $('#gPods'), bt: $('#gBt') };
    const s = { rps: $('#sRps'), p99: $('#sP99'), err: $('#sErr'), pods: $('#sPods') };
    const H = { rps: [], p99: [], err: [], pods: [] };
    const sf = new Surface(cv);

    let pods = [], rps = +rpsIn.value, spikeUntil = 0, burst = 0, chaos = false, chaosT = 0;
    let lowSince = 0, hpaT = 0, btNodes = 2, btT = 0, u = 0, err = 0, p99 = 0, served = 0, replicas = 2;
    const born = Date.now();

    const event = (msg, cls = 'info') => {
        const p = document.createElement('p');
        p.innerHTML = `<span class="t">${hhmmss()}</span><span class="${cls}">${msg}</span>`;
        evEl.appendChild(p);
        while (evEl.children.length > 12) evEl.firstChild.remove();
    };

    const addPod = (ready) => {
        const p = { name: rid(), state: ready ? 'ready' : 'pending', readyAt: Date.now() + 1700 + Math.random() * 900, born: Date.now() };
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pod ' + p.state;
        b.setAttribute('aria-label', `Pod ${p.name}. Activate to kill it.`);
        b.innerHTML = `<b>${p.name}</b><span class="st">${ready ? 'Running' : 'Pending'}</span><span class="cpu"><i></i></span>`;
        b.addEventListener('click', () => kill(p.name));
        p.el = b;
        podsEl.appendChild(b);
        pods.push(p);
        return p;
    };
    const setState = (p, st, label) => {
        p.state = st;
        p.el.className = 'pod ' + st;
        p.el.querySelector('.st').textContent = label;
    };
    const live = () => pods.filter((p) => p.state === 'ready' || p.state === 'pending');
    const ready = () => pods.filter((p) => p.state === 'ready');
    const eff = () => rps * (Date.now() < spikeUntil ? 1.8 : 1);

    function kill(name) {
        const p = name ? pods.find((x) => x.name === name && (x.state === 'ready' || x.state === 'pending')) : ready()[(Math.random() * ready().length) | 0];
        if (!p) return null;
        setState(p, 'killed', 'OOMKilled, deleted');
        burst += 0.006 + (u > 0.85 ? 0.01 : 0);
        event(`pod/${p.name} deleted`, 'bad');
        setTimeout(() => { p.el.remove(); pods = pods.filter((x) => x !== p); layout(); }, 900);
        // the ReplicaSet notices at once: replica count never drops, so the HPA doesn't double-scale
        const n = addPod(false);
        event(`replicaset: created pod/${n.name} to replace it`, 'warn');
        layout();
        return p.name;
    }

    // pod centres (relative to the stage) for the particle targets
    let slots = [];
    const layout = () => {
        const sr = stage.getBoundingClientRect();
        slots = pods.map((p) => {
            const r = p.el.getBoundingClientRect();
            return { p, x: r.left - sr.left + r.width / 2, y: r.top - sr.top };
        });
    };

    const tick = () => {
        const now = Date.now(), e = eff();
        // pending → ready
        pods.forEach((p) => {
            if (p.state === 'pending' && now >= p.readyAt) { setState(p, 'ready', 'Running'); event(`pod/${p.name} startup probe passed → Ready`, 'ok'); }
        });
        const rd = ready().length;
        const cap = rd * CAP;
        u = cap ? e / cap : 9;
        err = u > 1 ? Math.min(0.6, (u - 1) * 0.5) : 0;
        err = Math.min(0.9, err + burst);
        burst *= 0.55;
        if (burst < 1e-4) burst = 0;
        served = e * (1 - err);
        let base = 4 + 4 * Math.min(u, 0.7);
        if (u > 0.7) base += 60 * Math.pow(Math.min(u, 1) - 0.7, 2);
        if (u > 1) base += 180 * (u - 1);
        p99 = Math.min(2000, base * (1 + (Math.random() - 0.5) * 0.06));

        // HPA every 1.5 s
        hpaT += TICK;
        if (hpaT >= 1500) {
            hpaT = 0;
            const desired = clamp(Math.ceil(e / (CAP * TARGET)), MIN, MAX);
            const have = live().length;
            if (desired > have) {
                for (let i = have; i < desired; i++) addPod(false);
                event(`hpa: cpu ${Math.round(Math.min(u, 3) * 100)}% / ${TARGET * 100}% → scaled to ${desired}`, 'warn');
                lowSince = 0; replicas = desired;
            } else if (desired < have) {
                if (!lowSince) lowSince = now;
                if (now - lowSince >= 4500) {
                    const victims = [...pods.filter((p) => p.state === 'pending'), ...ready().slice().reverse()].slice(0, Math.min(2, have - desired));
                    victims.forEach((p) => { setState(p, 'terminating', 'Terminating'); setTimeout(() => { p.el.remove(); pods = pods.filter((x) => x !== p); layout(); }, 650); });
                    replicas = have - victims.length;
                    event(`hpa: load dropped → scaled down to ${replicas}`, 'info');
                    lowSince = now;
                }
            } else { lowSince = 0; replicas = have; }
        }
        // Bigtable autoscaling
        btT += TICK;
        if (btT >= 2500) {
            btT = 0;
            const want = clamp(Math.ceil(e / 2000) + 1, 2, 6);
            if (want !== btNodes) {
                btNodes += Math.sign(want - btNodes);
                event(`bigtable: autoscaler → ${btNodes} nodes`, 'info');
            }
        }
        // chaos monkey, only while you can see it
        if (chaos && AS.loopVisible(cv)) {
            chaosT -= TICK;
            if (chaosT <= 0) { chaosT = 2600 + Math.random() * 2200; if (ready().length > 1) kill(); }
        }

        // readouts
        const cls = (el, warn, bad) => { el.parentElement.classList.toggle('warn', warn && !bad); el.parentElement.classList.toggle('bad', bad); };
        g.rps.textContent = fmt(served);
        g.p99.textContent = p99 < 100 ? p99.toFixed(1) : fmt(p99);
        g.err.textContent = (err * 100).toFixed(2);
        g.pods.textContent = `${rd}/${Math.max(replicas, live().length)}`;
        g.bt.textContent = btNodes;
        cls(g.p99, p99 > 10, p99 > 40);
        cls(g.err, err > 0.001, err > 0.01);
        cls(g.pods, rd < live().length, rd === 0);
        const health = err > 0.01 || p99 > 40 ? ['bad', 'overloaded'] : err > 0.001 || p99 > 10 ? ['warn', 'degraded'] : ['', 'healthy'];
        status.className = 'live ' + health[0];
        status.textContent = health[1];
        pods.forEach((p) => {
            const i = p.el.querySelector('.cpu i');
            const v = p.state === 'ready' ? Math.min(1.2, u * (0.92 + Math.random() * 0.16)) : 0;
            spring(i, '--p', Math.min(1, v), { response: 0.45 });
            i.className = v > 1 ? 'max' : v > 0.75 ? 'hot' : '';
        });
        const push = (a, v) => { a.push(v); if (a.length > HIST) a.shift(); };
        push(H.rps, served); push(H.p99, p99); push(H.err, err * 100); push(H.pods, rd);
        if (AS.loopVisible(cv)) {
            const c = AS.c;
            spark(s.rps, H.rps, c.signal, { n: HIST, max: 11000 });
            spark(s.p99, H.p99, p99 > 40 ? c.red : p99 > 10 ? c.amber : c.mint, { n: HIST, floor: 20, limit: 10 });
            spark(s.err, H.err, err > 0.01 ? c.red : c.amber, { n: HIST, floor: 2 });
            spark(s.pods, H.pods, c.cobalt, { n: HIST, max: MAX, min: 0 });
        }
    };

    // particles
    const parts = [];
    let acc = 0;
    const draw = (dt) => {
        const { ctx, w } = sf, c = AS.c;
        sf.clear();
        const e = eff();
        acc += dt * clamp(e / 22, 3, 260);
        const lbx = w / 2, lby = 34;
        const targets = slots.filter((x) => x.p.state === 'ready' || x.p.state === 'killed');
        while (acc >= 1 && parts.length < 420 && targets.length && !AS.reduce) {
            acc -= 1;
            const t = targets[(Math.random() * targets.length) | 0];
            parts.push({ x0: lbx + (Math.random() - 0.5) * 30, y0: lby, x1: t.x + (Math.random() - 0.5) * 24, y1: t.y + 2, t: 0, d: 0.5 + Math.random() * 0.3, bad: t.p.state === 'killed' || Math.random() < err, p: t.p });
        }
        if (acc > 1) acc = 1;
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.t += dt / p.d;
            if (p.t >= 1) { parts.splice(i, 1); continue; }
            const k = p.t, cx = (p.x0 + p.x1) / 2, cy = p.y0 + 30;
            let x = (1 - k) * (1 - k) * p.x0 + 2 * (1 - k) * k * cx + k * k * p.x1;
            let y = (1 - k) * (1 - k) * p.y0 + 2 * (1 - k) * k * cy + k * k * p.y1;
            if (p.bad && k > 0.7) y += (k - 0.7) * 60;
            ctx.fillStyle = p.bad ? alpha(c.red, 1 - Math.max(0, k - 0.7) * 3) : alpha(c.signal, 0.35 + 0.6 * (1 - k));
            ctx.beginPath(); ctx.arc(x, y, p.bad ? 2 : 1.6, 0, 7); ctx.fill();
        }
    };
    loop(cv, draw);
    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(stage);

    rpsIn.addEventListener('input', () => { rps = +rpsIn.value; rpsVal.textContent = fmt(rps); });
    $('#killPod')?.addEventListener('click', () => kill());
    const chaosBtn = $('#chaosMode');
    const setChaos = (on) => {
        chaos = on; chaosT = 600;
        chaosBtn.setAttribute('aria-pressed', on);
        chaosBtn.textContent = `Chaos monkey: ${on ? 'on' : 'off'}`;
        event(on ? 'chaos monkey released' : 'chaos monkey caught', on ? 'warn' : 'info');
    };
    chaosBtn?.addEventListener('click', () => setChaos(!chaos));
    $('#spike')?.addEventListener('click', () => { spikeUntil = Date.now() + 6000; event(`traffic spike ×1.8 → ${fmt(rps * 1.8)} req/s for 6 s`, 'warn'); });

    for (let i = 0; i < 2; i++) addPod(true);
    event('deployment/room-mapping: 2/2 replicas available', 'ok');
    requestAnimationFrame(layout);
    // the simulation pauses while it is off screen or the tab is hidden
    setInterval(() => { if (!document.hidden && AS.loopVisible(cv)) tick(); }, TICK);
    tick();

    AS.cluster = {
        kill: (name) => kill(name),
        chaos: () => setChaos(!chaos),
        spike: () => $('#spike')?.click(),
        pods: () => pods.filter((p) => p.state !== 'killed').map((p) => ({ name: p.name, ready: p.state === 'ready', status: p.state === 'ready' ? 'Running' : p.state === 'pending' ? 'ContainerCreating' : 'Terminating', age: Math.floor((Date.now() - Math.max(born, p.born)) / 1000) })),
        hpa: () => ({ cpu: Math.round(Math.min(u, 3) * 100), replicas: live().length }),
    };
}
