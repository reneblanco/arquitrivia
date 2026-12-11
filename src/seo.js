// Títulos y descripciones por ruta. Los usa la app (document.title) y el script de prerender.
import { PRELOADED_BOARDS, countQuestions } from './boards.js';

export const SITE_URL = 'https://arquitrivia.com';

export const ROUTE_META = {
  '/': {
    title: 'arquitrivia · Trivia gratis para clases de arquitectura',
    description: 'Juego de trivia tipo concurso para proyectar en clase de arquitectura, urbanismo, estructuras y diseño. Gratis, sin registro. Usa un tablero de muestra o crea el tuyo con tu temario.',
  },
  '/tema': {
    title: 'Tableros de trivia de arquitectura por tema · arquitrivia',
    description: 'Elige un tablero listo para jugar en clase: Historia de la arquitectura, Sistemas estructurales, Teoría del diseño, Urbanismo y Sustentabilidad.',
  },
  '/editor': {
    title: 'Crea tu tablero de trivia para clase · arquitrivia',
    description: 'Arma un tablero de trivia con las preguntas de tu materia en minutos y compártelo por WhatsApp. Gratis y sin cuenta.',
  },
  '/about': {
    title: 'Sobre arquitrivia',
    description: 'Quién hace arquitrivia y por qué: una herramienta gratuita para que el repaso en clase de arquitectura sea un juego.',
  },
  '/privacy': {
    title: 'Aviso de privacidad · arquitrivia',
    description: 'Qué datos recolecta arquitrivia y cómo los usa.',
  },
  '/terms': {
    title: 'Términos de uso · arquitrivia',
    description: 'Términos de uso de arquitrivia.',
  },
};

export function topicPath(board) {
  return `/tema/${board.slug}`;
}

export function topicMeta(board) {
  return {
    title: `Trivia de ${board.topic} para clase · arquitrivia`,
    description: `${countQuestions(board)} preguntas de ${board.topic.toLowerCase()} listas para jugar por equipos en el salón: ${board.categories.map((c) => c.name).join(', ')}. Gratis y sin registro.`,
  };
}

export function metaForPath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1);
  const m = pathname.match(/^\/tema\/([a-z0-9-]+)\/?$/);
  if (m) {
    const board = PRELOADED_BOARDS.find((b) => b.slug === m[1]);
    if (board) return { ...topicMeta(board), path: topicPath(board) };
  }
  const meta = ROUTE_META[pathname];
  return meta ? { ...meta, path: pathname } : null;
}
