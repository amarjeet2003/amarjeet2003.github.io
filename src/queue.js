// Stop 01: producers → queue → consumers, with retries, a DLQ, and idempotent upserts.
import { AS, $, FONT_MONO } from './as.js';
import { Surface, loop, rr, alpha } from './canvas.js';

const SUPPLIERS = ['expedia', 'derbysoft', 'tgx'];
const MAX_DELIVERY = 3;

export function initQueue() {
    const cv = $('#qCanvas');
    if (!cv) return;
    const sf = new Surface(cv);
    const el = { ok: $('#qOk'), retry: $('#qRetry'), dup: $('#qDup'), dlq: $('#qDlq'), log: $('#qLog') };
    const st = { ok: 0, retry: 0, dup: 0 };
    const msgs = [], queue = [], dlq = [];
    const workers = [0, 1, 2].map((i) => ({ i, msg: null, t: 0, need: 0, flash: 0, fail: 0 }));
    let seq = 4810, batchT = 0.4, lastOkId = null, dbFlash = 0, dbDup = 0, pending = [];

    // layout in CSS px, recomputed on each frame from the surface size
    const L = () => {
        const w = sf.w, h = sf.h, narrow = w < 440;
        return {
            w, h, narrow,
            px: narrow ? 30 : 46,
            prod: SUPPLIERS.map((_, i) => h * (0.2 + i * 0.22)),
            qx0: w * (narrow ? 0.2 : 0.24), qx1: w * (narrow ? 0.58 : 0.6), qy: h * 0.42,
            wx: w * (narrow ? 0.72 : 0.74), wy: [h * 0.2, h * 0.42, h * 0.64],
            dbx: w * (narrow ? 0.93 : 0.92), dby: h * 0.42,
            dlqx: w * 0.41, dlqy: h * 0.84,
        };
    };

    const log = (html, cls) => { el.log.innerHTML = `<span class="${cls || 'info'}">${html}</span>`; };
    const stats = () => {
        el.ok.textContent = st.ok.toLocaleString(); el.retry.textContent = st.retry; el.dup.textContent = st.dup; el.dlq.textContent = dlq.length;
        el.dlq.classList.toggle('has', dlq.length > 0); el.dup.classList.toggle('has', st.dup > 0);
    };

    const make = (kind, src, id) => {
        const l = L();
        const s = src ?? (Math.random() * 3) | 0;
        const m = { id: id ?? ++seq, kind, src: s, x: l.px + 30, y: l.prod[s], tx: 0, ty: 0, state: 'toQueue', tries: 0, a: 1 };
        msgs.push(m);
        return m;
    };
    const enqueue = (m) => { m.state = 'queued'; queue.push(m); };

    const slot = (l, i) => [l.qx1 - 12 - i * Math.min(16, (l.qx1 - l.qx0 - 24) / Math.max(1, queue.length)), l.qy];
    const speed = 420;
    const moveTo = (m, x, y, dt, v = speed) => {
        const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy);
        if (d < v * dt || d < 0.5) { m.x = x; m.y = y; return true; }
        m.x += (dx / d) * v * dt; m.y += (dy / d) * v * dt;
        return false;
    };

    const step = (dt) => {
        const l = L();
        // producers batch their sends
        batchT -= dt;
        if (batchT <= 0) {
            batchT = 1.0 + Math.random() * 0.5;
            const src = (Math.random() * 3) | 0, n = 2 + ((Math.random() * 3) | 0);
            for (let i = 0; i < n; i++) pending.push({ at: i * 0.08, src });
        }
        for (let i = pending.length - 1; i >= 0; i--) {
            pending[i].at -= dt;
            if (pending[i].at <= 0) { make('ok', pending[i].src); pending.splice(i, 1); }
        }
        // free workers take from the head
        for (const w of workers) {
            w.flash = Math.max(0, w.flash - dt); w.fail = Math.max(0, w.fail - dt);
            if (!w.msg && queue.length) {
                const m = queue.shift();
                m.state = 'toWorker'; w.msg = m; w.t = 0; w.need = 0.55 + Math.random() * 0.35; m.w = w;
            }
        }
        dbFlash = Math.max(0, dbFlash - dt); dbDup = Math.max(0, dbDup - dt);

        for (let i = msgs.length - 1; i >= 0; i--) {
            const m = msgs[i];
            if (m.state === 'toQueue') {
                const [x, y] = slot(l, queue.length);
                if (moveTo(m, Math.max(l.qx0 + 8, x), l.qy, dt)) enqueue(m);
            } else if (m.state === 'queued') {
                const [x, y] = slot(l, queue.indexOf(m));
                moveTo(m, x, y, dt, 260);
            } else if (m.state === 'toWorker') {
                if (moveTo(m, l.wx, l.wy[m.w.i], dt)) m.state = 'proc';
            } else if (m.state === 'proc') {
                const w = m.w;
                w.t += dt;
                m.x = l.wx; m.y = l.wy[w.i];
                if (w.t >= w.need) {
                    w.msg = null;
                    if (m.kind === 'poison') {
                        m.tries++; st.retry++; w.fail = 0.5;
                        if (m.tries >= MAX_DELIVERY) {
                            m.state = 'toDlq';
                            log(`msg #${m.id} failed schema validation ${MAX_DELIVERY}/${MAX_DELIVERY} → <b>dead-lettered</b>, nothing lost`, 'bad');
                        } else {
                            m.state = 'toQueue';
                            log(`msg #${m.id} failed schema validation · abandoned → redelivery ${m.tries}/${MAX_DELIVERY}`, 'warn');
                        }
                    } else {
                        m.state = 'toDb'; w.flash = 0.35;
                    }
                }
            } else if (m.state === 'toDb') {
                if (moveTo(m, l.dbx, l.dby, dt)) {
                    if (m.kind === 'dup') { st.dup++; dbDup = 0.6; log(`duplicate #${m.id} → <b>upsert no-op</b>, row unchanged (idempotent)`, 'ok'); }
                    else {
                        st.ok++; dbFlash = 0.25; lastOkId = m.id;
                        if (m.kind === 'fixed') log(`replayed #${m.id} from the DLQ → processed ✓`, 'ok');
                    }
                    m.state = 'fade';
                }
            } else if (m.state === 'toDlq') {
                const i2 = dlq.length;
                if (moveTo(m, l.dlqx - 26 + (i2 % 5) * 13, l.dlqy + 2 - Math.floor(i2 / 5) * 4, dt, 300)) { m.state = 'dlq'; dlq.push(m); }
            } else if (m.state === 'fade') {
                m.a -= dt * 4;
                if (m.a <= 0) msgs.splice(i, 1);
            }
        }
        stats();
    };

    const draw = (dt) => {
        step(dt);
        const { ctx } = sf, l = L(), c = AS.c;
        sf.clear();
        ctx.font = `500 9.5px ${FONT_MONO}`; ctx.textBaseline = 'middle';

        // links
        ctx.strokeStyle = alpha(c.ink, 0.12); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
        ctx.beginPath();
        l.prod.forEach((y) => { ctx.moveTo(l.px + 30, y); ctx.lineTo(l.qx0, l.qy); });
        l.wy.forEach((y) => { ctx.moveTo(l.qx1, l.qy); ctx.lineTo(l.wx - 30, y); ctx.moveTo(l.wx + 30, y); ctx.lineTo(l.dbx - 18, l.dby); });
        ctx.stroke();
        ctx.strokeStyle = alpha(c.red, 0.3); ctx.beginPath(); ctx.moveTo(l.wx - 10, l.wy[2] + 16); ctx.lineTo(l.dlqx + 30, l.dlqy - 6); ctx.stroke();
        ctx.setLineDash([]);

        // producers
        ctx.textAlign = 'center';
        SUPPLIERS.forEach((s, i) => {
            const y = l.prod[i];
            ctx.fillStyle = c.panel2; rr(ctx, l.px - 30 + 4, y - 11, 56, 22, 6); ctx.fill();
            ctx.strokeStyle = c.line2; ctx.stroke();
            ctx.fillStyle = c.ink2; ctx.fillText(l.narrow ? s.slice(0, 5) : s, l.px + 2, y);
        });
        // queue lane
        ctx.fillStyle = alpha(c.ink, 0.03); rr(ctx, l.qx0, l.qy - 15, l.qx1 - l.qx0, 30, 8); ctx.fill();
        ctx.strokeStyle = c.line2; ctx.stroke();
        ctx.fillStyle = c.muted; ctx.textAlign = 'left';
        ctx.fillText(l.narrow ? 'topic' : 'service bus → pub/sub', l.qx0 + 2, l.qy - 26);
        ctx.textAlign = 'right'; ctx.fillText(`depth ${queue.length}`, l.qx1, l.qy + 26);
        // workers
        ctx.textAlign = 'center';
        workers.forEach((w) => {
            const y = l.wy[w.i];
            ctx.fillStyle = w.fail ? alpha(c.red, 0.18) : w.flash ? alpha(c.mint, 0.14) : c.panel2;
            rr(ctx, l.wx - 30, y - 15, 60, 30, 7); ctx.fill();
            ctx.strokeStyle = w.fail ? c.red : w.msg ? c.signal : c.line2; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = c.muted; ctx.fillText(`worker-${w.i + 1}`, l.wx, y - 23);
            if (w.msg) {
                ctx.fillStyle = alpha(c.ink, 0.1); ctx.fillRect(l.wx - 22, y + 9, 44, 2);
                ctx.fillStyle = c.signal; ctx.fillRect(l.wx - 22, y + 9, 44 * Math.min(1, w.t / w.need), 2);
            }
        });
        // postgres
        const dx = l.dbx, dy = l.dby;
        ctx.fillStyle = dbDup ? alpha(c.amber, 0.25) : dbFlash ? alpha(c.mint, 0.25) : c.panel2;
        ctx.strokeStyle = dbDup ? c.amber : dbFlash ? c.mint : c.line2;
        ctx.beginPath(); ctx.ellipse(dx, dy - 14, 17, 5, 0, 0, 7); ctx.moveTo(dx - 17, dy - 14); ctx.lineTo(dx - 17, dy + 14);
        ctx.ellipse(dx, dy + 14, 17, 5, 0, Math.PI, 0, true); ctx.lineTo(dx + 17, dy - 14); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(dx, dy - 14, 17, 5, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = c.muted; ctx.fillText('postgres', dx, dy + 32);
        if (!l.narrow) ctx.fillText('upsert', dx, dy - 30);
        // dlq
        ctx.fillStyle = dlq.length ? alpha(c.red, 0.08) : 'transparent';
        rr(ctx, l.dlqx - 36, l.dlqy - 14, 72, 28, 7); ctx.fill();
        ctx.strokeStyle = dlq.length ? c.red : alpha(c.red, 0.4); ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = dlq.length ? c.red : c.muted; ctx.textAlign = 'left'; ctx.fillText('DLQ', l.dlqx + 42, l.dlqy);

        // messages
        for (const m of msgs) {
            const col = m.kind === 'poison' ? c.red : m.kind === 'dup' ? c.amber : m.kind === 'fixed' ? c.cobalt : m.state === 'toDb' || m.state === 'fade' ? c.mint : c.ink2;
            ctx.globalAlpha = Math.max(0, m.a);
            ctx.fillStyle = col;
            rr(ctx, m.x - 6, m.y - 4, 12, 8, 2.5); ctx.fill();
            if (m.kind !== 'ok' && m.state !== 'dlq') { ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0; }
            if (m.kind === 'poison' && m.tries && m.state !== 'dlq') { ctx.fillStyle = c.red; ctx.font = `600 8px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.fillText('×' + m.tries, m.x, m.y - 10); ctx.font = `500 9.5px ${FONT_MONO}`; }
        }
        ctx.globalAlpha = 1;
    };
    loop(cv, draw);

    $('#qPoison')?.addEventListener('click', () => {
        const m = make('poison');
        log(`supplier ${SUPPLIERS[m.src]} sent malformed msg #${m.id} (missing room_code)…`, 'bad');
    });
    $('#qDupBtn')?.addEventListener('click', () => {
        const id = lastOkId ?? seq;
        make('dup', null, id);
        log(`redelivered msg #${id} again (at-least-once delivery)…`, 'warn');
    });
    $('#qReplay')?.addEventListener('click', () => {
        if (!dlq.length) { log('DLQ is empty: nothing to replay.', 'info'); return; }
        log(`schema patched · replaying ${dlq.length} message${dlq.length > 1 ? 's' : ''} from the DLQ…`, 'info');
        dlq.splice(0).forEach((m, i) => setTimeout(() => { m.kind = 'fixed'; m.tries = 0; m.state = 'toQueue'; }, i * 120));
    });
}
