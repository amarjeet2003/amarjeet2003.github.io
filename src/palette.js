// ⌘K command palette.
import { AS, $, $$, esc, EMAIL } from './as.js';

const RESUME = '/AmarjeetS_SWE_Resume.pdf';
const open = (u) => window.open(u, '_blank', 'noopener');

function items() {
    const go = (id) => () => AS.go(id);
    return [
        { g: 'Jump to', ic: '↑', t: 'Top', k: 'home hero start', run: () => (AS.lenis ? AS.lenis.scrollTo(0) : scrollTo({ top: 0, behavior: 'smooth' })) },
        { g: 'Jump to', ic: '01', t: 'Stop 01 · Ingest', k: 'queue service bus pubsub dlq events', run: go('ingest') },
        { g: 'Jump to', ic: '02', t: 'Stop 02 · Match', k: 'matcher embeddings gemini ai cosine', run: go('match') },
        { g: 'Jump to', ic: '03', t: 'Stop 03 · Serve', k: 'gke kubernetes cluster hpa pods', run: go('serve') },
        { g: 'Jump to', ic: '04', t: 'Stop 04 · Observe', k: 'incident prometheus grafana logs', run: go('observe') },
        { g: 'Jump to', ic: '05', t: 'Stop 05 · Migrate', k: 'azure gcp cutover migration', run: go('migrate') },
        { g: 'Jump to', ic: '06', t: 'Stop 06 · Analyze', k: 'pulse etl airflow bigquery', run: go('analyze') },
        { g: 'Jump to', ic: '§', t: 'Experience', k: 'git log career work jobs', run: go('experience') },
        { g: 'Jump to', ic: '§', t: 'Stack', k: 'skills tools tech', run: go('stack') },
        { g: 'Jump to', ic: '§', t: 'Projects', k: 'rentease universe builds', run: go('projects') },
        { g: 'Jump to', ic: '§', t: 'About', k: 'readme bio', run: go('about') },
        { g: 'Jump to', ic: '§', t: 'Contact', k: 'hire email', run: go('contact') },
        { g: 'Actions', ic: '✕', t: 'Kill a random pod', k: 'chaos kubectl delete', hint: 'stop 03', run: () => { AS.go('serve'); setTimeout(() => AS.cluster?.kill(), 900); } },
        { g: 'Actions', ic: '🐒', t: 'Toggle chaos monkey', k: 'chaos random kill', hint: 'stop 03', run: () => { AS.go('serve'); setTimeout(() => AS.cluster?.chaos(), 700); } },
        { g: 'Actions', ic: '⇡', t: 'Traffic spike ×1.8', k: 'load rps', hint: 'stop 03', run: () => { AS.go('serve'); setTimeout(() => AS.cluster?.spike(), 700); } },
        { g: 'Actions', ic: '↻', t: 'Replay the Azure → GCP cutover', k: 'migration', hint: 'stop 05', run: () => { AS.go('migrate'); setTimeout(() => AS.mig?.replay(), 800); } },
        { g: 'Actions', ic: '⏱', t: 'Race before / after again', k: 'performance faster', hint: 'stop 06', run: () => { AS.go('analyze'); setTimeout(() => AS.races?.(), 800); } },
        { g: 'Actions', ic: '>_', t: 'Open terminal', k: 'shell console cli', hint: '~', run: () => AS.term?.open() },
        { g: 'Actions', ic: '◐', t: 'Toggle light / dark', k: 'theme mode', run: () => AS.toggleTheme($('#themeBtn')) },
        { g: 'Actions', ic: '@', t: 'Copy email address', k: 'contact', run: () => AS.copy(EMAIL, 'Email copied · ' + EMAIL) },
        { g: 'Links', ic: '↗', t: 'Résumé (PDF)', k: 'cv resume', run: () => open(RESUME) },
        { g: 'Links', ic: '↗', t: 'GitHub', k: 'code repos', run: () => open('https://github.com/amarjeet2003') },
        { g: 'Links', ic: '↗', t: 'LinkedIn', k: 'profile', run: () => open('https://www.linkedin.com/in/amarjeet2003/') },
        { g: 'Links', ic: '✉', t: 'Email me', k: 'mail', run: () => { location.href = 'mailto:' + EMAIL; } },
    ];
}

