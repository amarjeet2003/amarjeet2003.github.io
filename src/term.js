// The ~ terminal. A tiny shell over the page's own content.
import { AS, $, $$, esc, EMAIL } from './as.js';

const RESUME = '/AmarjeetS_SWE_Resume.pdf';
const SECTIONS = ['top', 'systems', 'ingest', 'match', 'serve', 'observe', 'migrate', 'analyze', 'experience', 'stack', 'projects', 'about', 'contact'];
const STOPS = ['ingest', 'match', 'serve', 'observe', 'migrate', 'analyze'];
const FILES = ['about.md', 'contact.txt', 'resume.pdf', 'systems/'];
const t0 = Date.now();

const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

function chapter(id) {
    const ch = document.getElementById(id);
    if (!ch) return null;
    const lines = [`<span class="w"># ${esc(text($('h3', ch)))}</span>`, `<span class="m">${esc(text($('.problem', ch)))}</span>`, ''];
    $$('.points li', ch).forEach((li) => lines.push(`<span class="c">-</span> ${esc(text(li))}`));
    const m = $$('.metrics div', ch).map((d) => `<span class="y">${esc(text($('b', d)))}</span> ${esc(text($('span', d)))}`);
    if (m.length) lines.push('', m.join('  ·  '));
    lines.push('', `<span class="m">→ open ${id}</span>`);
    return lines.join('\n');
}

const NEOFETCH = () => {
    const up = Math.floor((Date.now() - t0) / 1000);
    return `<span class="c">   ▄▄▄▄▄▄▄▄▄   </span>  <span class="w">amarjeet</span>@<span class="w">portfolio</span>
<span class="c">  █  AS   █▀█  </span>  ────────────────────
<span class="c">  █▄▄▄▄▄▄▄█ █  </span>  <span class="c">role</span>     Software Engineer @ iOL
<span class="c">    ▀▀▀▀▀▀▀▀   </span>  <span class="c">langs</span>    Go, Python, SQL
                   <span class="c">cloud</span>    GCP (GKE, Cloud Run, Bigtable), Azure, AWS
                   <span class="c">data</span>     Postgres, BigQuery, Airflow, Pub/Sub
                   <span class="c">obs</span>      Prometheus, Grafana, Elastic
                   <span class="c">uptime</span>   ${up}s on this page
                   <span class="c">status</span>   <span class="g">open to opportunities</span>`;
};

const HELP = `<span class="w">commands</span>
  <span class="c">help</span>                 this list
  <span class="c">whoami</span>               who built this
  <span class="c">ls</span> [systems]          list files
  <span class="c">cat</span> &lt;file&gt;           read about.md, contact.txt, systems/serve.md …
  <span class="c">open</span> &lt;section&gt;       jump to a section or stop (ingest, serve, stack …)
  <span class="c">kubectl get pods</span>     pods in the stop 03 cluster
  <span class="c">kubectl get hpa</span>      autoscaler status
  <span class="c">kubectl delete pod</span> &lt;name&gt;   go on, kill one
  <span class="c">git log</span>              career, one line per commit
  <span class="c">neofetch</span>             system info
  <span class="c">theme</span> [light|dark]   switch theme
  <span class="c">resume</span> · <span class="c">email</span> · <span class="c">github</span> · <span class="c">linkedin</span>
  <span class="c">sudo hire amarjeet</span>   the important one
  <span class="c">clear</span> · <span class="c">history</span> · <span class="c">exit</span>
<span class="m">tab completes · ↑↓ history · esc closes</span>`;

