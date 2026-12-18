// arquitrivia-ia: recibe un temario y regresa un tablero listo para el editor.
// POST /generate  (multipart/form-data)
//   file:        PDF, DOCX, TXT o MD (opcional si viene text)
//   text:        texto pegado (opcional si viene file)
//   categories:  número de categorías, 3 a 6 (default 4)
//   subject:     materia o tema (opcional, ayuda a la IA)
// Respuesta: { categories: [{ name, questions: [{ points, q, a, check? }] }], unchecked }
//   check: true = no encontramos la respuesta en el temario; el maestro la debe revisar.

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_SOURCE_CHARS = 24000; // ~6-8k tokens: alcanza para un temario y cuida la cuota gratis
const POINTS = [100, 200, 300, 400, 500];
const FILE_TYPES = ['.pdf', '.docx', '.txt', '.md'];
// Modelos permitidos (el campo opcional "model" del form sirve para comparar calidad).
const MODELS = {
  'gpt-oss-120b': '@cf/openai/gpt-oss-120b',
  'gpt-oss-20b': '@cf/openai/gpt-oss-20b',
  'llama-3.3-70b': '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
};
const JSON_MODE_MODELS = new Set(['@cf/meta/llama-3.3-70b-instruct-fp8-fast']);

// Saca el texto de cualquiera de los formatos de respuesta de Workers AI.
export function responseText(result) {
  if (!result) return '';
  if (typeof result === 'string') return result;
  if (typeof result.response === 'string') return result.response;
  if (result.response && typeof result.response === 'object') return result.response;
  if (typeof result.output_text === 'string') return result.output_text;
  if (Array.isArray(result.output)) {
    const parts = result.output.flatMap((o) => (Array.isArray(o?.content) ? o.content : []));
    const texts = parts.filter((c) => c?.type === 'output_text').map((c) => c.text);
    if (texts.length) return texts.join('\n');
  }
  const choice = result.choices?.[0]?.message?.content;
  if (typeof choice === 'string') return choice;
  return result;
}

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = origin && (allowed.includes(origin) || /^https:\/\/[a-z0-9-]+--arquitrivia\.netlify\.app$/.test(origin));
  return ok
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
    : null;
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(cors || {}) } });
}

async function extractText(file, env) {
  const name = (file.name || 'temario').toLowerCase();
  const ext = FILE_TYPES.find((e) => name.endsWith(e));
  if (!ext) throw new UserError('Sube un PDF, un Word (.docx) o un archivo de texto.');
  if (file.size > MAX_FILE_BYTES) throw new UserError('El archivo pesa más de 8 MB. Prueba con solo las páginas del temario.');
  if (ext === '.txt' || ext === '.md') return await file.text();
  const MIME = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  let result;
  try {
    result = await env.AI.toMarkdown({ name, blob: new Blob([await file.arrayBuffer()], { type: MIME[ext] }) });
  } catch (err) {
    console.error('toMarkdown failed', String(err?.message || err));
    throw new UserError(`No pudimos leer ese archivo (${String(err?.message || err).slice(0, 120)}). Prueba guardarlo como PDF o como Word (.docx) otra vez.`);
  }
  const doc = Array.isArray(result) ? result[0] : result;
  if (!doc || doc.format === 'error') throw new UserError('No pudimos leer ese archivo. Si es un PDF escaneado (foto), prueba con uno que tenga texto.');
  return doc.data || '';
}

class UserError extends Error {}