function score(q, s) {
    if (!q) return 1;
    s = s.toLowerCase();
    const i = s.indexOf(q);
    if (i >= 0) return 100 - i;
    let pos = 0, sc = 0;
    for (const ch of q) {
        const j = s.indexOf(ch, pos);
        if (j < 0) return 0;
        sc += j === pos ? 3 : 1;
        pos = j + 1;
    }
    return sc;
}

export function initPalette() {
    const pal = $('#palette'), input = $('#paletteInput'), list = $('#paletteList');
    if (!pal) return;
    const all = items();
    let shown = [], sel = 0, prevFocus = null;

    const render = () => {
        const q = input.value.trim().toLowerCase();
        shown = all.map((it) => ({ it, s: Math.max(score(q, it.t), score(q, it.k) * 0.6) })).filter((x) => x.s > 0);
        if (q) shown.sort((a, b) => b.s - a.s);
        shown = shown.map((x) => x.it);
        sel = Math.min(sel, Math.max(0, shown.length - 1));
        if (!shown.length) { list.innerHTML = `<li class="pl-empty">No results for “${esc(input.value)}”. Try the terminal: <kbd>~</kbd></li>`; return; }
        let g = '', html = '';
        shown.forEach((it, i) => {
            if (!q && it.g !== g) { g = it.g; html += `<li class="pl-group" role="presentation">${g}</li>`; }
            html += `<li class="pl-item" role="option" id="pl-${i}" data-i="${i}" aria-selected="${i === sel}"><span class="ic">${it.ic}</span><span>${esc(it.t)}</span>${it.hint ? `<span class="hint">${it.hint}</span>` : ''}</li>`;
        });
        list.innerHTML = html;
        input.setAttribute('aria-activedescendant', 'pl-' + sel);
    };
    const move = (d) => {
        if (!shown.length) return;
        sel = (sel + d + shown.length) % shown.length;
        $$('.pl-item', list).forEach((li) => li.setAttribute('aria-selected', +li.dataset.i === sel));
        $(`#pl-${sel}`)?.scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', 'pl-' + sel);
    };
    const show = () => {
        if (!pal.hidden) return;
        AS.term?.close();
        prevFocus = document.activeElement;
        pal.hidden = false; input.value = ''; sel = 0; render();
        AS.lenis?.stop();
        requestAnimationFrame(() => input.focus());
    };
    const hide = () => {
        if (pal.hidden) return;
        pal.hidden = true;
        AS.lenis?.start();
        prevFocus?.focus?.({ preventScroll: true });
    };
    const run = (i) => { const it = shown[i]; if (!it) return; hide(); setTimeout(() => it.run(), 60); };

    input.addEventListener('input', () => { sel = 0; render(); });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); hide(); }
        else if (e.key === 'Tab') e.preventDefault();
    });
    list.addEventListener('pointermove', (e) => {
        const li = e.target.closest('.pl-item');
        if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; $$('.pl-item', list).forEach((x) => x.setAttribute('aria-selected', x === li)); }
    });
    list.addEventListener('click', (e) => { const li = e.target.closest('.pl-item'); if (li) run(+li.dataset.i); });
    pal.addEventListener('mousedown', (e) => { if (e.target === pal) hide(); });

    addEventListener('keydown', (e) => {
        const typing = e.target.closest?.('input, textarea, [contenteditable="true"]');
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? show() : hide(); }
        else if (e.key === '/' && !typing && pal.hidden) { e.preventDefault(); show(); }
    });
    $('#paletteBtn')?.addEventListener('click', show);
    $('#footPalette')?.addEventListener('click', show);
    AS.palette = { open: show, close: hide };
}
