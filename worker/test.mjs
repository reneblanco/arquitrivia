// Prueba local con un env.AI simulado: node worker/test.mjs
import worker, { normalizeBoard } from './src/index.js';
const env = {
  ALLOWED_ORIGINS: 'https://arquitrivia.com',
  AI: {
    toMarkdown: async ({ name }) => ({ name, format: 'markdown', data: 'Unidad 1: Trazas urbanas. Traza reticular, radial, plato roto. '.repeat(5) }),
    run: async (model, input) => ({ response: { categories: Array.from({ length: 4 }, (_, i) => ({ name: `Tema ${i + 1}`, questions: Array.from({ length: 5 }, (_, j) => ({ q: `Pregunta ${j + 1}?`, a: `Resp ${j + 1}` })) })) } }),
  },
};
const fd = new FormData();
fd.append('file', new File([new Uint8Array([37, 80, 68, 70])], 'temario.pdf'));
fd.append('categories', '4');
let res = await worker.fetch(new Request('https://x/generate', { method: 'POST', body: fd, headers: { Origin: 'https://arquitrivia.com' } }), env);
const body = await res.json();
console.log(res.status, body.categories.length, body.categories[0].questions.map((q) => q.points).join(','));
res = await worker.fetch(new Request('https://x/generate', { method: 'POST', body: new FormData(), headers: { Origin: 'https://evil.com' } }), env);
console.log('evil', res.status);
res = await worker.fetch(new Request('https://x/generate', { method: 'OPTIONS', headers: { Origin: 'https://deploy-preview-5--arquitrivia.netlify.app' } }), env);
console.log('preview cors', res.status);
console.log(normalizeBoard('blah {"categories":[{"name":"A","questions":[{"q":"x","a":"y"},{"q":"x2","a":"y2"},{"q":"x3","a":"y3"}]}]} end', 4).categories[0].questions.length);
import { responseText } from './src/index.js';
console.log(typeof responseText({ output: [{ type: 'reasoning', content: [{ type: 'reasoning_text', text: 'x' }] }, { type: 'message', content: [{ type: 'output_text', text: '{"categories":[]}' }] }] }));
console.log(normalizeBoard({ categories: [{ name: 'A', questions: [{ q: 'Fenómeno de golpe de ariete', a: 'Golpe de ariete' }, { q: 'a1', a: 'b1' }, { q: 'a2', a: 'b2' }, { q: 'a3', a: 'b3' }] }] }, 4).categories[0].questions.map(q=>q.points+q.q).join(','));
// Anclaje al temario: la respuesta y las cifras deben venir en el texto.
import { isGrounded, sourceIndex } from './src/index.js';
const idx = sourceIndex('La traza reticular ortogonal se usó en Teotihuacan. Pendiente mínima de 2 % en desagües sanitarios. Le Corbusier propuso los cinco puntos.');
console.log('grounded',
  isGrounded({ q: 'Traza de calles en cuadrícula.', a: 'Traza reticular' }, idx),
  isGrounded({ q: 'Pendiente mínima de desagüe.', a: '2 %' }, idx),
  isGrounded({ q: 'Autor de los cinco puntos.', a: 'Le Corbusier' }, idx),
  '| inventadas',
  isGrounded({ q: 'Presión mínima en la red.', a: '0.2 bar' }, idx),
  isGrounded({ q: 'Arquitecto de la Villa Savoye en 1929.', a: 'Le Corbusier' }, idx),
  isGrounded({ q: 'Tipo de traza en París.', a: 'Traza radiocéntrica' }, idx));
const b = normalizeBoard({ categories: [{ name: 'A', questions: [
  { q: 'pista', a: 'Traza reticular' }, { q: 'pista', a: 'Barcelona' }, { q: 'pista', a: 'Le Corbusier' },
  { q: 'pista', a: 'Desagües' }, { q: 'pista', a: 'Madrid' }, { q: 'pista', a: 'Teotihuacan' }, { q: 'pista', a: 'Roma' } ] }] }, 4,
  'Traza reticular de Teotihuacan; Le Corbusier; desagües sanitarios con pendiente.');
console.log('pick', b.categories[0].questions.map((q) => `${q.points}:${q.a}${q.check ? '?' : ''}`).join(' '));
console.log('dedupe', normalizeBoard({ categories: [{ name: 'A', questions: [{ q: 'p', a: 'DOT' }, { q: 'p', a: 'dot' }, { q: 'p', a: 'jan gehl' }, { q: 'p', a: 'Densidad' }] }] }, 4).categories[0].questions.map((q) => q.a).join(','));
// Reintento: el primer intento regresa vacío, el segundo bien.
let calls = 0;
const env2 = { ...env, AI: { ...env.AI, run: async () => (++calls === 1 ? { response: '{"categories":[]}' } : { response: { categories: [{ name: 'A', questions: [{ q: 'Traza de calles', a: 'Reticular' }, { q: 'Otra pista', a: 'Radial' }, { q: 'Más', a: 'Plato roto' }] }] } }) } };
const fd2 = new FormData(); fd2.append('text', 'Trazas: reticular, radial y plato roto. '.repeat(5)); fd2.append('categories', '3');
res = await worker.fetch(new Request('https://x/generate', { method: 'POST', body: fd2, headers: { Origin: 'https://arquitrivia.com' } }), env2);
const b2 = await res.json();
console.log('retry', res.status, calls, b2.missing, b2.categories[0].questions.map((q) => q.points + (q.q ? 'ok' : 'vacía')).join(','));
