import { AS } from './as.js';
import { initCore } from './core.js';
import { initMotion } from './motion.js';
import { initPalette } from './palette.js';
import { initTerm } from './term.js';
import { initSysmap } from './sysmap.js';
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
safe('sysmap', initSysmap);
safe('story', initStory);
safe('queue', initQueue);
safe('matcher', initMatcher);
safe('cluster', initCluster);
safe('incident', initIncident);
safe('migration', initMigration);
safe('races', initRaces);
safe('gitlog', initGitlog);
safe('stack', initStack);

// WebGL hero loads as its own chunk so the page is interactive first.
const gl = document.getElementById('heroGl');
if (gl) {
    const load = () => import('./hero-gl.js').then((m) => m.initHeroGL(gl)).catch((e) => console.error('[hero-gl]', e));
    'requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 800 }) : setTimeout(load, 200);
}

console.log('%cAS', 'font: 700 28px system-ui; color: #C8FF3D', '\nLike poking at systems? Press ~ for a terminal, or ⌘K.\n— Amarjeet');
window.AS = AS;