export function initTerm() {
    const term = $('#term'), out = $('#termOut'), form = $('#termForm'), input = $('#termInput');
    if (!term) return;
    const hist = [];
    let hi = 0, greeted = false, prevFocus = null;

    const print = (html, cls) => {
        const d = document.createElement('div');
        if (cls) d.className = cls;
        d.innerHTML = html;
        out.appendChild(d);
        out.scrollTop = out.scrollHeight;
    };
    const isOpen = () => term.classList.contains('open');
    const open = () => {
        if (isOpen()) return;
        AS.palette?.close();
        prevFocus = document.activeElement;
        term.classList.add('open'); term.setAttribute('aria-hidden', 'false');
        AS.lenis?.stop();
        if (!greeted) {
            greeted = true;
            print(NEOFETCH());
            print(`\n<span class="m">Welcome. Type</span> <span class="c">help</span> <span class="m">to see what you can do. Try</span> <span class="c">kubectl get pods</span><span class="m">.</span>\n`);
        }
        setTimeout(() => input.focus({ preventScroll: true }), 60);
    };
    const close = () => {
        if (!isOpen()) return;
        term.classList.remove('open'); term.setAttribute('aria-hidden', 'true');
        AS.lenis?.start();
        input.blur();
        prevFocus?.focus?.({ preventScroll: true });
    };
    AS.term = { open, close, toggle: () => (isOpen() ? close() : open()) };

    const jump = (id) => { close(); setTimeout(() => (id === 'top' ? (AS.lenis ? AS.lenis.scrollTo(0) : scrollTo(0, 0)) : AS.go(id)), 250); };

    const cmds = {
        help: () => HELP,
        whoami: () => `<span class="w">Amarjeet Singh</span> — software engineer at iOL, Gurgaon.
Builds distributed backend systems in Go and Python: ~5K RPS room mapping on GKE,
~1M events/day pipelines, the iOL Pulse data platform, and the Azure → GCP move.`,
        ls: (a) => {
            if (a[0] && a[0].replace(/\/$/, '') === 'systems') return STOPS.map((s) => `<span class="b">${s}.md</span>`).join('  ');
            return FILES.map((f) => (f.endsWith('/') ? `<span class="c">${f}</span>` : `<span class="b">${f}</span>`)).join('  ');
        },
        cat: (a) => {
            const f = (a[0] || '').replace(/^\.\//, '');
            if (!f) return '<span class="r">cat: missing file operand</span>';
            if (f === 'about.md') return $$('.readme-body p').map((p) => esc(text(p))).join('\n\n');
            if (f === 'contact.txt') return `email     <span class="c">${EMAIL}</span>\ngithub    github.com/amarjeet2003\nlinkedin  linkedin.com/in/amarjeet2003\nbased in  Gurgaon, India · open to backend, platform and data roles`;
            if (f === 'resume.pdf') return '<span class="m">binary file. try</span> <span class="c">resume</span>';
            const m = f.match(/^systems\/(\w+)(\.md)?$/);
            if (m && STOPS.includes(m[1])) return chapter(m[1]);
            return `<span class="r">cat: ${esc(f)}: No such file or directory</span>`;
        },
        open: (a) => {
            const s = (a[0] || '').toLowerCase().replace(/^#|\/$|\.md$/g, '').replace(/^systems\//, '');
            if (!SECTIONS.includes(s)) return `<span class="r">open: unknown section “${esc(s)}”.</span> try: ${SECTIONS.join(', ')}`;
            jump(s);
            return `<span class="m">→ ${s}</span>`;
        },
        kubectl: (a) => {
            const c = AS.cluster;
            if (!c) return '<span class="r">error: cluster unavailable</span>';
            const sub = a.join(' ');
            if (/^get (pods?|po)$/.test(sub)) {
                const rows = c.pods();
                const pad = (s, n) => String(s).padEnd(n);
                return `<span class="m">${pad('NAME', 12)}${pad('READY', 8)}${pad('STATUS', 14)}${pad('RESTARTS', 10)}AGE</span>\n` +
                    rows.map((p) => `${pad(p.name, 12)}${pad(p.ready ? '1/1' : '0/1', 8)}<span class="${p.ready ? 'g' : 'y'}">${pad(p.status, 14)}</span>${pad('0', 10)}${p.age}s`).join('\n') +
                    `\n<span class="m">tip: kubectl delete pod ${rows[0] ? rows[0].name : '&lt;name&gt;'}</span>`;
            }
            if (/^get hpa$/.test(sub)) {
                const h = c.hpa();
                return `<span class="m">NAME           REFERENCE                 TARGETS    MINPODS  MAXPODS  REPLICAS</span>\nroom-mapping   Deployment/room-mapping   ${String(h.cpu + '%/60%').padEnd(11)}2        12       ${h.replicas}`;
            }
            let m = sub.match(/^delete (?:pods?|po) (\S+)$/) || sub.match(/^delete (?:pods?|po)\/(\S+)$/);
            if (m) {
                const name = c.kill(m[1]);
                if (!name) return `<span class="r">Error from server (NotFound): pods "${esc(m[1])}" not found</span>`;
                return `pod "<span class="w">${esc(name)}</span>" deleted\n<span class="m">the ReplicaSet is already replacing it →</span> <span class="c">open serve</span> <span class="m">to watch</span>`;
            }
            return '<span class="m">supported: get pods · get hpa · delete pod &lt;name&gt;</span>';
        },
        git: (a) => {
            if (a[0] !== 'log') return '<span class="m">only</span> <span class="c">git log</span> <span class="m">is wired up here</span>';
            return $$('#glList .cm').map((li, i) => `<span class="y">${esc(text($('.cm-hash', li)))}</span> ${i === 0 ? '<span class="g">(HEAD → main)</span> ' : ''}<span class="b">${esc(text($('.cm-type', li)))}</span> ${esc(text($('.cm-msg', li)))}`).join('\n');
        },
        neofetch: NEOFETCH,
        uptime: () => `up ${Math.floor((Date.now() - t0) / 1000)}s · load average: 5000 rps, 1M events/day, 0 pages`,
        date: () => new Date().toString(),
        ping: (a) => `PING ${esc(a[0] || 'amarjeet')}: 64 bytes, time=4.6 ms <span class="m">(post-launch-day cache read)</span>`,
        echo: (a) => esc(a.join(' ')),
        theme: (a) => {
            const want = (a[0] || '').toLowerCase();
            if (want && want !== 'light' && want !== 'dark') return '<span class="m">usage: theme [light|dark]</span>';
            if (want === AS.theme()) return `<span class="m">already ${want}</span>`;
            return `<span class="m">theme →</span> ${AS.toggleTheme($('#themeBtn'))}`;
        },
        resume: () => { window.open(RESUME, '_blank', 'noopener'); return '<span class="m">opening résumé…</span>'; },
        email: () => { AS.copy(EMAIL, 'Email copied · ' + EMAIL); return `<span class="c">${EMAIL}</span> <span class="m">(copied)</span>`; },
        github: () => { window.open('https://github.com/amarjeet2003', '_blank', 'noopener'); return '<span class="m">opening github…</span>'; },
        linkedin: () => { window.open('https://www.linkedin.com/in/amarjeet2003/', '_blank', 'noopener'); return '<span class="m">opening linkedin…</span>'; },
        sudo: (a) => {
            if (a.join(' ').toLowerCase().replace(/\s+/g, ' ') === 'hire amarjeet') {
                setTimeout(() => { location.href = `mailto:${EMAIL}?subject=${encodeURIComponent("Let's talk")}`; }, 900);
                return `<span class="g">[sudo] permission granted.</span> drafting an email to ${EMAIL} …`;
            }
            return `<span class="r">${esc(a.join(' ') || 'sudo')}: nice try.</span> <span class="m">the one that works:</span> <span class="c">sudo hire amarjeet</span>`;
        },
        rm: (a) => (a.join(' ').includes('-rf') ? '<span class="r">rm: refusing to remove "/": this portfolio is idempotent, not disposable</span>' : '<span class="m">rm: nothing to remove</span>'),
        vim: () => '<span class="m">you are now trapped in vim. just kidding:</span> <span class="c">:q</span> <span class="m">accepted.</span>',
        history: () => hist.map((h, i) => `${String(i + 1).padStart(4)}  ${esc(h)}`).join('\n') || '<span class="m">(empty)</span>',
        clear: () => { out.innerHTML = ''; return null; },
        exit: () => { setTimeout(close, 120); return '<span class="m">logout</span>'; },
    };
    cmds.cd = cmds.open;
    cmds.k = cmds.kubectl;
    cmds.whoareyou = cmds.whoami;
    cmds.hire = () => cmds.sudo(['hire', 'amarjeet']);

    const runLine = (line) => {
        const raw = line.trim();
        print(`<span class="g">amarjeet@portfolio:~$</span> ${esc(raw)}`);
        if (!raw) return;
        hist.push(raw); hi = hist.length;
        const [c, ...a] = raw.split(/\s+/);
        const fn = cmds[c.toLowerCase()];
        const res = fn ? fn(a) : `<span class="r">as-sh: command not found: ${esc(c)}</span> <span class="m">· type</span> <span class="c">help</span>`;
        if (res != null) print(res);
    };

    form.addEventListener('submit', (e) => { e.preventDefault(); runLine(input.value); input.value = ''; });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') { e.preventDefault(); if (hi > 0) input.value = hist[--hi]; }
        else if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'Tab') {
            e.preventDefault();
            const v = input.value, parts = v.split(/\s+/), last = parts[parts.length - 1];
            let pool = parts.length === 1 ? Object.keys(cmds) : [...FILES, ...STOPS.map((s) => 'systems/' + s + '.md'), ...SECTIONS];
            if (parts[0] === 'kubectl' || parts[0] === 'k') pool = ['get', 'pods', 'hpa', 'delete', 'pod', ...(AS.cluster?.pods().map((p) => p.name) || [])];
            const hits = pool.filter((p) => p.startsWith(last));
            if (hits.length === 1) { parts[parts.length - 1] = hits[0]; input.value = parts.join(' ') + (hits[0].endsWith('/') ? '' : ' '); }
            else if (hits.length > 1) print(hits.join('  '), 'm');
        } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
    });
    out.addEventListener('click', () => { if (!getSelection().toString()) input.focus({ preventScroll: true }); });
    $('#termClose')?.addEventListener('click', close);
    $('#termBtn')?.addEventListener('click', () => AS.term.toggle());
    $('#footTerm')?.addEventListener('click', open);

    addEventListener('keydown', (e) => {
        const typing = e.target.closest?.('input, textarea, [contenteditable="true"]');
        if ((e.key === '`' || e.key === '~') && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); AS.term.toggle(); }
        else if (e.key === 'Escape' && isOpen()) close();
    });
}
