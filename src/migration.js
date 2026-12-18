// Stop 05: the staged Azure → GCP cutover, step by step, with a rollback at every step.
import { AS, $, $$ } from './as.js';
import { spring } from './spring.js';

const ROWS = ['compute', 'db', 'cache', 'queue', 'storage', 'jobs'];
const NOTES = [
    '<b>Before.</b> Five services on Azure App Service with Postgres, Redis, Service Bus and Blob. The GCP side is already built and idle: same binaries, different config.',
    '<b>Step 1, database.</b> Database Migration Service replicates ~680 GB of Postgres into Cloud SQL over private IP while Azure keeps serving.',
    '<b>Step 2, traffic.</b> DNS weights shift 10 → 35 → 70 → 100% to Cloud Run and GKE, checked on Grafana at every step. Cache, queue and storage flip by config.',
    '<b>Step 3, jobs.</b> Airflow moves last. A Postgres advisory lock means no DAG can run on both clouds at once: Azure releases it, GCP acquires it.',
    '<b>Step 4, decommission.</b> Azure torn down in Dec 2026. Zero code changes to switch clouds, only config.',
];

const cfg = (gcp) => gcp
    ? '<span class="k">ENV</span>=<span class="v">gcp-prod</span>  <span class="k">CACHE</span>=<span class="v">bigtable</span>  <span class="k">QUEUE</span>=<span class="v">pubsub</span>  <span class="k">STORAGE</span>=<span class="v">gcs</span>  <span class="c"># same binary</span>'
    : '<span class="k">ENV</span>=<span class="v">azure-prod</span>  <span class="k">CACHE</span>=<span class="v">redis</span>  <span class="k">QUEUE</span>=<span class="v">servicebus</span>  <span class="k">STORAGE</span>=<span class="v">blob</span>  <span class="c"># same binary</span>';

export function initMigration() {
    const root = $('#mig');
    if (!root) return;
    const rows = Object.fromEntries(ROWS.map((k) => {
        const r = $(`.mrow[data-k="${k}"]`, root);
        return [k, { az: $('.mbox.az', r), gcp: $('.mbox.gcp', r), link: $('.mlink', r) }];
    }));
    const stepEl = $('#migStep'), cfgEl = $('#migCfg'), pctEl = $('#migPct'), az = $('.tbar .az', root), gc = $('.tbar .gc', root);
    const dbProg = $('#dbProg'), dbTxt = $('#dbTxt'), lockTxt = $('#lockTxt'), note = $('#migNote');
    const dots = $$('.mig-steps i', root), next = $('#migNext'), back = $('#migBack'), replay = $('#migReplay');
    let step = 0, token = 0, busy = false;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, AS.reduce ? 0 : ms); timers.push(t); return t; };
    const cancel = () => { token++; timers.splice(0).forEach(clearTimeout); busy = false; };

    const traffic = (g) => {
        spring(gc, '--p', g / 100, { response: 0.5 });
        pctEl.textContent = `${100 - g}% azure, ${g}% gcp`;
    };
    const db = (gb) => { spring(dbProg, '--p', gb / 680, { response: 0.3 }); dbTxt.textContent = `${Math.round(gb)} / 680 GB`; };

    // the resting state of each step
    const paint = (s) => {
        ROWS.forEach((k) => {
            const r = rows[k];
            const onGcp = k === 'db' ? s >= 1 : k === 'jobs' ? s >= 3 : s >= 2;
            r.az.classList.toggle('on', s < 4 && !(k === 'jobs' && s >= 3));
            r.az.classList.toggle('dead', s >= 4);
            r.gcp.classList.toggle('on', onGcp);
            r.link.classList.remove('flow');
        });
        if (s >= 1 && s < 4) rows.db.link.classList.add('flow');
        traffic(s >= 2 ? 100 : 0);
        db(s >= 1 ? 680 : 0);
        dbTxt.textContent = s >= 1 ? (s >= 4 ? '680 GB, primary' : '680 GB in sync') : '0 / 680 GB';
        lockTxt.textContent = s >= 3 ? 'lock held by gcp' : 'lock held by azure';
        cfgEl.innerHTML = cfg(s >= 2);
        stepEl.textContent = `step ${s}/4`;
        dots.forEach((d, i) => d.classList.toggle('done', i < s));
        note.innerHTML = NOTES[s];
        next.disabled = s >= 4; back.disabled = s <= 0;
        next.textContent = s >= 4 ? 'Done' : 'Next step';
    };

    // animated transitions into a step
    const animate = (s, done) => {
        const my = ++token;
        busy = true;
        const ok = () => my === token;
        stepEl.textContent = `step ${s}/4`;
        dots.forEach((d, i) => d.classList.toggle('done', i < s));
        note.innerHTML = NOTES[s];
        const end = () => { if (!ok()) return; busy = false; paint(s); done?.(); };
        if (s === 1) {
            rows.db.link.classList.add('flow');
            rows.db.gcp.classList.add('on');
            const t0 = performance.now(), dur = AS.reduce ? 1 : 2400;
            const run = (t) => {
                if (!ok()) return;
                const p = Math.min(1, (t - t0) / dur);
                db(680 * (1 - Math.pow(1 - p, 2)));
                if (p < 1) requestAnimationFrame(run); else later(end, 250);
            };
            requestAnimationFrame(run);
        } else if (s === 2) {
            ['compute', 'cache', 'queue', 'storage'].forEach((k) => { rows[k].link.classList.add('flow'); rows[k].gcp.classList.add('on'); });
            cfgEl.innerHTML = cfg(true);
            [10, 35, 70, 100].forEach((g, i) => later(() => ok() && traffic(g), 200 + i * 650));
            later(end, 200 + 4 * 650);
        } else if (s === 3) {
            rows.jobs.link.classList.add('flow');
            lockTxt.textContent = 'azure releasing lock…';
            later(() => { if (!ok()) return; rows.jobs.az.classList.remove('on'); lockTxt.textContent = 'gcp acquiring lock…'; }, 700);
            later(() => { if (!ok()) return; rows.jobs.gcp.classList.add('on'); }, 1300);
            later(end, 1600);
        } else if (s === 4) {
            ROWS.forEach((k, i) => later(() => { if (!ok()) return; rows[k].az.classList.remove('on'); rows[k].az.classList.add('dead'); }, i * 160));
            later(end, ROWS.length * 160 + 200);
        } else end();
    };

    next.addEventListener('click', () => {
        if (step >= 4) return;
        if (busy) { cancel(); paint(step); }
        step++;
        animate(step);
    });
    back.addEventListener('click', () => {
        if (step <= 0) return;
        cancel();
        step--;
        paint(step);
        note.innerHTML = `<b>Rolled back to step ${step}.</b> ${NOTES[step].replace(/<b>.*?<\/b>\s*/, '')}`;
    });
    const replayAll = () => {
        cancel();
        step = 0;
        paint(0);
        const chain = () => {
            if (step >= 4) return;
            step++;
            animate(step, () => later(chain, 900));
        };
        later(chain, 700);
    };
    replay.addEventListener('click', replayAll);
    AS.mig = { replay: replayAll };
    paint(0);
}
