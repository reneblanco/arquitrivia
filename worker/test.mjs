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
