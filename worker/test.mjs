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