export function buildPrompt({ source, nCategories, subject }) {
  const system = `Eres un profesor universitario de arquitectura que arma tableros de trivia tipo concurso ("Jeopardy") para repasar en clase.
Con base en el TEMARIO del usuario, crea exactamente ${nCategories} categorías, cada una con 5 a 7 preguntas candidatas (luego el maestro se queda con 5). Si el documento no alcanza, haz menos preguntas antes que inventar.

Cómo es una buena pregunta de este juego:
- La pregunta da una PISTA concreta (una descripción, definición, dato, obra, fecha o característica) y la respuesta es el CONCEPTO, nombre, norma, número o material que corresponde.
- Prohibido el formato "¿Qué es X?" o "¿Qué son X?" con una definición como respuesta. Se hace al revés: describe X y la respuesta es X.
- La respuesta es corta y exacta (1 a 6 palabras) para que el grupo la pueda gritar.
- Ejemplos del estilo correcto:
  - Pregunta: "Arquitecto suizo-francés que propuso los 'Cinco puntos de la nueva arquitectura'." Respuesta: "Le Corbusier"
  - Pregunta: "Fenómeno donde construir más carriles vehiculares termina aumentando el tráfico." Respuesta: "Tráfico inducido"
  - Pregunta: "Pendiente mínima recomendada para una tubería de desagüe sanitario horizontal." Respuesta: "2 %"
  - Pregunta: "Dispositivo que corta la corriente automáticamente ante una sobrecarga o un cortocircuito." Respuesta: "Interruptor termomagnético"

Reglas:
- Todo en español de México.
- Las categorías salen de los temas principales del temario (nombres cortos, máximo 3 palabras).
- Las preguntas de cada categoría van ordenadas de la más fácil (algo que todo el grupo debería saber) a la más difícil (un detalle, dato numérico o caso específico del temario).
- Si el documento es un cuestionario con temas, preguntas y respuestas (formato "Tema 1: ...", "1. pregunta", "Respuesta: ..."), cada tema es una categoría y usas esas preguntas y respuestas tal cual, en ese orden; solo corrige faltas de ortografía. No agregues preguntas que el maestro no escribió.
- REGLA MÁS IMPORTANTE: usa SOLO información que aparece en el TEMARIO. Cada respuesta tiene que estar escrita en el temario (la misma palabra, nombre, cifra o término).
- Nunca inventes ni completes cifras, normas, fechas, nombres u obras que no estén en el temario. Si el temario no trae un dato, no hagas esa pregunta.
- Si el temario es corto o pobre, haz preguntas más sencillas pero fieles al texto.
- No repitas conceptos dentro del tablero.
- Pregunta máximo 200 caracteres.`;
  const user = `${subject ? `Materia: ${subject}\n\n` : ''}TEMARIO:\n${source}`;
  return { system, user };
}

export function boardSchema(nCategories) {
  return {
    type: 'object',
    properties: {
      categories: {
        type: 'array',
        minItems: nCategories,
        maxItems: nCategories,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            questions: {
              type: 'array', minItems: 2, maxItems: 7,
              items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' } }, required: ['q', 'a'] },
            },
          },
          required: ['name', 'questions'],
        },
      },
    },
    required: ['categories'],
  };
}

const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// La respuesta no puede venir escrita en la pregunta ("Fenómeno de golpe de ariete → Golpe de ariete").
const leaks = ({ q, a }) => { const na = norm(a); return na.length > 3 && norm(q).includes(na); };

