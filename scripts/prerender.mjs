// Post-build: genera un HTML por ruta con título, descripción, canonical y contenido real
// dentro de #root, para que Google y los bots de IA (ChatGPT, Perplexity, Claude) lean texto
// aunque no ejecuten JavaScript. React reemplaza ese contenido al cargar.
// También genera sitemap.xml y llms.txt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRELOADED_BOARDS, countQuestions } from '../src/boards.js';
import { ROUTE_META, SITE_URL, topicMeta, topicPath } from '../src/seo.js';
import { FAQ } from '../src/faq.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const topicLinks = () => `<ul>${PRELOADED_BOARDS.map((b) =>
  `<li><a href="${topicPath(b)}">Trivia de ${esc(b.topic)}</a> — ${esc(b.description)}</li>`).join('')}</ul>`;

const wrap = (inner) => `<div class="max-w-7xl mx-auto px-6 py-10">${inner}<nav aria-label="Trivia por tema"><h2>Trivia por tema</h2>${topicLinks()}</nav></div>`;

function homeBody() {
  return wrap(`
<h1>Haz inolvidable tu clase de arquitectura</h1>
<p>arquitrivia es un juego de trivia tipo concurso para proyectar en el salón. Gratis y sin registro. Hecho para clases de arquitectura, urbanismo, estructuras, diseño y sustentabilidad.</p>
<p><a href="/tema">Jugar una partida rápida</a> con un tablero de muestra, o <a href="/editor">crear tu tablero</a> con las preguntas de tu materia y mandártelo por WhatsApp.</p>
<h2>Cómo se juega</h2>
<ol>
<li>Proyecta arquitrivia en el cañón o la tele y arma de 1 a 4 equipos o jugadores.</li>
<li>Por turnos, cada equipo elige una categoría y un valor de 100 a 500 puntos.</li>
<li>Si acierta suma los puntos; si falla o no contesta, los resta. No hay rebote.</li>
<li>Gana quien tenga más puntos cuando se acaba el tablero.</li>
</ol>
<h2>Preguntas frecuentes</h2>
${FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`);
}

function chooseBody() {
  return wrap(`<h1>¿Qué tablero jugamos?</h1><p>${esc(ROUTE_META['/tema'].description)}</p>`);
}

function topicBody(board) {
  return wrap(`
<h1>Trivia de ${esc(board.topic)}</h1>
<p>${esc(board.intro)}</p>
<p>${countQuestions(board)} preguntas en ${board.categories.length} categorías, de 100 a 500 puntos. <a href="${topicPath(board)}">Jugar este tablero en clase</a> o <a href="/editor">crear uno con tu temario</a>.</p>
<h2>Las preguntas</h2>
${board.categories.map((c) => `<section><h3>${esc(c.name)}</h3><ol>${c.questions.map((q) =>
    `<li><strong>${q.points} puntos.</strong> ${esc(q.q)} <em>Respuesta: ${esc(q.a)}</em></li>`).join('')}</ol></section>`).join('')}
<h2>Cómo se juega en el salón</h2>
<p>Proyecta el tablero, arma de 1 a 4 equipos y jueguen por turnos. Acierto suma, error o silencio resta.</p>`);
}

function simpleBody(meta) {
  return wrap(`<h1>${esc(meta.title.split(' · ')[0])}</h1><p>${esc(meta.description)}</p>`);
}

function quizLd(board) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Quiz',
    name: `Trivia de ${board.topic}`,
    description: board.intro,
    url: SITE_URL + topicPath(board),
    inLanguage: 'es-MX',
    isAccessibleForFree: true,
    educationalLevel: 'Universidad',
    about: { '@type': 'Thing', name: board.topic },
    hasPart: board.categories.flatMap((c) => c.questions.map((q) => ({
      '@type': 'Question',
      name: q.q,
      eduQuestionType: 'Flashcard',
      acceptedAnswer: { '@type': 'Answer', text: q.a },
    }))),
  };
}

const faqLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};

function render({ path, title, description, body, ld = [] }) {
  const url = SITE_URL + path;
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(description)}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(description)}"`)
    .replace(/(<meta name="twitter:url" content=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${esc(title)}"`)
    .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${esc(description)}"`)
    .replace('<!--PRERENDER_HEAD-->', ld.map(jsonLd).join('\n'))
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  // /tema/urbanismo → tema/urbanismo.html: Netlify lo sirve sin redirigir a la versión con diagonal final.
  const file = path === '/' ? join(dist, 'index.html') : join(dist, `${path.slice(1)}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const pages = [
  { path: '/', ...ROUTE_META['/'], body: homeBody(), ld: [faqLd], priority: '1.0' },
  { path: '/tema', ...ROUTE_META['/tema'], body: chooseBody(), priority: '0.9' },
  ...PRELOADED_BOARDS.map((b) => ({ path: topicPath(b), ...topicMeta(b), body: topicBody(b), ld: [quizLd(b)], priority: '0.9' })),
  { path: '/editor', ...ROUTE_META['/editor'], body: simpleBody(ROUTE_META['/editor']), priority: '0.7' },
  { path: '/about', ...ROUTE_META['/about'], body: simpleBody(ROUTE_META['/about']), priority: '0.5' },
  { path: '/privacy', ...ROUTE_META['/privacy'], body: simpleBody(ROUTE_META['/privacy']), priority: '0.2' },
  { path: '/terms', ...ROUTE_META['/terms'], body: simpleBody(ROUTE_META['/terms']), priority: '0.2' },
];

// La plantilla original queda como fallback del SPA (/b/..., /play, etc.) sin contenido duplicado.
writeFileSync(join(dist, 'app.html'), template.replace('<!--PRERENDER_HEAD-->', ''));
for (const p of pages) render(p);

writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE_URL}${p.path}</loc><lastmod>${today}</lastmod><priority>${p.priority}</priority></url>`).join('\n')}
</urlset>
`);

writeFileSync(join(dist, 'llms.txt'), `# arquitrivia

> Juego de trivia tipo concurso, gratis y sin registro, para proyectar en clases universitarias de arquitectura, urbanismo, estructuras, diseño y sustentabilidad. El profesor proyecta el tablero, el grupo juega en 1 a 4 equipos por turnos (acierto suma, error o silencio resta) y puede crear tableros propios con su temario y compartirlos por link o WhatsApp. Hecho en México, en español.

## Tableros de muestra
${PRELOADED_BOARDS.map((b) => `- [Trivia de ${b.topic}](${SITE_URL}${topicPath(b)}): ${b.intro}`).join('\n')}

## Usar
- [Jugar una partida rápida](${SITE_URL}/tema): elegir un tablero de muestra y jugar.
- [Crear un tablero](${SITE_URL}/editor): armar un tablero propio y compartirlo por link.

## Preguntas frecuentes
${FAQ.map((f) => `- **${f.q}** ${f.a}`).join('\n')}
`);

console.log(`prerender: ${pages.length} páginas, sitemap.xml y llms.txt`);
