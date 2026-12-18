import { AS } from './as.js';
import { initCore } from './core.js';
import { initMotion } from './motion.js';
import { initPalette } from './palette.js';
import { initTerm } from './term.js';
import { initTrace } from './trace.js';
import { initStory } from './story.js';
import { initQueue } from './queue.js';
import { initMatcher } from './matcher.js';
import { initCluster } from './cluster.js';
import { initIncident } from './incident.js';
import { initMigration } from './migration.js';
import { initRaces } from './races.js';
import { initGitlog, initStack } from './graphs.js';

const safe = (name, fn) => { try { fn(); } catch (e) { console.error(`[${name}]`, e); } };

safe('core', initCore);
safe('motion', initMotion);
safe('palette', initPalette);
safe('term', initTerm);
safe('trace', initTrace);
safe('story', initStory);
safe('cluster', initCluster);   // eager: the terminal and palette talk to it

// The other playgrounds start when their chapter is about to scroll into view.
const lazy = (id, name, fn) => {
    const el = document.getElementById(id);
    if (!el || !('IntersectionObserver' in window)) { safe(name, fn); return; }
    const io = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        safe(name, fn);
    }, { rootMargin: '600px 0px' });
    io.observe(el);
};
lazy('ingest', 'queue', initQueue);
lazy('match', 'matcher', initMatcher);
lazy('observe', 'incident', initIncident);
lazy('migrate', 'migration', initMigration);
lazy('analyze', 'races', initRaces);
safe('gitlog', initGitlog);
safe('stack', initStack);

// WebGL hero loads as its own chunk so the page is interactive first.
const gl = document.getElementById('heroGl');
if (gl) {
    const load = () => import('./hero-gl.js')
        .then((m) => { const r = m.initHeroGL(gl, AS.trace); if (r) AS.trace.attach(r); })
        .catch((e) => console.error('[hero-gl]', e));
    'requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 800 }) : setTimeout(load, 200);
}

console.log('%cAS', 'font: 700 28px system-ui; color: #C8FF3D', '\nLike poking at systems? Press ~ for a terminal, or ⌘K.\n— Amarjeet');
window.AS = AS;