// ¿La pregunta sale del temario? La respuesta debe estar en el texto (la mayoría de sus
// palabras clave, comparando raíces de 5 letras para aguantar plurales) y toda cifra de
// la pregunta o la respuesta también. Si no, el maestro la ve marcada para revisar.
const STOP = new Set('para como esta este estos estas donde cuando entre sobre desde hasta cual cuales que del las los una uno unos unas por con sin sus mas'.split(' '));
const stem = (w) => w.slice(0, 5);
export function sourceIndex(source) {
  const n = norm(source);
  return { words: new Set(n.split(' ').map(stem)), numbers: new Set(n.match(/\d+/g) || []) };
}
export function isGrounded({ q, a }, idx) {
  if (!idx) return true;
  const nums = `${norm(q)} ${norm(a)}`.match(/\d+/g) || [];
  if (nums.some((d) => !idx.numbers.has(d))) return false;
  const words = norm(a).split(' ').filter((w) => (w.length >= 4 && !STOP.has(w)) || /\d/.test(w));
  if (words.length === 0) return true;
  const hits = words.filter((w) => (/^\d+$/.test(w) ? idx.numbers.has(w) : idx.words.has(stem(w)))).length;
  return hits / words.length >= 0.6;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

// Normaliza lo que regrese el modelo al formato del editor (puntos por orden).
// Con el temario, se queda con las 5 mejores candidatas que sí salen del texto; si no
// alcanzan, completa con otras marcadas check:true para que el maestro las revise.
export function normalizeBoard(raw, nCategories, source) {
  const idx = source ? sourceIndex(source) : null;
  let data = raw;
  if (typeof data === 'string') {
    const m = data.match(/\{[\s\S]*\}/);
    data = m ? JSON.parse(m[0]) : null;
  }
  const cats = Array.isArray(data?.categories) ? data.categories : [];
  const seen = new Set(); // la misma respuesta no se repite en el tablero
  const fresh = ({ a }) => { const k = norm(a); if (seen.has(k)) return false; seen.add(k); return true; };
  const out = cats
    .map((c) => ({
      name: clean(c?.name, 40),
      questions: (Array.isArray(c?.questions) ? c.questions : [])
        .map((q) => ({ q: clean(q?.q, 220), a: cap(clean(q?.a, 120)) }))
        .filter((q) => q.q && q.a && !leaks(q) && fresh(q))
        .map((q, i) => ({ ...q, i, ok: isGrounded(q, idx) }))
        .sort((x, y) => (y.ok - x.ok) || (x.i - y.i))
        .slice(0, 5)
        .sort((x, y) => x.i - y.i)
        .map(({ q, a, ok }, i) => ({ points: POINTS[i], q, a, ...(ok ? {} : { check: true }) })),
    }))
    .filter((c) => c.name && c.questions.length >= 2)
    .slice(0, nCategories);
  if (out.length === 0) throw new UserError('No pudimos armar el tablero con ese archivo. Prueba con un cuestionario más claro o con menos páginas.');
  // Si el documento no alcanzó para 5 preguntas, dejamos espacios vacíos para que el maestro los llene.
  let missing = 0;
  for (const c of out) {
    while (c.questions.length < 5) { c.questions.push({ points: POINTS[c.questions.length], q: '', a: '' }); missing++; }
  }
  return { categories: out, missing };
}

async function handleGenerate(request, env, cors) {
  const form = await request.formData();
  const nCategories = Math.min(6, Math.max(3, parseInt(form.get('categories'), 10) || 4));
  const subject = clean(form.get('subject'), 80);
  const file = form.get('file');
  let source = clean(form.get('text'), MAX_SOURCE_CHARS * 2);
  if (file && typeof file !== 'string') source = await extractText(file, env);
  source = String(source || '').replace(/\n{3,}/g, '\n\n').trim();
  if (source.length < 80) throw new UserError('El temario está casi vacío. Sube un archivo con más texto.');
  if (source.length > MAX_SOURCE_CHARS) source = source.slice(0, MAX_SOURCE_CHARS);

  const { system, user } = buildPrompt({ source, nCategories, subject });
  const model = MODELS[form.get('model')] || env.MODEL || MODELS['gpt-oss-120b'];
  // El modelo a veces regresa un tablero vacío o incompleto: reintentamos una vez y
  // nos quedamos con el que tenga más preguntas.
  const filled = (b) => b.categories.length * 5 - b.missing;
  let board = null;
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const b = normalizeBoard(responseText(await runModel(env, model, system, user, nCategories)), nCategories, source);
      if (!board || filled(b) > filled(board)) board = b;
      if (b.categories.length === nCategories && b.missing === 0) break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!board) throw lastErr;
  const unchecked = board.categories.reduce((n, c) => n + c.questions.filter((q) => q.check).length, 0);
  return json({ ...board, model, unchecked, truncated: source.length >= MAX_SOURCE_CHARS }, 200, cors);
}

async function runModel(env, model, system, user, nCategories) {
  let result;
  if (JSON_MODE_MODELS.has(model)) {
    result = await env.AI.run(model, {
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: boardSchema(nCategories) },
      max_tokens: 4000,
      temperature: 0.4,
    });
  } else {
    const format = `\n\nResponde SOLO con JSON válido, sin texto extra, con esta forma exacta:\n{"categories":[{"name":"...","questions":[{"q":"...","a":"..."}]}]}\n(${nCategories} categorías, de 5 a 7 preguntas cada una, de la más fácil a la más difícil).`;
    result = await env.AI.run(model, {
      instructions: system + format,
      input: user,
      reasoning: { effort: 'low' },
      max_output_tokens: 6000,
    });
  }
  return result;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get('Origin'), env);
    if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    const url = new URL(request.url);
    if (url.pathname !== '/generate' || request.method !== 'POST') return json({ error: 'No encontrado' }, 404, cors);
    if (!cors) return json({ error: 'Origen no permitido' }, 403);
    if (env.LIMITE_IP) {
      const ip = request.headers.get('CF-Connecting-IP') || 'sin-ip';
      const { success } = await env.LIMITE_IP.limit({ key: ip });
      if (!success) return json({ error: 'Vas muy rápido. Espera un minuto y vuelve a subir tu cuestionario.' }, 429, cors);
    }
    try {
      return await handleGenerate(request, env, cors);
    } catch (err) {
      if (err instanceof UserError) return json({ error: err.message }, 400, cors);
      const msg = String(err?.message || err);
      console.error('generate failed', msg);
      if (/neuron|quota|limit|429|capacity/i.test(msg)) {
        return json({ error: 'Por hoy ya no podemos armar más tableros automáticos. Intenta mañana o arma el tablero a mano.' }, 429, cors);
      }
      return json({ error: 'Algo falló al generar el tablero. Intenta otra vez en un momento.', detail: msg.slice(0, 200) }, 500, cors);
    }
  },
};
