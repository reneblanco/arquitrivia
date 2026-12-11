# arquitrivia-ia (Cloudflare Worker)

Convierte un temario (PDF, Word, TXT o MD) en un tablero de arquitrivia con Workers AI.

- `toMarkdown` lee el PDF o Word (gratis).
- `@cf/meta/llama-3.3-70b-instruct-fp8-fast` en JSON mode arma las categorías y preguntas. Cada tablero gasta unas 600 neuronas, así que el plan gratis (10,000 al día) alcanza para unos 15 tableros diarios. Para gastar menos, cambia `MODEL` en `wrangler.toml` (por ejemplo `@cf/meta/llama-3.1-8b-instruct`, más barato pero con preguntas más flojas).
- Solo acepta llamadas desde arquitrivia.com, los deploy previews de Netlify y localhost (`ALLOWED_ORIGINS`).

## Deploy
```
cd worker
npx wrangler login
npx wrangler deploy
```
Después pon la URL del Worker en Netlify como `VITE_AI_URL` (por ejemplo `https://arquitrivia-ia.<tu-subdominio>.workers.dev`) y vuelve a desplegar el sitio. Sin esa variable, el bloque de "Arma el tablero con tu temario" no aparece en el editor.

## Prueba local
`node test.mjs` (usa un `env.AI` simulado).
