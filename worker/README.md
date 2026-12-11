# arquitrivia-ia (Cloudflare Worker)

Convierte un temario (PDF, Word, TXT o MD) en un tablero de arquitrivia con Workers AI.

- `toMarkdown` lee el PDF o Word (gratis).
- `@cf/openai/gpt-oss-120b` arma las categorías y preguntas (unas 300 neuronas por tablero, ~30 tableros diarios gratis). Se puede cambiar con `MODEL` en `wrangler.toml` o probar otro por petición con el campo `model` (`gpt-oss-120b`, `gpt-oss-20b`, `llama-3.3-70b`, `qwen3-30b`).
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
