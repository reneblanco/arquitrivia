import React, { useState, useEffect, useRef } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { PRELOADED_BOARDS, boardBySlug, countQuestions } from './boards.js';
import { ROUTE_META, SITE_URL, metaForPath, topicPath } from './seo.js';
import { FAQ } from './faq.js';
import {
  Play, RotateCcw, Plus, Trash2, Check, X, AlertTriangle,
  ChevronRight, Settings, ArrowLeft, Lightbulb, MonitorPlay,
  Trophy, Info, Landmark, Mail,
  MessageSquareHeart, Star, Camera, Share2, Twitter, Facebook,
  Link, MessageCircle, Cloud, Loader2, FileUp, ChevronUp, ChevronDown
} from 'lucide-react';

import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import {
  getFirestore, collection, addDoc, doc, setDoc, getDoc, updateDoc, increment,
  query, where, orderBy, limit, onSnapshot, serverTimestamp
} from "firebase/firestore";

// ==========================================
// CONFIGURACIÓN DE FIREBASE (desde variables de entorno)
// ==========================================
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
// App Check: solo arquitrivia.com (y previews/localhost) pueden usar Firestore.
// La llave de sitio de reCAPTCHA es pública por diseño (va en el navegador).
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_KEY || '6LePVkouAAAAAP5fWGPZhCSmhfar493h-XAKGCNH';
if (RECAPTCHA_SITE_KEY && typeof window !== 'undefined') {
  try {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (err) {
    console.warn('App Check no se pudo iniciar', err);
  }
}
const auth = getAuth(app);
const db = getFirestore(app);

// ==========================================
// CLOUDINARY: subida de imágenes de comentarios
// ==========================================
const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

// Convierte un data URL (base64) a Blob para poder subirlo
function dataURLtoBlob(dataURL) {
  const arr = dataURL.split(',');
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new Blob([u8arr], { type: mime });
}

// Sube una imagen (Blob o data URL) a Cloudinary y devuelve la URL pública
async function uploadImageToCloudinary(imageData) {
  const blob = typeof imageData === 'string' ? dataURLtoBlob(imageData) : imageData;
  const formData = new FormData();
  formData.append('file', blob);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: 'POST', body: formData }
  );

  if (!response.ok) {
    throw new Error('Cloudinary upload failed: ' + response.status);
  }

  const data = await response.json();
  return data.secure_url;
}

// ==========================================
// HOOK: focus trap para modales (a11y)
// Cuando un modal está abierto, atrapa el Tab/Shift+Tab dentro del modal
// para que el foco del teclado no se salga al fondo de la página.
// ==========================================
function useFocusTrap(isOpen) {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen || !ref.current) return;
    const container = ref.current;

    const handleKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const focusable = container.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      // Si el foco está fuera del modal, devuélvelo al primer focusable
      if (!container.contains(active)) {
        e.preventDefault();
        first.focus();
        return;
      }
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return ref;
}

// ==========================================
// ROUTING: URL como fuente de verdad
// Mantenemos los nombres de gameState para que el resto del código no cambie,
// pero ahora derivan de la URL. Esto habilita back/forward del navegador,
// deep linking a tableros (/b/CODIGO), y URLs reales por vista.
// ==========================================
const ROUTE_TO_GAMESTATE = {
  '/': 'landing',
  '/tema': 'chooseBoard',
  '/equipos': 'setup',
  '/setup': 'setup', // URL vieja
  '/editor': 'editor',
  '/about': 'about',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/how-to-play': 'howToPlay',
  '/play': 'playing',
  '/postgame': 'postgame',
  '/saved': 'editorSaved',
};

const GAMESTATE_TO_ROUTE = {
  landing: '/',
  chooseBoard: '/tema',
  setup: '/equipos',
  editor: '/editor',
  about: '/about',
  privacy: '/privacy',
  terms: '/terms',
  howToPlay: '/how-to-play',
  playing: '/play',
  postgame: '/postgame',
  editorSaved: '/saved',
};

function pathToGameState(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1);
  if (pathname.startsWith('/b/') || pathname.startsWith('/e/')) return 'deepLinkLoading';
  if (/^\/tema\/[a-z0-9-]+\/?$/.test(pathname)) return 'topic';
  return ROUTE_TO_GAMESTATE[pathname] || 'landing';
}

function extractDeepLinkCode(pathname) {
  const match = pathname.match(/^\/b\/([A-Za-z0-9-]+)\/?$/);
  return match ? match[1].toUpperCase() : null;
}

// --- ANALYTICS (PostHog) ---
// Se carga solo si hay VITE_POSTHOG_KEY. Sin llave, track() no hace nada.
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';
// Worker de Cloudflare que convierte un temario en tablero (worker/). Sin URL, la función no aparece.
const AI_URL = import.meta.env.VITE_AI_URL;
let posthogPromise = null;
function getPosthog() {
  if (!POSTHOG_KEY) return null;
  if (!posthogPromise) {
    posthogPromise = import('posthog-js').then(({ default: posthog }) => {
      posthog.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        person_profiles: 'identified_only',
        capture_pageview: 'history_change',
        persistence: 'localStorage',
      });
      return posthog;
    }).catch((err) => {
      console.error('No se pudo cargar analytics', err);
      return null;
    });
  }
  return posthogPromise;
}
function track(event, props) {
  const p = getPosthog();
  if (p) p.then((ph) => ph && ph.capture(event, props));
}
getPosthog();

// UTMs: se guardan al aterrizar para atribuir registros a una campaña.
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
function captureUtms() {
  try {
    const params = new URLSearchParams(window.location.search);
    const found = {};
    UTM_KEYS.forEach((k) => { const v = params.get(k); if (v) found[k] = v.slice(0, 100); });
    if (Object.keys(found).length) sessionStorage.setItem('arquitrivia-utm', JSON.stringify(found));
  } catch { /* sin storage */ }
}
function getUtms() {
  try { return JSON.parse(sessionStorage.getItem('arquitrivia-utm') || '{}'); } catch { return {}; }
}
if (typeof window !== 'undefined') captureUtms();

// Captura opcional de datos: 'done' o 'dismissed' en este navegador = no volver a mostrar.
const LEAD_KEY = 'arquitrivia-datos';
const readLeadState = () => { try { return localStorage.getItem(LEAD_KEY); } catch { return null; } };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Nombres por defecto según el modo de juego
const PARTICIPANT_LABEL = { equipos: 'Equipo', personas: 'Jugador' };
const isDefaultName = (name) => /^(Equipo|Jugador) \d+$/.test(name);
const makeParticipant = (mode, n) => ({ id: Date.now() + n, name: `${PARTICIPANT_LABEL[mode]} ${n}`, score: 0 });
const TEAM_COLORS = ['#ffe600', '#00d0ff', '#ff3366', '#00ff66'];

// Link privado para editar: /e/ARQ-X7B2/<llave secreta>
function extractEditLink(pathname) {
  const match = pathname.match(/^\/e\/([A-Za-z0-9-]+)\/([A-Za-z0-9]+)\/?$/);
  return match ? { code: match[1].toUpperCase(), key: match[2] } : null;
}

// Llaves de edición guardadas en este navegador, por código de tablero.
const EDIT_KEYS_STORAGE = 'arquitrivia-edit-keys';
function getStoredEditKey(code) {
  try {
    return (JSON.parse(localStorage.getItem(EDIT_KEYS_STORAGE)) || {})[code] || null;
  } catch {
    return null;
  }
}
function storeEditKey(code, key) {
  try {
    const all = JSON.parse(localStorage.getItem(EDIT_KEYS_STORAGE)) || {};
    all[code] = key;
    localStorage.setItem(EDIT_KEYS_STORAGE, JSON.stringify(all));
  } catch {
    // sin localStorage: el link de edición sigue funcionando, solo no se recuerda aquí
  }
}
function generateEditKey() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
}
function mailtoUrl(subject, body) {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
function whatsappUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}


// --- COMPONENTES COMPARTIDOS ---
const Logo = ({ className = "", textColor = "text-black" }) => (
  <div className={`flex items-center gap-2 font-black tracking-tighter ${className} shrink-0`}>
    <Landmark className={textColor} strokeWidth={2.5} size={28} />
    <span className={textColor}>arquitrivia</span>
  </div>
);

function StepIndicator({ current }) {
  const steps = ['Tablero', 'Quiénes juegan', '¡A jugar!'];
  return (
    <ol className="flex flex-wrap items-center gap-2 md:gap-3 text-sm" aria-label="Pasos">
      {steps.map((step, i) => {
        const state = current > i + 1 ? 'done' : current === i + 1 ? 'now' : 'next';
        return (
          <li key={step} aria-current={state === 'now' ? 'step' : undefined} className="flex items-center gap-2">
            {i > 0 && <span className="w-4 md:w-8 h-px bg-[#d9d6cf]" aria-hidden="true" />}
            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
              state === 'done' ? 'bg-black text-[#ffe600]' : state === 'now' ? 'bg-[#ffe600] text-black border-2 border-black' : 'bg-white text-[#8a877f] border border-[#d9d6cf]'
            }`}>{state === 'done' ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
            <span className={`hidden sm:inline ${state === 'now' ? 'font-semibold text-black' : state === 'done' ? 'text-black' : 'text-[#8a877f]'}`}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Pie sobrio para pantallas de trabajo (elegir tablero, equipos, guardado).
function WorkFooter() {
  const navigate = useNavigate();
  const go = (st) => navigate(GAMESTATE_TO_ROUTE[st]);
  return (
    <footer className="border-t border-[#e6e4df] bg-white shrink-0 mt-auto">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-5 flex flex-col sm:flex-row justify-between items-center gap-3 text-sm text-[#8a877f]">
        <span>© {new Date().getFullYear()} arquitrivia · Hecho en 🇲🇽</span>
        <div className="flex gap-4">
          <button onClick={() => go('about')} className="hover:text-black underline">Acerca</button>
          <button onClick={() => go('privacy')} className="hover:text-black underline">Privacidad</button>
          <button onClick={() => go('terms')} className="hover:text-black underline">Términos</button>
        </div>
      </div>
    </footer>
  );
}

function Footer() {
  const navigate = useNavigate();
  const setGameState = (st) => navigate(GAMESTATE_TO_ROUTE[st]);
  return (
  <footer className="border-t-4 border-black bg-white text-black py-12 shrink-0 mt-auto relative z-10">
    <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6 mb-8">
      <Logo className="text-3xl" textColor="text-black" />
      <button
        onClick={() => setGameState('about')}
        className="font-black uppercase tracking-widest text-sm text-black bg-[#faf9f6] border-4 border-black px-6 py-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all"
      >
        Hablemos →
      </button>
    </div>

    <nav aria-label="Tableros por tema" className="max-w-7xl mx-auto px-6 mb-6">
      <p className="text-xs font-black uppercase tracking-widest mb-3">Trivia por tema</p>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold">
        {PRELOADED_BOARDS.map((b) => (
          <li key={b.id}><RouterLink to={topicPath(b)} className="underline hover:bg-[#ffe600]">{b.topic}</RouterLink></li>
        ))}
      </ul>
    </nav>

    <div className="max-w-7xl mx-auto px-6 border-t-2 border-black/20 pt-6 mt-4 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] font-bold uppercase tracking-widest text-black/60">
      <span>© {new Date().getFullYear()} arquitrivia. Todos los derechos reservados.</span>
      <div className="flex flex-wrap gap-4 items-center">
        <button onClick={() => setGameState('privacy')} className="hover:text-black transition-colors underline">Privacidad</button>
        <button onClick={() => setGameState('terms')} className="hover:text-black transition-colors underline">Términos</button>
        <span>Hecho con ❤️ en 🇲🇽</span>
      </div>
    </div>
  </footer>
);
}

// Lee una sola vez lo que el usuario dejó guardado en este navegador
// (equipos, tableros, código). No restauramos gameState: siempre arrancamos en 'landing'.
function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem('arquitrivia-save')) || {};
  } catch (e) {
    console.error("Error cargando partida guardada", e);
    return {};
  }
}

const COMMENT_COLORS = ["#ffe600", "#00d0ff", "#00ff66", "#ff3366", "#ff8c00"];
const pickCommentColor = () => COMMENT_COLORS[Math.floor(Math.random() * COMMENT_COLORS.length)];


// --- EDITOR: tablero en blanco y tablero de arranque ---
const blankCategory = (n, stamp) => ({
  name: `Tema ${n}`,
  questions: [100, 200, 300, 400, 500].map((points, i) => ({ id: `${stamp}-${n}-${i}`, points, q: '', a: '', answered: false })),
});
const blankBoard = (n) => { const stamp = Date.now(); return Array.from({ length: n }, (_, i) => blankCategory(i + 1, stamp)); };
const boardSignature = (cats) => cats.map((c) => c.name + c.questions.map((q) => q.q).join('|')).join('||');
const SAMPLE_SIGNATURE = boardSignature(PRELOADED_BOARDS[0].categories);
// Si el maestro nunca ha hecho su tablero (sigue el de ejemplo), el editor arranca en blanco.
const startingBoard = (cats) => (boardSignature(cats) === SAMPLE_SIGNATURE ? blankBoard(4) : JSON.parse(JSON.stringify(cats)));
const isBlankBoard = (cats) => cats.every((c) => c.questions.every((q) => !q.q.trim() && !q.a.trim()));

function App() {
  // gameState ahora deriva de la URL (vía React Router). setGameState wrappea navigate
  // para no tener que cambiar todo el código que ya usa esta API.
  const location = useLocation();
  const navigate = useNavigate();
  const gameState = pathToGameState(location.pathname);
  const setGameState = (newState) => {
    const path = GAMESTATE_TO_ROUTE[newState];
    if (path !== undefined) navigate(path);
  };

  const [saved] = useState(loadSaved);
  const [teamMode, setTeamMode] = useState(saved.teamMode || 'equipos');
  const [teams, setTeams] = useState(() => (saved.teams && saved.teams.length
    ? saved.teams
    : [makeParticipant(saved.teamMode || 'equipos', 1), makeParticipant(saved.teamMode || 'equipos', 2)]));
  const [user, setUser] = useState(null);

  // Tablero
  const [selectedBoardId, setSelectedBoardId] = useState(saved.selectedBoardId || PRELOADED_BOARDS[0].id);
  const [categories, setCategories] = useState(saved.categories || PRELOADED_BOARDS[0].categories);
  const [customCategories, setCustomCategories] = useState(() => saved.customCategories || JSON.parse(JSON.stringify(PRELOADED_BOARDS[0].categories)));

  const [activeQuestion, setActiveQuestion] = useState(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  // Modals
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showFreshBoardConfirm, setShowFreshBoardConfirm] = useState(false);
  const [codeJustCopied, setCodeJustCopied] = useState(false);

  // Quick play & Timer
  const [timeLeft, setTimeLeft] = useState(20);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  // Si el reloj llega a cero sin respuesta: { name, points } del equipo que perdió los puntos.
  const [timeoutInfo, setTimeoutInfo] = useState(null);
  const timeoutHandlerRef = useRef(null);
  // Cómo terminó la partida: 'manual' (botón Terminar) o 'completo' (sin casillas).
  const [endReason, setEndReason] = useState('manual');
  const [reviewSent, setReviewSent] = useState(false);

  // Editor y Cloud
  const [editingCategories, setEditingCategories] = useState([]);
  const [activeEditCatIndex, setActiveEditCatIndex] = useState(0);
  const [boardCode, setBoardCode] = useState(saved.boardCode || "");
  const [editKey, setEditKey] = useState(() => (saved.boardCode ? getStoredEditKey(saved.boardCode) : null));
  const [editLinkJustCopied, setEditLinkJustCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [aiFile, setAiFile] = useState(null);
  const [aiSubject, setAiSubject] = useState('');
  const [aiCategories, setAiCategories] = useState(4);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  // Aviso de revisión tras generar con IA: { unchecked } o null.
  const [aiReview, setAiReview] = useState(null);
  // Captura opcional (pantalla de tablero guardado)
  const [leadState, setLeadState] = useState(readLeadState);
  const [leadForm, setLeadForm] = useState({ name: '', email: '', school: '' });
  const [leadSending, setLeadSending] = useState(false);
  const [leadError, setLeadError] = useState('');

  // Comentarios / Guestbook
  const [comments, setComments] = useState([]);
  const [newCommentName, setNewCommentName] = useState("");
  const [newCommentText, setNewCommentText] = useState("");
  const [newCommentRole, setNewCommentRole] = useState("Profesor");
  const [newCommentSchool, setNewCommentSchool] = useState("");
  const [newCommentRating, setNewCommentRating] = useState(5);
  const [newCommentImage, setNewCommentImage] = useState(null);
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  // Compartir
  const [copiedLink, setCopiedLink] = useState(false);
  const [gamesPlayed, setGamesPlayed] = useState(35);

  // Texto Rotatorio
  const SUBJECTS = ["Arquitectura.", "Urbanismo.", "Diseño.", "Estructuras.", "Historia."];
  const [subjectIndex, setSubjectIndex] = useState(0);

  // Refs para focus trap en modales (accesibilidad)
  const commentModalRef = useFocusTrap(showCommentModal);
  const rulesModalRef = useFocusTrap(showRulesModal);
  const resetConfirmRef = useFocusTrap(showResetConfirm);
  const freshBoardConfirmRef = useFocusTrap(showFreshBoardConfirm);
  const activeQuestionRef = useFocusTrap(!!activeQuestion);

  // Sistema de toasts (reemplaza alerts del navegador con UI consistente con el brand)
  const [toast, setToast] = useState(null); // { type: 'success' | 'error' | 'info', message: string }
  const toastTimerRef = useRef(null);

  const showToast = (type, message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 5500);
  };

  const dismissToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  };

  const renderToast = () => {
    if (!toast) return null;
    const iconColor = toast.type === 'success' ? 'text-[#1f8a4c]' : toast.type === 'error' ? 'text-[#c2264d]' : 'text-[#8a6d00]';
    const icon = toast.type === 'success' ? <Check size={18} strokeWidth={2.5} /> : toast.type === 'error' ? <AlertTriangle size={18} strokeWidth={2.5} /> : <Info size={18} strokeWidth={2.5} />;
    return (
      <div
        role="status"
        aria-live="polite"
        onClick={dismissToast}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] bg-white text-[#1a1a1a] border border-[#e6e4df] rounded-xl px-4 py-3 shadow-lg max-w-md w-[calc(100%-2rem)] cursor-pointer flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-200"
        title="Clic para cerrar"
      >
        <div className={`shrink-0 pt-0.5 ${iconColor}`}>{icon}</div>
        <p className="text-sm md:text-[15px] leading-snug flex-1">{toast.message}</p>
        <button type="button" aria-label="Cerrar notificación" className="shrink-0 text-[#8a877f] hover:text-black">
          <X size={16} />
        </button>
      </div>
    );
  };

  // --- FIREBASE AUTHENTICATION (Ghost Login) ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        await signInAnonymously(auth);
      } catch (error) {
        console.error("Error signing in anonymously:", error);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // --- DEEP LINK: /b/:code ---
  // Cuando alguien abre arquitrivia.com/b/ARQ-X7B2, cargamos ese tablero
  // automáticamente y lo mandamos a /equipos con todo precargado.
  useEffect(() => {
    const editLink = extractEditLink(location.pathname);
    if (!editLink || !user) return;

    let cancelled = false;
    (async () => {
      const { code, key } = editLink;
      try {
        const docSnap = await getDoc(doc(db, "boards", code));
        if (cancelled) return;
        if (!docSnap.exists()) {
          showToast('error', `No encontramos ese tablero. Revisa que el link esté completo.`);
          navigate('/', { replace: true });
          return;
        }
        // Registra este navegador como editor. Las reglas de Firestore validan la llave.
        if (docSnap.data().creatorUid !== user.uid) {
          await setDoc(doc(db, "boardEditors", `${code}_${user.uid}`), { boardId: code, key });
        }
        if (cancelled) return;
        storeEditKey(code, key);
        track('edit_link_opened');
        const boardData = docSnap.data();
        setCustomCategories(boardData.categories);
        setEditingCategories(JSON.parse(JSON.stringify(boardData.categories)));
        setActiveEditCatIndex(0);
        setBoardCode(code);
        setEditKey(key);
        setSelectedBoardId('custom');
        showToast('success', `Editando tu tablero.`);
        navigate('/editor', { replace: true });
      } catch (error) {
        if (cancelled) return;
        console.error('Error en link de edición:', error);
        showToast('error', 'Este link de edición no es válido. Revisa que lo hayas copiado completo.');
        navigate('/', { replace: true });
      }
    })();

    return () => { cancelled = true; };
  }, [location.pathname, user]);

  useEffect(() => {
    const code = extractDeepLinkCode(location.pathname);
    if (!code) return;

    let cancelled = false;
    (async () => {
      try {
        const docRef = doc(db, "boards", code);
        const docSnap = await getDoc(docRef);
        if (cancelled) return;
        if (docSnap.exists()) {
          const boardData = docSnap.data();
          setCustomCategories(boardData.categories);
          setBoardCode(boardData.code);
          setEditKey(getStoredEditKey(boardData.code));
          setSelectedBoardId('custom');
          track('board_link_opened');
          showToast('success', "Tablero cargado. Configura tu partida.");
          navigate('/equipos', { replace: true });
        } else {
          showToast('error', `No encontramos ese tablero. Revisa que el link esté completo.`);
          navigate('/', { replace: true });
        }
      } catch (error) {
        if (cancelled) return;
        console.error('Error en deep link:', error);
        showToast('error', 'Error al cargar el tablero compartido.');
        navigate('/', { replace: true });
      }
    })();

    return () => { cancelled = true; };
  }, [location.pathname]);

  // --- FIREBASE: ESCUCHAR COMENTARIOS Y CONTADOR ---
  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, "comments"),
      where("approved", "==", true),
      orderBy("timestamp", "desc"),
      limit(20)
    );
    const unsubscribeComments = onSnapshot(q, (querySnapshot) => {
      const fetchedComments = [];
      querySnapshot.forEach((docSnap) => {
        fetchedComments.push({ id: docSnap.id, ...docSnap.data() });
      });
      setComments(fetchedComments);
    }, (error) => console.error("Error fetching comments:", error));

    const statsDoc = doc(db, "stats", "global");
    const unsubscribeStats = onSnapshot(statsDoc, (docSnap) => {
      if (docSnap.exists() && docSnap.data().gamesPlayed) {
        setGamesPlayed(docSnap.data().gamesPlayed);
      } else {
        setDoc(doc(db, "stats", "global"), { gamesPlayed: 35 }, { merge: true });
      }
    }, (error) => console.error("Error fetching stats:", error));

    return () => {
      unsubscribeComments();
      unsubscribeStats();
    };
  }, [user]);

  useEffect(() => {
    if (gameState === 'landing') {
      const interval = setInterval(() => {
        setSubjectIndex((prev) => (prev + 1) % SUBJECTS.length);
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [gameState]);

  // --- UX: scroll al inicio cuando cambia la vista ---
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [gameState]);

  // --- SEO: título, descripción y canonical por ruta ---
  useEffect(() => {
    const meta = metaForPath(location.pathname) || ROUTE_META['/'];
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE_URL + (meta.path || '/'));
  }, [location.pathname]);

  // --- UX: si entras directo a /editor (refresh o URL), inicializa el editor con los datos guardados ---
  useEffect(() => {
    if (gameState === 'editor' && editingCategories.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza el editor al entrar directo por URL
      setEditingCategories(startingBoard(customCategories));
      setActiveEditCatIndex(0);
    }
  }, [gameState]);

  // --- ACCESIBILIDAD: Escape cierra cualquier modal abierto ---
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key !== 'Escape') return;
      if (activeQuestion) {
        if (timeoutInfo) return; // ya se restaron los puntos: hay que darle Continuar
        setActiveQuestion(null);
        setShowAnswer(false);
        setIsTimerRunning(false);
      } else if (showCommentModal) {
        setShowCommentModal(false);
      } else if (showRulesModal) {
        setShowRulesModal(false);
      } else if (showResetConfirm) {
        setShowResetConfirm(false);
      } else if (showFreshBoardConfirm) {
        setShowFreshBoardConfirm(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [activeQuestion, timeoutInfo, showCommentModal, showRulesModal, showResetConfirm, showFreshBoardConfirm]);

  // --- LOCAL STORAGE LOGIC ---
  // Cuando alguien entra a arquitrivia.com SIEMPRE arranca en el landing.
  // Pero conservamos los datos de su trabajo (tableros, equipos, código) para
  // que cuando navegue al editor o al setup, su info previa siga ahí.

  useEffect(() => {
    localStorage.setItem('arquitrivia-save', JSON.stringify({
      gameState, teams, teamMode, categories, customCategories, selectedBoardId, boardCode
    }));
  }, [gameState, teams, teamMode, categories, customCategories, selectedBoardId, boardCode]);

  // Lógica del Timer
  useEffect(() => {
    if (!isTimerRunning || timeLeft <= 0) return;
    const timer = setTimeout(() => {
      setTimeLeft(timeLeft - 1);
      if (timeLeft - 1 === 0) {
        setIsTimerRunning(false);
        timeoutHandlerRef.current?.();
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [isTimerRunning, timeLeft]);

  // Funciones de juego
  const handleAddTeam = () => {
    if (teams.length >= 4) return;
    setTeams([...teams, makeParticipant(teamMode, teams.length + 1)]);
  };

  const handleRemoveTeam = (id) => {
    if (teams.length <= 1) return;
    // Renumera los nombres por defecto para que no quede "Equipo 1, Equipo 3"
    const rest = teams.filter(t => t.id !== id);
    setTeams(rest.map((t, i) => isDefaultName(t.name) ? { ...t, name: `${PARTICIPANT_LABEL[teamMode]} ${i + 1}` } : t));
  };

  const handleRenameTeam = (id, name) => {
    setTeams(teams.map(t => t.id === id ? { ...t, name } : t));
  };

  const handleChangeTeamMode = (mode) => {
    if (mode === teamMode) return;
    setTeamMode(mode);
    setTeams(teams.map((t, i) => isDefaultName(t.name) ? { ...t, name: `${PARTICIPANT_LABEL[mode]} ${i + 1}` } : t));
  };

  const handleChooseBoard = (boardId) => {
    setSelectedBoardId(boardId);
    track('board_chosen', { board: boardId });
    setGameState('setup');
  };

  // skipRules: "Jugar de nuevo" entra directo al tablero, sin la pantalla de reglas.
  const startGame = async (skipRules = false) => {
    if (teams.length === 0) return;
    setReviewSent(false);
    setTimeoutInfo(null);
    const cleanTeams = teams.map((t, i) => ({ ...t, name: t.name.trim() || `${PARTICIPANT_LABEL[teamMode]} ${i + 1}`, score: 0 }));
    setTeams(cleanTeams);
    setTurnIndex(0);
    track('game_started', { board: selectedBoardId, mode: teamMode, participants: cleanTeams.length, custom: selectedBoardId === 'custom' });

    if (selectedBoardId === 'custom') {
      setCategories(JSON.parse(JSON.stringify(customCategories)));
    } else {
      const board = PRELOADED_BOARDS.find(b => b.id === selectedBoardId);
      if (board) setCategories(JSON.parse(JSON.stringify(board.categories)));
    }
    setGameState(skipRules ? 'playing' : 'howToPlay');

    if (user) {
      try {
        const statsRef = doc(db, "stats", "global");
        await updateDoc(statsRef, { gamesPlayed: increment(1) });
      } catch {
        // Si el doc no existe aún, lo creamos con 36 (35 + 1)
        try {
          await setDoc(doc(db, "stats", "global"), { gamesPlayed: 36 }, { merge: true });
        } catch (innerErr) {
          console.error("Error updating game count:", innerErr);
        }
      }
    }
  };

  const handleStartGame = () => startGame(false);

  const handleFinishGameInitiate = (reason = 'manual') => {
    const ending = reason === 'completo' ? 'completo' : 'manual';
    track('game_finished', { board: selectedBoardId, mode: teamMode, participants: teams.length, ending });
    setEndReason(ending);
    setShowResetConfirm(false);
    setActiveQuestion(null);
    setShowAnswer(false);
    setTimeoutInfo(null);
    setGameState('postgame');
    setIsTimerRunning(false);
  };

  const handleOpenQuestion = (catIndex, qIndex) => {
    if (categories[catIndex].questions[qIndex].answered) return;
    setActiveQuestion({ catIndex, qIndex, ...categories[catIndex].questions[qIndex] });
    setShowAnswer(false);
    setTimeoutInfo(null);
    setTimeLeft(20);
    setIsTimerRunning(true);
  };

  const handleShowAnswer = () => {
    setShowAnswer(true);
    setIsTimerRunning(false);
  };

  // Por turnos: el equipo en turno contesta. Acierta suma; falla o no contesta, resta.
  const currentTeam = teams.length ? teams[turnIndex % teams.length] : null;
  const handleAwardPoints = (teamId, pointsToAdd) => {
    setTeams(teams.map(t => t.id === teamId ? { ...t, score: t.score + pointsToAdd } : t));
    track('question_scored', { points: activeQuestion?.points, correct: pointsToAdd > 0 });
    setTurnIndex((i) => (i + 1) % Math.max(teams.length, 1));
    markQuestionAnswered();
  };

  const markQuestionAnswered = () => {
    const newCategories = [...categories];
    newCategories[activeQuestion.catIndex].questions[activeQuestion.qIndex].answered = true;
    setCategories(newCategories);
    setActiveQuestion(null);
    setShowAnswer(false);
    setTimeoutInfo(null);
    // Sin casillas libres: la partida termina sola y se ven los resultados.
    if (newCategories.every(c => c.questions.every(q => q.answered))) {
      handleFinishGameInitiate('completo');
    }
  };

  // Tiempo agotado sin respuesta = falló: resta al equipo en turno, revela la respuesta y pasa el turno.
  const handleTimeout = () => {
    if (!activeQuestion || showAnswer || !currentTeam) return;
    const points = activeQuestion.points;
    setTeams(ts => ts.map(t => t.id === currentTeam.id ? { ...t, score: t.score - points } : t));
    setTimeoutInfo({ name: currentTeam.name, points });
    setTurnIndex((i) => (i + 1) % Math.max(teams.length, 1));
    setShowAnswer(true);
    track('question_scored', { points, correct: false, timeout: true });
  };
  useEffect(() => { timeoutHandlerRef.current = handleTimeout; });

  const handlePostgameAction = (action) => {
    track('postgame_action', { action, board: selectedBoardId });
    if (action === 'jugar_de_nuevo') startGame(true);
    else if (action === 'otro_tablero') { setTeams(teams.map(t => ({ ...t, score: 0 }))); setGameState('chooseBoard'); }
    else if (action === 'crear_tablero') { setTeams(teams.map(t => ({ ...t, score: 0 }))); handleEnterEditor(); }
  };

  // --- FIREBASE: GUARDAR TABLERO ---
  const handleEnterEditor = () => {
    setEditingCategories(startingBoard(customCategories));
    setActiveEditCatIndex(0);
    setGameState('editor');
  };

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = 'ARQ-';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  // Crea un tablero nuevo con código libre y su llave privada de edición.
  const createNewBoard = async (categoriesToSave) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRandomCode();
      const existing = await getDoc(doc(db, "boards", code));
      if (existing.exists()) continue;
      await setDoc(doc(db, "boards", code), {
        code,
        categories: categoriesToSave,
        updatedAt: serverTimestamp(),
        creatorUid: user.uid
      });
      const key = generateEditKey();
      try {
        await setDoc(doc(db, "boardKeys", code), { key });
        storeEditKey(code, key);
        return { code, key };
      } catch (err) {
        console.error("No se pudo crear la llave de edición:", err);
        return { code, key: null };
      }
    }
    throw new Error("No se encontró un código libre");
  };

  const handleSaveEditor = async () => {
    if (!user) return;
    setIsSaving(true);

    // "check" es solo una marca del editor (pregunta de IA por revisar); no se guarda.
    const newCustomCategories = JSON.parse(JSON.stringify(editingCategories, (k, v) => (k === 'check' ? undefined : v)));

    try {
      let code = boardCode;
      let key = editKey;
      let savedAsCopy = false;

      if (code) {
        try {
          // Solo actualiza preguntas; el dueño original (creatorUid) no cambia.
          await updateDoc(doc(db, "boards", code), {
            categories: newCustomCategories,
            updatedAt: serverTimestamp()
          });
          // Tableros viejos sin llave: si soy el dueño, le creo una.
          if (!key) {
            const newKey = generateEditKey();
            try {
              await setDoc(doc(db, "boardKeys", code), { key: newKey });
              storeEditKey(code, newKey);
              key = newKey;
            } catch {
              // ya tenía llave creada en otro navegador; seguimos sin link de edición aquí
            }
          }
        } catch (err) {
          if (err?.code !== 'permission-denied' && err?.code !== 'not-found') throw err;
          // Tablero de otra persona: guardamos una copia propia con código nuevo.
          ({ code, key } = await createNewBoard(newCustomCategories));
          savedAsCopy = true;
        }
      } else {
        ({ code, key } = await createNewBoard(newCustomCategories));
      }

      setBoardCode(code);
      setEditKey(key);
      setCustomCategories(newCustomCategories);
      setSelectedBoardId('custom');
      setGameState('editorSaved');
      track('board_saved', { is_new: !boardCode || savedAsCopy, copy: savedAsCopy, categories: newCustomCategories.length });
      if (savedAsCopy) showToast('success', `Guardamos tu versión como un tablero nuevo con su propio link.`);
    } catch (error) {
      console.error("Error guardando tablero en la nube:", error);
      showToast('error', "Hubo un error al guardar en la nube. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartFreshBoard = () => {
    setShowFreshBoardConfirm(true);
  };

  // Sube el temario al Worker de IA y llena el editor con el tablero que regresa.
  const handleGenerateFromFile = async () => {
    if (!AI_URL || !aiFile || aiLoading) return;
    setAiLoading(true);
    setAiError('');
    const startedAt = Date.now();
    track('ai_generate_started', { ext: aiFile.name.split('.').pop()?.toLowerCase(), kb: Math.round(aiFile.size / 1024), categories: aiCategories });
    try {
      const form = new FormData();
      form.append('file', aiFile);
      form.append('categories', String(aiCategories));
      if (aiSubject.trim()) form.append('subject', aiSubject.trim());
      const res = await fetch(`${AI_URL.replace(/\/$/, '')}/generate`, { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.categories)) throw new Error(data.error || 'No se pudo generar el tablero. Intenta otra vez.');
      const stamp = Date.now();
      const cats = data.categories.map((c, ci) => ({
        name: c.name,
        questions: c.questions.map((q, qi) => ({ id: `${stamp}-${ci}-${qi}`, points: q.points, q: q.q, a: q.a, answered: false, ...(q.check ? { check: true } : {}) })),
      }));
      setEditingCategories(cats);
      setActiveEditCatIndex(0);
      setBoardCode('');
      setEditKey(null);
      setAiFile(null);
      setAiReview({ unchecked: Number(data.unchecked) || 0, missing: Number(data.missing) || 0 });
      track('ai_generate_done', { seconds: Math.round((Date.now() - startedAt) / 1000), categories: cats.length, unchecked: Number(data.unchecked) || 0, truncated: Boolean(data.truncated) });
      showToast('success', data.truncated
        ? 'Listo. Tu temario era largo y usamos solo la primera parte. Revisa las preguntas antes de guardar.'
        : 'Listo. Revisa las preguntas antes de guardar.');
    } catch (err) {
      setAiError(err.message || 'No se pudo generar el tablero.');
      track('ai_generate_failed', { message: String(err.message || '').slice(0, 120) });
    } finally {
      setAiLoading(false);
    }
  };

  const handleLoadSampleBoard = () => {
    setEditingCategories(JSON.parse(JSON.stringify(PRELOADED_BOARDS[0].categories)));
    setActiveEditCatIndex(0);
    setBoardCode('');
    setEditKey(null);
    track('editor_sample_loaded');
    showToast('success', 'Cargamos un tablero de ejemplo. Cámbiale el nombre y las preguntas a tu gusto.');
  };

  const handleConfirmFreshBoard = () => {
    setEditingCategories(blankBoard(4));
    setActiveEditCatIndex(0);
    setBoardCode("");
    setEditKey(null);
    setShowFreshBoardConfirm(false);
  };

  const handleCopyBoardCode = () => {
    // Copia el LINK completo /b/CODE — el canal viral para compartir tableros.
    const shareUrl = `${window.location.origin}/b/${boardCode}`;
    navigator.clipboard.writeText(shareUrl);
    track('share', { channel: 'copy', link: 'play' });
    setCodeJustCopied(true);
    setTimeout(() => setCodeJustCopied(false), 2500);
  };

  const handleCopyEditLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/e/${boardCode}/${editKey}`);
    setEditLinkJustCopied(true);
    setTimeout(() => setEditLinkJustCopied(false), 2500);
  };

  const handlePlaySavedBoard = () => {
    setSelectedBoardId('custom');
    setGameState('setup');
  };

  const handleAddCategory = () => {
    if (editingCategories.length >= 6) return;
    const newCat = {
      name: `Tema ${editingCategories.length + 1}`,
      questions: [
        { id: Date.now() + "1", points: 100, q: "", a: "", answered: false },
        { id: Date.now() + "2", points: 200, q: "", a: "", answered: false },
        { id: Date.now() + "3", points: 300, q: "", a: "", answered: false },
        { id: Date.now() + "4", points: 400, q: "", a: "", answered: false },
        { id: Date.now() + "5", points: 500, q: "", a: "", answered: false },
      ]
    };
    setEditingCategories([...editingCategories, newCat]);
    setActiveEditCatIndex(editingCategories.length);
  };

  const handleRemoveCategory = () => {
    if (editingCategories.length <= 1) return;
    const updated = editingCategories.filter((_, idx) => idx !== activeEditCatIndex);
    setEditingCategories(updated);
    setActiveEditCatIndex(Math.max(0, activeEditCatIndex - 1));
  };

  const handleUpdateCategoryName = (name) => {
    const updated = [...editingCategories];
    updated[activeEditCatIndex].name = name;
    setEditingCategories(updated);
  };

  const handleUpdateQuestion = (qIndex, field, value) => {
    const updated = [...editingCategories];
    updated[activeEditCatIndex].questions[qIndex][field] = value;
    setEditingCategories(updated);
  };

  // Sube o baja una pregunta: los puntos se quedan en su fila, se mueve el contenido.
  const handleMoveQuestion = (qIndex, dir) => {
    const to = qIndex + dir;
    const qs = editingCategories[activeEditCatIndex].questions;
    if (to < 0 || to >= qs.length) return;
    const updated = editingCategories.map((c, ci) => (ci !== activeEditCatIndex ? c : {
      ...c,
      questions: c.questions.map((q, i) => {
        if (i !== qIndex && i !== to) return q;
        const src = c.questions[i === qIndex ? to : qIndex];
        const { check, ...rest } = { ...q, q: src.q, a: src.a, check: src.check };
        return check ? { ...rest, check } : rest;
      }),
    }));
    setEditingCategories(updated);
  };

  const handleClearCheck = (qIndex) => {
    const updated = [...editingCategories];
    delete updated[activeEditCatIndex].questions[qIndex].check;
    setEditingCategories(updated);
  };

  // --- FIREBASE: GUARDAR COMENTARIO ---
  // Comprime imágenes en el navegador antes de subirlas a Firestore.
  // Máx 1200px en el lado mayor + JPEG calidad 0.8.
  // Si aun así pesa demasiado, baja la calidad a 0.6.
  // Con esto las imágenes quedan típicamente entre 100-300 KB,
  // muy por debajo del límite de 1 MB por documento de Firestore.
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    // Reset el input para que se pueda volver a seleccionar el mismo archivo después
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('error', "Solo se aceptan archivos de imagen.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('error', "La imagen original es muy grande. Máximo 10 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIMENSION = 1200;
        let { width, height } = img;
        if (width > height && width > MAX_DIMENSION) {
          height = Math.round((height * MAX_DIMENSION) / width);
          width = MAX_DIMENSION;
        } else if (height >= width && height > MAX_DIMENSION) {
          width = Math.round((width * MAX_DIMENSION) / height);
          height = MAX_DIMENSION;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let compressed = canvas.toDataURL('image/jpeg', 0.8);
        const approxBytes = compressed.length * 0.75;
        if (approxBytes > 700 * 1024) {
          compressed = canvas.toDataURL('image/jpeg', 0.6);
        }

        setNewCommentImage(compressed);
      };
      img.onerror = () => {
        showToast('error', "No se pudo procesar la imagen. Prueba con otro archivo.");
      };
      img.src = event.target.result;
    };
    reader.onerror = () => {
      showToast('error', "Error leyendo el archivo. Intenta con otra imagen.");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!newCommentName.trim() || !newCommentText.trim() || !user) return;

    setIsSubmittingComment(true);
    const randomColor = pickCommentColor();
    const dateObj = new Date();
    const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    const formattedDate = `${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`;

    try {
      // Si hay imagen, súbela a Cloudinary primero y guarda solo la URL
      let imageUrl = null;
      if (newCommentImage) {
        imageUrl = await uploadImageToCloudinary(newCommentImage);
      }

      const commentData = {
        name: newCommentName,
        role: newCommentRole,
        school: newCommentSchool,
        rating: newCommentRating,
        text: newCommentText,
        date: formattedDate,
        color: randomColor,
        image: imageUrl,
        approved: false,
        timestamp: serverTimestamp()
      };

      await addDoc(collection(db, "comments"), commentData);

      setNewCommentName("");
      setNewCommentText("");
      setNewCommentSchool("");
      setNewCommentRole("Profesor");
      setNewCommentRating(5);
      setNewCommentImage(null);

      showToast('success', "¡Gracias por tu comentario! Está pendiente de revisión y aparecerá publicado en breve.");

      if (gameState === 'postgame') {
        setReviewSent(true);
      } else if (showCommentModal) {
        setShowCommentModal(false);
      }
    } catch (error) {
      console.error("Error guardando comentario:", error);
      showToast('error', "Hubo un error al publicar el comentario. Si subiste una foto, revisa tu conexión e intenta de nuevo.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText("https://arquitrivia.com");
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const rememberLead = (state) => {
    setLeadState(state);
    try { localStorage.setItem(LEAD_KEY, state); } catch { /* sin storage */ }
  };

  const handleSubmitLead = async (e) => {
    e.preventDefault();
    const name = leadForm.name.trim();
    const email = leadForm.email.trim().toLowerCase();
    const school = leadForm.school.trim();
    if (!name || !school || !EMAIL_RE.test(email)) {
      setLeadError('Revisa que estén tu nombre, tu escuela y un correo válido.');
      return;
    }
    setLeadSending(true);
    setLeadError('');
    try {
      await addDoc(collection(db, 'leads'), {
        name: name.slice(0, 100),
        email: email.slice(0, 200),
        school: school.slice(0, 150),
        origin: 'saved',
        createdBoard: true,
        boardCode: boardCode || '',
        utm: getUtms(),
        createdAt: serverTimestamp(),
      });
      track('datos_dejados', { origin: 'saved', ...getUtms() });
      rememberLead('done');
    } catch (err) {
      console.error('Error guardando datos:', err);
      setLeadError('No se pudo enviar. Revisa tu conexión e intenta otra vez.');
    } finally {
      setLeadSending(false);
    }
  };

  const handleFinalizeCleanupToHome = () => {
    setGameState('landing');
    setTeams([]);
    setActiveQuestion(null);
    setShowAnswer(false);
  };

  // --- VISTA: CARGA DE DEEP LINK (/b/:code) ---
  if (gameState === 'deepLinkLoading') {
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans flex items-center justify-center px-6">
        {renderToast()}
        <div className="text-center">
          <Loader2 size={56} className="animate-spin mx-auto mb-6 text-black" />
          <p className="font-black uppercase tracking-widest text-sm md:text-base">Cargando tablero compartido...</p>
        </div>
      </div>
    );
  }

  // --- VISTA: LANDING PAGE ---
  if (gameState === 'landing') {
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans selection:bg-[#ffe600] selection:text-black relative flex flex-col">
        {renderToast()}
        <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{
          backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          maskImage: 'linear-gradient(to bottom, white, transparent 60%)',
          WebkitMaskImage: 'linear-gradient(to bottom, white, transparent 60%)'
        }}></div>

        <header className="relative z-50 border-b-4 border-black bg-white sticky top-0 shrink-0">
          <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
            <Logo className="text-2xl" />
            <nav className="hidden md:flex gap-8 font-bold text-sm tracking-wide uppercase">
              <a href="#como-jugar" className="hover:text-[#ff3366] transition-colors">Cómo Jugar</a>
              <a href="#reglas" className="hover:text-[#00d0ff] transition-colors">Reglas</a>
              <a href="#comentarios" className="hover:text-[#00ff66] transition-colors">Comunidad</a>
            </nav>
            <button
              onClick={() => setGameState('chooseBoard')}
              className="bg-black text-white font-bold px-6 py-3 border-2 border-black hover:bg-[#ffe600] hover:text-black transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px]"
            >
              Iniciar Partida
            </button>
          </div>
        </header>

        <main className="relative z-10 flex-1">
          <section className="max-w-7xl mx-auto px-6 pt-8 pb-12 md:pt-8 flex flex-col items-center text-center">

            <h1 className="text-5xl md:text-[min(4.5rem,11vh)] lg:text-[min(6rem,11vh)] font-black tracking-tighter leading-[0.9] mb-6 uppercase max-w-5xl">
              Haz inolvidable tu clase de <br className="hidden md:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-black to-gray-500 inline-block transition-opacity duration-300" style={{ WebkitTextStroke: '2px black' }}>
                {SUBJECTS[subjectIndex]}
              </span>
            </h1>

            <div className="bg-[#ff3366] border-4 border-black px-6 py-4 md:px-8 md:py-5 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] max-w-4xl mb-8 -rotate-1 transform transition-transform hover:rotate-0 duration-300">
              <p className="text-base md:text-lg font-bold text-white leading-snug">
                El grupo entero discutiendo, levantando la mano, contando puntos como si fuera la final de algo. arquitrivia es el formato que convierte el repaso del temario en eso, en una hora de clase. Tú pones el temario; lo demás ya está armado.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-5xl mb-8 text-left">
              <button
                onClick={() => setGameState('chooseBoard')}
                className="bg-[#ffe600] text-black border-4 border-black p-5 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px] transition-all flex flex-col gap-2 text-left focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#ff3366]"
              >
                <span className="text-xs md:text-sm font-black uppercase tracking-widest">Con tableros de muestra</span>
                <span className="text-3xl md:text-4xl font-black uppercase tracking-tighter leading-none">Jugar una partida rápida</span>
                <span className="text-base md:text-lg font-bold leading-snug">5 tableros listos por tema. A jugar en 2 minutos.</span>
                <span className="mt-auto mt-2 bg-black text-white px-5 py-3 font-black uppercase tracking-wide text-lg flex items-center justify-center gap-3">Elegir tablero <Play size={22} strokeWidth={3} fill="currentColor" /></span>
              </button>
              <button
                onClick={() => { track('editor_opened', { from: 'landing' }); handleEnterEditor(); }}
                className="bg-[#00d0ff] text-black border-4 border-black p-5 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px] transition-all flex flex-col gap-2 text-left focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#ff3366]"
              >
                <span className="text-xs md:text-sm font-black uppercase tracking-widest">Tu materia</span>
                <span className="text-3xl md:text-4xl font-black uppercase tracking-tighter leading-none">Crear mi tablero</span>
                <span className="text-base md:text-lg font-bold leading-snug">Con tu temario. Te llega el link por WhatsApp.</span>
                <span className="mt-auto mt-2 bg-black text-white px-5 py-3 font-black uppercase tracking-wide text-lg flex items-center justify-center gap-3">Empezar <Settings size={22} strokeWidth={3} /></span>
              </button>
            </div>

            <div className="inline-flex items-center gap-3 bg-white border-4 border-black px-6 py-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <div className="w-3 h-3 bg-[#00ff66] rounded-full animate-pulse"></div>
              <span className="font-black uppercase tracking-widest text-xs md:text-sm text-gray-600">
                Ya se han jugado <span className="text-black text-lg mx-1">{gamesPlayed}</span> partidas
              </span>
            </div>
          </section>

          <section id="como-jugar" className="border-t-4 border-black bg-white">
            <div className="max-w-7xl mx-auto px-6 py-24">
              <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-16 uppercase text-center bg-[#faf9f6] inline-block border-4 border-black px-8 py-4 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] -rotate-1 mx-auto block w-fit">¿Cómo funciona?</h2>

              <div className="grid md:grid-cols-3 gap-8">
                <div className="bg-[#faf9f6] border-4 border-black p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] flex flex-col items-start hover:-translate-y-2 transition-transform">
                  <div className="bg-[#ffe600] border-4 border-black p-4 mb-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <Lightbulb size={32} strokeWidth={3} />
                  </div>
                  <h3 className="text-2xl font-black mb-4 uppercase">1. Personaliza</h3>
                  <p className="font-medium text-gray-600 leading-relaxed">Tu temario ya lo tienes en la cabeza. Vacíalo en el editor en diez minutos — categorías, preguntas, respuestas, listo. O parte de uno de nuestros cinco tableros precargados de Historia, Estructuras, Diseño, Urbanismo o Sustentabilidad.</p>
                </div>
                <div className="bg-[#faf9f6] border-4 border-black p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] flex flex-col items-start md:translate-y-8 hover:-translate-y-2 transition-transform">
                  <div className="bg-[#00d0ff] border-4 border-black p-4 mb-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <MonitorPlay size={32} strokeWidth={3} />
                  </div>
                  <h3 className="text-2xl font-black mb-4 uppercase">2. Proyecta</h3>
                  <p className="font-medium text-gray-600 leading-relaxed">Divide al grupo en equipos (filas, mesas, como prefieras). Conecta tu laptop al cañón. Eso es todo. La interfaz está diseñada para verse perfecta proyectada — letras grandes, contraste alto, cero distracciones.</p>
                </div>
                <div className="bg-[#faf9f6] border-4 border-black p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] flex flex-col items-start hover:-translate-y-2 transition-transform">
                  <div className="bg-[#00ff66] border-4 border-black p-4 mb-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <Trophy size={32} strokeWidth={3} />
                  </div>
                  <h3 className="text-2xl font-black mb-4 uppercase">3. Compite</h3>
                  <p className="font-medium text-gray-600 leading-relaxed">Por turnos, cada equipo elige casilla. Veinte segundos para responder. Aciertan, suman. Fallan o se quedan callados, restan. Tú revelas la respuesta y asignas puntos con un clic. Una hora vuela.</p>
                </div>
              </div>
            </div>
          </section>

          <section id="reglas" className="border-t-4 border-black bg-[#faf9f6] py-24">
            <div className="max-w-5xl mx-auto px-6">
              <div className="bg-white border-4 border-black p-8 md:p-12 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <Info size={200} />
                </div>

                <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-4 uppercase relative z-10">Las 3 Reglas de Oro</h2>
                <p className="text-xl font-bold text-gray-600 mb-12 relative z-10">Conoce el reglamento oficial de arquitrivia antes de competir.</p>

                <div className="space-y-8 relative z-10">
                  <div className="flex gap-6 items-start">
                    <div className="bg-[#00ff66] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">1</div>
                    <div>
                      <h3 className="text-2xl font-black uppercase mb-2">Acierta o castiga</h3>
                      <p className="font-medium text-gray-700 leading-relaxed text-lg">
                        Se juega por turnos: el equipo en turno elige la casilla y <strong>tiene que contestar</strong>. Si acierta, suma. Si falla o se queda callado, <strong className="text-[#ff3366]">resta</strong>. Así que nada de quemar la de 500 quedándose callado: si la eliges, te la juegas.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-6 items-start">
                    <div className="bg-[#00d0ff] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">2</div>
                    <div>
                      <h3 className="text-2xl font-black uppercase mb-2">El reloj no perdona</h3>
                      <p className="font-medium text-gray-700 leading-relaxed text-lg">
                        <strong>Veinte segundos</strong> por pregunta para debatir, dudar, gritar la respuesta. Si llega a cero sin respuesta, cuenta como error: se restan los puntos y pasa el turno.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-6 items-start">
                    <div className="bg-[#ffe600] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">3</div>
                    <div>
                      <h3 className="text-2xl font-black uppercase mb-2">Pregunta quemada</h3>
                      <p className="font-medium text-gray-700 leading-relaxed text-lg">
                        Casilla abierta es casilla jugada. Da igual si fue acierto, error o silencio: una vez revelada la respuesta, queda <strong>sellada</strong> por el resto de la partida.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="comentarios" className="border-t-4 border-black bg-[#ff3366] overflow-hidden relative z-10">
            <div className="max-w-7xl mx-auto px-6 py-24 relative z-10">
              <div className="text-center mb-16">
                <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-white uppercase mb-4" style={{ textShadow: '4px 4px 0px #000' }}>
                  Comunidad arquitrivia
                </h2>
                <p className="text-xl font-bold text-black bg-white inline-block px-4 py-2 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transform -rotate-1">
                  {comments.length > 0 ? 'Esto dicen quienes ya lo jugaron en clase.' : '¿Ya lo jugaste en clase? Sé el primero en contarnos cómo te fue.'}
                </p>
              </div>

              {comments.length > 0 && <div className="columns-1 md:columns-2 lg:columns-3 gap-6 space-y-6">
                {comments.map((comment, i) => (
                  <div
                    key={comment.id}
                    className="break-inside-avoid bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-2 flex flex-col"
                    style={{
                      transform: `rotate(${i % 2 === 0 ? '1deg' : '-1deg'})`
                    }}
                  >
                    <div className="flex gap-1 mb-3">
                      {[1, 2, 3, 4, 5].map(s => <Star key={s} size={16} fill={s <= (comment.rating || 5) ? "#000" : "transparent"} className="text-black" />)}
                    </div>
                    {comment.image && (
                      <div className="mb-4 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-white p-2 transform -rotate-1">
                        <img src={comment.image} alt="Evidencia de clase" className="w-full h-32 md:h-48 object-cover border-2 border-black" />
                      </div>
                    )}
                    <p className="font-bold text-lg mb-6 leading-snug flex-grow">"{comment.text}"</p>
                    <div className="border-t-4 border-black pt-4 mt-auto">
                      <div className="font-black uppercase tracking-widest text-sm mb-1">{comment.name}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
                          <span className="bg-[#ffe600] border-2 border-black px-2 py-1 text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">{comment.role || "Profesor"}</span>
                          {comment.school && <span className="bg-white border-2 border-black px-2 py-1 text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">{comment.school}</span>}
                        </div>
                        <span className="text-[10px] font-bold text-black/60 uppercase mt-2">{comment.date}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>}

              <div className="mt-16 text-center">
                <button
                  onClick={() => setShowCommentModal(true)}
                  className="bg-white text-black font-black text-xl px-8 py-5 border-4 border-black transition-all shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] inline-flex items-center justify-center gap-3 uppercase tracking-wide"
                >
                  <MessageSquareHeart size={28} /> ¿Ya jugaste? ¿Qué te pareció? Cuéntanos aquí
                </button>
                <p className="mt-4 font-bold text-white text-lg">Tus comentarios nos ayudan muchísimo a mejorar y mantener viva la plataforma.</p>
              </div>
            </div>
          </section>

          <section id="faq" className="border-t-4 border-black bg-[#faf9f6] relative py-24 z-10">
            <div className="max-w-4xl mx-auto px-6 relative z-10">
              <div className="text-center mb-12">
                <div className="inline-block bg-[#00ff66] border-4 border-black px-4 py-2 font-black text-sm uppercase tracking-widest mb-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -rotate-1">
                  Preguntas Frecuentes
                </div>
                <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-4 uppercase">Lo que más nos preguntan</h2>
              </div>

              <div className="space-y-4">
                {FAQ.map((item, idx) => (
                  <details key={idx} className="bg-white border-4 border-black p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] group">
                    <summary className="font-black text-lg md:text-xl uppercase tracking-tight cursor-pointer flex items-center justify-between gap-4 list-none">
                      <span>{item.q}</span>
                      <ChevronRight size={24} strokeWidth={3} className="shrink-0 group-open:rotate-90 transition-transform" />
                    </summary>
                    <p className="font-medium text-gray-700 leading-relaxed mt-4 pt-4 border-t-2 border-black/10">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section id="compartir" className="border-t-4 border-black bg-white relative py-24 z-10">
            <div className="max-w-5xl mx-auto px-6 relative z-10 text-center">

              <div className="bg-white border-4 border-black p-8 md:p-16 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
                  <Share2 size={200} />
                </div>

                <div className="relative z-10">
                  <div className="inline-block bg-[#00d0ff] border-4 border-black px-6 py-2 font-black text-sm uppercase tracking-widest mb-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -rotate-2">
                    Únete a nuestra misión
                  </div>

                  <h2 className="text-4xl md:text-6xl font-black tracking-tighter mb-6 uppercase">
                    ¿Te ha funcionado? Pásalo.
                  </h2>

                  <p className="text-xl md:text-2xl font-bold text-black/80 mb-12 max-w-3xl mx-auto leading-relaxed">
                    arquitrivia es gratis y va a seguir siendo gratis. La única manera de que llegue a más facultades es que la gente que ya la usa la recomiende. Si te funcionó en clase, mándale el link a otro profe — o a un alumno organizando un repaso para parcial.
                  </p>

                  <div className="flex flex-wrap justify-center gap-4 md:gap-6">
                    <button
                      onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent('Descubre arquitrivia: trivia para clases de arquitectura, hecha por estudiantes. Cinco tableros listos o crea el tuyo en 10 min. Cero costo, cero registro. https://arquitrivia.com')}`, '_blank')}
                      className="bg-[#faf9f6] text-[#25D366] hover:bg-[#25D366] hover:text-white border-4 border-black font-black text-lg px-6 py-4 flex items-center gap-3 uppercase tracking-widest transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px]"
                    >
                      <MessageCircle size={24} strokeWidth={3} /> WhatsApp
                    </button>
                    <button
                      onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent('Encontré arquitrivia: trivia para clases de arquitectura, gratis, sin registro. Cinco tableros listos o creas el tuyo.')}&url=${encodeURIComponent('https://arquitrivia.com')}`, '_blank')}
                      className="bg-[#faf9f6] text-[#1DA1F2] hover:bg-[#1DA1F2] hover:text-white border-4 border-black font-black text-lg px-6 py-4 flex items-center gap-3 uppercase tracking-widest transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px]"
                    >
                      <Twitter size={24} strokeWidth={3} /> X (Twitter)
                    </button>
                    <button
                      onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://arquitrivia.com')}`, '_blank')}
                      className="bg-[#faf9f6] text-[#4267B2] hover:bg-[#4267B2] hover:text-white border-4 border-black font-black text-lg px-6 py-4 flex items-center gap-3 uppercase tracking-widest transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px]"
                    >
                      <Facebook size={24} strokeWidth={3} /> Facebook
                    </button>
                    <button
                      onClick={handleCopyLink}
                      className={`${copiedLink ? 'bg-[#00ff66] text-black' : 'bg-[#faf9f6] text-black hover:bg-black hover:text-white'} border-4 border-black font-black text-lg px-6 py-4 flex items-center gap-3 uppercase tracking-widest transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px]`}
                    >
                      <Link size={24} strokeWidth={3} /> {copiedLink ? '¡Enlace Copiado!' : 'Copiar Link'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="historia" className="border-t-4 border-black bg-[#ffe600] relative z-10">
            <div className="max-w-4xl mx-auto px-6 py-24 text-center">
              <h2 className="text-3xl md:text-5xl font-black tracking-tighter mb-8 uppercase">Nacido por necesidad</h2>
              <p className="text-xl md:text-2xl font-bold leading-relaxed mb-8">
                "Esta herramienta fue creada porque tener que ver otra presentación de PowerPoint a las 7 AM sobre columnas dóricas era humanamente insostenible."
              </p>
              <div className="font-bold uppercase tracking-widest text-sm bg-white border-2 border-black inline-block px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">— Hecho por estudiantes, para estudiantes.</div>
            </div>
          </section>
        </main>
        <Footer />

        {showCommentModal && (
          <div className="fixed inset-0 bg-[#faf9f6]/95 z-[100] flex items-start justify-center p-4 pt-12 md:pt-20 backdrop-blur-md overflow-y-auto">
            <div ref={commentModalRef} role="dialog" aria-modal="true" aria-label="Deja tu comentario" className="relative z-10 w-full max-w-4xl bg-[#ff3366] border-4 border-black p-6 md:p-12 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] mb-24 shrink-0">
              <button
                onClick={() => setShowCommentModal(false)}
                aria-label="Cerrar modal de comentarios"
                className="absolute top-4 right-4 bg-white border-4 border-black p-2 hover:bg-[#ffe600] transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] z-20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#00d0ff]"
              >
                <X size={24} strokeWidth={4} />
              </button>

              <div className="text-center mb-8">
                <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tighter mb-4 text-white" style={{ textShadow: '3px 3px 0px #000' }}>Deja tu firma</h2>
                <p className="text-white font-bold text-lg">Nos ayuda muchísimo a mejorar la plataforma.</p>
              </div>

              <form onSubmit={handleSubmitComment} className="bg-white border-4 border-black p-6 md:p-8 relative z-10 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-left">
                <div className="space-y-6">
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Tu Nombre o Apodo</label>
                    <input type="text" value={newCommentName} onChange={(e) => setNewCommentName(e.target.value.slice(0, 100))} maxLength={100} placeholder="Ej: Profe Roberto, Ana..." required className="w-full bg-[#faf9f6] border-4 border-black px-4 py-3 font-bold focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Tu Rol</label>
                      <div className="relative">
                        <select value={newCommentRole} onChange={(e) => setNewCommentRole(e.target.value)} className="w-full bg-[#faf9f6] border-4 border-black px-4 py-3 font-bold focus:outline-none focus:ring-4 focus:ring-[#ffe600] appearance-none transition-colors shadow-inner uppercase text-sm cursor-pointer">
                          <option value="Profesor">Profesor / Docente</option>
                          <option value="Estudiante">Estudiante / Alumno</option>
                          <option value="Arquitecto">Arquitecto Profesional</option>
                          <option value="Otro">Otro</option>
                        </select>
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"><ChevronRight size={20} className="rotate-90" /></div>
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Universidad / Institución (Opcional)</label>
                      <input type="text" value={newCommentSchool} onChange={(e) => setNewCommentSchool(e.target.value)} placeholder="Ej: UNAM, Tec..." className="w-full bg-[#faf9f6] border-4 border-black px-4 py-3 font-bold focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Calificación</label>
                    <div className="flex gap-2 bg-[#faf9f6] border-4 border-black p-3 w-fit shadow-inner">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button type="button" key={star} onClick={() => setNewCommentRating(star)} className="hover:scale-110 transition-transform">
                          <Star size={32} fill={newCommentRating >= star ? "#000" : "transparent"} className="text-black" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Comentarios sobre tu experiencia</label>
                    <textarea value={newCommentText} onChange={(e) => setNewCommentText(e.target.value.slice(0, 1000))} maxLength={1000} rows="3" required placeholder="Cuéntanos cómo fue la dinámica con tu grupo..." className="w-full bg-[#faf9f6] border-4 border-black px-4 py-3 font-medium focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner resize-none" />
                    <div className={`text-xs font-bold uppercase tracking-widest text-right mt-1 ${newCommentText.length > 900 ? 'text-[#ff3366]' : 'text-gray-400'}`}>{newCommentText.length}/1000</div>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Evidencia de clase (Opcional 📸)</label>
                    <div className="relative overflow-hidden bg-[#faf9f6] border-4 border-black border-dashed p-6 text-center hover:bg-[#ffe600]/20 transition-colors cursor-pointer group">
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                      <div className="flex flex-col items-center gap-2 pointer-events-none">
                        <Camera size={32} className="text-gray-400 group-hover:text-black transition-colors" />
                        <span className="font-bold uppercase text-sm text-gray-500 group-hover:text-black transition-colors">
                          {newCommentImage ? "¡Foto cargada! Haz clic para cambiarla" : "Haz clic aquí para subir una foto"}
                        </span>
                      </div>
                    </div>
                    {newCommentImage && (
                      <div className="mt-4 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] w-32 h-32 relative transform -rotate-2 bg-white p-2">
                        <img src={newCommentImage} alt="Preview" className="w-full h-full object-cover border-2 border-black" />
                        <button type="button" onClick={() => setNewCommentImage(null)} aria-label="Eliminar foto cargada" className="absolute -top-3 -right-3 bg-[#ff3366] text-white border-2 border-black p-1 hover:scale-110 transition-transform z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-black" title="Eliminar foto">
                          <X size={16} strokeWidth={4} />
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmittingComment}
                    className="w-full bg-black text-white hover:bg-[#ffe600] hover:text-black font-black text-xl py-5 border-4 border-black transition-all flex justify-center items-center gap-3 uppercase tracking-wide shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] mt-4 disabled:bg-gray-400"
                  >
                    {isSubmittingComment ? <Loader2 className="animate-spin" /> : <MessageSquareHeart size={24} />}
                    {isSubmittingComment ? "Publicando..." : "Pegar en la Pizarra"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    );
  }

  // --- VISTA: PÁGINA DE TEMA (/tema/:slug) — también es la página de SEO de cada tablero ---
  const topicBoard = gameState === 'topic' ? boardBySlug(location.pathname.split('/')[2]) : null;
  if (gameState === 'topic' && topicBoard) {
    const board = topicBoard;
    const otherBoards = PRELOADED_BOARDS.filter(b => b.id !== board.id);
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black flex flex-col relative overflow-x-hidden font-sans">
        {renderToast()}
        <header className="relative z-10 border-b-4 border-black bg-white px-6 py-4 flex flex-wrap gap-4 justify-between items-center sticky top-0 shrink-0">
          <RouterLink to="/" className="flex items-center gap-2 font-black uppercase hover:underline">
            <ArrowLeft size={20} /> Inicio
          </RouterLink>
          <RouterLink to="/tema" className="font-black uppercase text-sm tracking-widest hover:underline">Todos los temas</RouterLink>
        </header>
        <main className="relative z-10 max-w-7xl mx-auto px-6 py-10 md:py-14 w-full flex-1">
          <div className="border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] bg-white mb-12">
            <div className="h-6 border-b-4 border-black" style={{ backgroundColor: board.color }}></div>
            <div className="p-6 md:p-10">
              <p className="text-xs md:text-sm font-black uppercase tracking-widest mb-3">Tablero de muestra · {countQuestions(board)} preguntas</p>
              <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tighter leading-none mb-4">Trivia de {board.topic}</h1>
              <p className="text-lg md:text-xl font-bold text-gray-700 max-w-3xl mb-8">{board.intro}</p>
              <div className="flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => { track('topic_play', { board: board.id }); handleChooseBoard(board.id); }}
                  className="bg-black text-white border-4 border-black px-8 py-4 text-lg md:text-xl font-black uppercase tracking-widest shadow-[6px_6px_0px_0px_rgba(255,230,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all flex items-center justify-center gap-3"
                >
                  Jugar este tablero <Play size={20} fill="currentColor" />
                </button>
                <button
                  onClick={() => { track('editor_opened', { from: 'topic' }); handleEnterEditor(); }}
                  className="bg-white text-black border-4 border-black px-8 py-4 text-lg font-black uppercase tracking-widest shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
                >
                  Crear uno con mi temario
                </button>
              </div>
            </div>
          </div>

          <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tighter mb-6">Las preguntas</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-14">
            {board.categories.map((cat) => (
              <section key={cat.name} className="bg-white border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                <h3 className="text-xl md:text-2xl font-black uppercase tracking-tighter p-4 border-b-4 border-black" style={{ backgroundColor: board.color }}>{cat.name}</h3>
                <ol className="divide-y-2 divide-black/10">
                  {cat.questions.map((q) => (
                    <li key={q.id} className="p-4">
                      <p className="font-bold"><span className="font-black mr-2">{q.points}</span>{q.q}</p>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-sm font-black uppercase tracking-widest text-gray-600">Ver respuesta</summary>
                        <p className="mt-1 font-bold">{q.a}</p>
                      </details>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          <section className="bg-[#ffe600] border-4 border-black p-6 md:p-8 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] mb-14">
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tighter mb-4">Cómo se juega en el salón</h2>
            <ol className="list-decimal list-inside space-y-2 text-lg font-bold">
              <li>Proyecta arquitrivia en el cañón o la tele y arma de 1 a 4 equipos.</li>
              <li>Por turnos, cada equipo elige categoría y puntos. Si acierta suma; si falla o no contesta, resta.</li>
              <li>Gana el equipo con más puntos cuando se acaba el tablero.</li>
            </ol>
          </section>

          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tighter mb-6">Otros temas</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {otherBoards.map((b) => (
              <RouterLink key={b.id} to={topicPath(b)} className="bg-white border-4 border-black p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all">
                <span className="block h-3 mb-3 border-2 border-black" style={{ backgroundColor: b.color }}></span>
                <span className="text-xl font-black uppercase tracking-tighter leading-tight">Trivia de {b.topic}</span>
              </RouterLink>
            ))}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // --- VISTA: SETUP / LOGIN ---
  // --- VISTA: ELEGIR TABLERO ---
  if (gameState === 'chooseBoard' || gameState === 'topic') {
    const hasCustomBoard = Boolean(boardCode);
    return (
      <div className="min-h-screen bg-[#f6f5f1] text-[#1a1a1a] flex flex-col font-sans">
        {renderToast()}
        <header className="sticky top-0 z-50 bg-white border-b border-[#e6e4df] px-4 md:px-8 h-16 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-4 md:gap-5 min-w-0">
            <button onClick={() => setGameState('landing')} className="flex items-center gap-1.5 text-sm text-[#5c5a54] hover:text-black shrink-0">
              <ArrowLeft size={16} /> Inicio
            </button>
            <span className="font-black text-xl tracking-tight hidden sm:inline">arquitrivia</span>
          </div>
          <StepIndicator current={1} />
        </header>
        <main className="max-w-6xl mx-auto px-4 md:px-8 py-8 md:py-12 w-full flex-1">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight mb-2">¿Qué tablero jugamos?</h1>
          <p className="text-base text-[#5c5a54] mb-8">Cada tablero trae 4 temas y 20 preguntas. Elige uno para seguir.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
            {hasCustomBoard && (
              <button
                onClick={() => handleChooseBoard('custom')}
                className="bg-white rounded-xl border-2 border-black hover:shadow-md transition-shadow flex flex-col text-left overflow-hidden"
              >
                <div className="h-2 bg-[#ffe600]"></div>
                <div className="p-5 flex flex-col gap-1.5 flex-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#8a877f]">Tu tablero</span>
                  <span className="text-lg font-bold leading-snug">Mi tablero personalizado</span>
                  <span className="text-sm text-[#5c5a54]">{customCategories.length} temas · {customCategories.reduce((n, c) => n + c.questions.length, 0)} preguntas</span>
                  <span className="mt-auto pt-3 text-sm font-semibold flex items-center gap-1">Jugar <ChevronRight size={16} /></span>
                </div>
              </button>
            )}
            {PRELOADED_BOARDS.map((board) => (
              <button
                key={board.id}
                onClick={() => handleChooseBoard(board.id)}
                className="bg-white rounded-xl border border-[#e6e4df] hover:border-black hover:shadow-md transition-all flex flex-col text-left overflow-hidden"
              >
                <div className="h-2" style={{ backgroundColor: board.color }}></div>
                <div className="p-5 flex flex-col gap-1.5 flex-1">
                  <span className="text-lg font-bold leading-snug">{board.title}</span>
                  <span className="text-sm text-[#5c5a54]">{board.description}</span>
                  <span className="mt-auto pt-3 text-sm font-semibold flex items-center gap-1">{countQuestions(board)} preguntas <ChevronRight size={16} /></span>
                </div>
              </button>
            ))}
            <button
              onClick={() => { track('editor_opened', { from: 'choose_board' }); handleEnterEditor(); }}
              className="rounded-xl border-2 border-dashed border-[#c9c6be] hover:border-black hover:bg-white transition-colors p-5 flex flex-col justify-center gap-1.5 text-left min-h-[150px]"
            >
              <span className="text-lg font-bold leading-snug flex items-center gap-2"><Plus size={18} /> Tu propio tablero</span>
              <span className="text-sm text-[#5c5a54]">Sube tu cuestionario o escribe tus preguntas.</span>
            </button>
          </div>
        </main>
        <WorkFooter />
      </div>
    );
  }

  // --- VISTA: EQUIPOS / JUGADORES ---
  if (gameState === 'setup') {
    const label = PARTICIPANT_LABEL[teamMode];
    const selectedBoard = PRELOADED_BOARDS.find(b => b.id === selectedBoardId) || PRELOADED_BOARDS[0];
    const selectedBoardTitle = selectedBoardId === 'custom' ? 'Mi tablero personalizado' : selectedBoard.title;
    const boardQuestions = selectedBoardId === 'custom'
      ? customCategories.reduce((n, c) => n + c.questions.length, 0)
      : countQuestions(selectedBoard);
    const peopleWord = teamMode === 'equipos' ? (teams.length === 1 ? 'equipo' : 'equipos') : (teams.length === 1 ? 'jugador' : 'jugadores');
    return (
      <div className="min-h-screen bg-[#f6f5f1] text-[#1a1a1a] flex flex-col font-sans">
        {renderToast()}
        <header className="sticky top-0 z-50 bg-white border-b border-[#e6e4df] px-4 md:px-8 h-16 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-4 md:gap-5 min-w-0">
            <button onClick={() => setGameState('chooseBoard')} className="flex items-center gap-1.5 text-sm text-[#5c5a54] hover:text-black shrink-0">
              <ArrowLeft size={16} /> Cambiar tablero
            </button>
            <span className="font-black text-xl tracking-tight hidden sm:inline">arquitrivia</span>
          </div>
          <StepIndicator current={2} />
        </header>
        <main className="max-w-6xl mx-auto px-4 md:px-8 py-8 md:py-12 w-full flex-1 flex flex-col lg:flex-row gap-8 lg:gap-10">
          <div className="flex-1 flex flex-col gap-5 min-w-0">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight mb-2">¿Quiénes juegan?</h1>
              <p className="text-base text-[#5c5a54]">Por equipos o uno contra uno. Cambia los nombres si quieres, o dale directo a jugar.</p>
            </div>
            <div role="group" aria-label="Modo de juego" className="inline-flex self-start bg-[#ebe9e3] rounded-lg p-1">
              {[['equipos', 'Por equipos'], ['personas', 'Por personas']].map(([mode, text]) => (
                <button
                  key={mode}
                  onClick={() => handleChangeTeamMode(mode)}
                  aria-pressed={teamMode === mode}
                  className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${teamMode === mode ? 'bg-white text-black shadow-sm' : 'text-[#5c5a54] hover:text-black'}`}
                >
                  {text}
                </button>
              ))}
            </div>
            <ul className="flex flex-col gap-3">
              {teams.map((t, index) => (
                <li key={t.id} className="flex items-center gap-3 bg-white rounded-xl border border-[#e6e4df] px-3 py-2.5 focus-within:border-black">
                  <span className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg border border-black font-bold" style={{ backgroundColor: TEAM_COLORS[index % TEAM_COLORS.length] }}>{index + 1}</span>
                  <label htmlFor={`team-${t.id}`} className="sr-only">Nombre de {label.toLowerCase()} {index + 1}</label>
                  <input
                    id={`team-${t.id}`}
                    type="text"
                    value={t.name}
                    maxLength={40}
                    onChange={(e) => handleRenameTeam(t.id, e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 min-w-0 bg-transparent font-semibold text-lg focus:outline-none px-1 py-1"
                  />
                  <button
                    onClick={() => handleRemoveTeam(t.id)}
                    disabled={teams.length <= 1}
                    aria-label={`Quitar ${t.name}`}
                    className="w-9 h-9 shrink-0 rounded-lg text-[#8a877f] hover:bg-[#fde8ee] hover:text-[#c8234f] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#8a877f] flex items-center justify-center transition-colors"
                  >
                    <X size={18} />
                  </button>
                </li>
              ))}
            </ul>
            {teams.length < 4 ? (
              <button
                onClick={handleAddTeam}
                className="self-start rounded-lg border border-dashed border-[#c9c6be] hover:border-black hover:bg-white px-4 py-2.5 text-sm font-semibold transition-colors flex items-center gap-1.5"
              >
                <Plus size={16} /> Agregar {label.toLowerCase()} (máx. 4)
              </button>
            ) : (
              <p className="text-sm text-[#8a877f]">Máximo 4. Con más, cada uno alcanza muy pocas preguntas.</p>
            )}
          </div>
          <aside className="w-full lg:w-[360px] shrink-0 flex flex-col gap-4">
            <div className="bg-white rounded-xl border border-[#e6e4df] p-5 flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8a877f]">Vas a jugar</span>
              <span className="text-xl font-bold leading-snug">{selectedBoardTitle}</span>
              <span className="text-sm text-[#5c5a54]">{boardQuestions} preguntas · {teams.length} {peopleWord} · 20 segundos por pregunta</span>
            </div>
            <button
              onClick={handleStartGame}
              disabled={teams.length === 0}
              className="bg-[#ffe600] text-black border border-black rounded-xl py-4 text-lg font-bold hover:bg-[#ffd900] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              Empezar partida <Play size={18} fill="currentColor" />
            </button>
            <p className="text-sm text-[#8a877f] leading-snug">Antes de la primera pregunta sale una pantalla corta con las reglas, para leerla con el grupo.</p>
          </aside>
        </main>
        <WorkFooter />
      </div>
    );
  }

  // --- VISTA: ABOUT / LEAD GEN ---
  if (gameState === 'about') {
    return (
      <div className="min-h-screen bg-[#ffe600] text-black font-sans selection:bg-black selection:text-white relative flex flex-col overflow-x-hidden">
        {renderToast()}
        <div className="absolute inset-0 z-0 pointer-events-none opacity-10" style={{
          backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}></div>
        <header className="relative z-10 border-b-4 border-black bg-white px-6 py-4 flex justify-between items-center sticky top-0 shadow-[0px_4px_0px_0px_rgba(0,0,0,1)] shrink-0">
          <button onClick={() => setGameState('landing')} className="flex items-center gap-2 font-bold uppercase hover:underline">
            <ArrowLeft size={20} /> Volver al inicio
          </button>
          <Logo className="text-xl" />
        </header>

        <main className="relative z-10 max-w-4xl mx-auto px-6 py-20 md:py-32 flex-1">
          <div className="bg-white border-4 border-black p-8 md:p-16 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-block bg-[#00d0ff] border-2 border-black px-4 py-2 font-bold text-xs uppercase tracking-widest mb-8 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              Desarrollo a la medida
            </div>

            <h1 className="text-4xl md:text-6xl font-black tracking-tighter leading-tight mb-8 uppercase">
              ¿Quieres desarrollar algo así para tu escuela o corporativo?
            </h1>

            <div className="text-lg md:text-xl font-medium text-gray-700 space-y-6 mb-12 leading-relaxed">
              <p>
                <strong>arquitrivia</strong> nació como una solución específica, pero el motor detrás de esto puede adaptarse a <strong>cualquier tema, universidad, o programa de capacitación corporativa.</strong>
              </p>
              <p>
                Si quieres una plataforma gamificada, rápida, sin burocracia, y con un diseño de clase mundial (nada de plantillas aburridas), estás en el lugar correcto. Let's talk.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <a
                href="mailto:hola@arquitrivia.com"
                className="bg-[#faf9f6] text-black hover:bg-[#00ff66] font-black text-xl px-10 py-5 border-4 border-black transition-all shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] flex items-center justify-center gap-3 uppercase tracking-wide"
              >
                <Mail size={24} strokeWidth={3} /> Escríbenos
              </a>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // --- VISTA: PRIVACIDAD ---
  if (gameState === 'privacy') {
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans relative flex flex-col">
        {renderToast()}
        <header className="relative z-50 border-b-4 border-black bg-white px-6 py-4 flex justify-between items-center sticky top-0 shrink-0">
          <button onClick={() => setGameState('landing')} className="flex items-center gap-2 font-bold uppercase hover:underline text-sm">
            <ArrowLeft size={18} /> Volver al inicio
          </button>
          <Logo className="text-base" />
        </header>

        <main className="relative z-10 max-w-2xl mx-auto px-6 py-10 md:py-16 flex-1">
          <div className="bg-white border-4 border-black p-6 md:p-10 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-block bg-[#00d0ff] border-4 border-black px-3 py-1.5 font-black text-[11px] uppercase tracking-widest mb-5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -rotate-2">
              Política de Privacidad
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tighter mb-2 uppercase">Cómo manejamos tus datos</h1>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-8">Última actualización: diciembre de 2026</p>

            <div className="space-y-6 text-gray-800 font-medium leading-relaxed text-sm md:text-base">
              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Resumen rápido</h2>
                <p>arquitrivia es una herramienta gratuita para jugar trivia en clase. Jugar y crear tableros no pide registro ni datos personales. Solo si tú quieres, puedes dejarnos tu nombre, correo y escuela para recibir avisos. No vendemos tus datos. Si quieres detalle, sigue leyendo.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Qué datos recolectamos</h2>
                <ul className="list-disc list-inside space-y-2">
                  <li><strong>Identificador anónimo de sesión.</strong> Cuando entras a arquitrivia, Firebase te asigna un ID anónimo aleatorio. No tiene tu nombre, tu correo ni nada identificable. Solo sirve para que puedas guardar tableros y postear comentarios.</li>
                  <li><strong>Tableros que creas.</strong> Si guardas un tablero en la nube, almacenamos su contenido (categorías, preguntas, respuestas) junto con el identificador de su link.</li>
                  <li><strong>Comentarios y testimonios.</strong> Si dejas un comentario, guardamos el nombre que escribes, tu rol, institución (si la diste), texto y la imagen opcional que subiste.</li>
                  <li><strong>Datos que tú decides dejar (opcional).</strong> Al guardar un tablero te ofrecemos recibir avisos. Si aceptas, guardamos tu nombre, correo y escuela, la fecha, desde qué pantalla los dejaste, si creaste un tablero y, si llegaste desde un anuncio o enlace de campaña, los datos de esa campaña (utm). Si no los dejas, todo funciona igual.</li>
                  <li><strong>Estadísticas anónimas de uso.</strong> Contamos cuántas partidas se han jugado y medimos de forma anónima cómo se usa el sitio (qué pantallas se visitan, qué botones se usan y grabaciones anónimas de la sesión, con lo que escribes oculto). Sirve solo para mejorar arquitrivia y no está ligado a tu nombre ni a tu correo.</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Qué NO recolectamos</h2>
                <ul className="list-disc list-inside space-y-2">
                  <li>Tu correo electrónico, salvo que tú decidas dejarlo para recibir avisos</li>
                  <li>Tu nombre real, salvo que lo escribas tú en un comentario o para recibir avisos</li>
                  <li>Tu ubicación precisa (solo un país o ciudad aproximados, para estadísticas)</li>
                  <li>Información de pago (no cobramos)</li>
                  <li>Tu actividad fuera de arquitrivia.com</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Para qué usamos tus datos de contacto</h2>
                <p>Solo para mandarte avisos de arquitrivia: tableros nuevos, la plantilla para armar los tuyos y novedades de la plataforma. No los vendemos, no los rentamos y no los compartimos con nadie. Cada aviso trae cómo dejar de recibirlos.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Servicios de terceros que usamos</h2>
                <p>arquitrivia corre sobre estas plataformas, que tienen sus propias políticas de privacidad:</p>
                <ul className="list-disc list-inside space-y-2 mt-3">
                  <li><strong>Firebase (Google):</strong> autenticación anónima y base de datos de tableros y comentarios.</li>
                  <li><strong>Netlify:</strong> hosting del sitio.</li>
                  <li><strong>PostHog:</strong> estadísticas anónimas de uso.</li>
                  <li><strong>Cloudinary:</strong> imágenes de los comentarios.</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Cookies</h2>
                <p>arquitrivia no usa cookies de marketing ni de publicidad. Usamos almacenamiento local del navegador (localStorage) para guardar tu partida actual y un identificador anónimo de estadísticas. No vendemos ni compartimos estos datos con anunciantes.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Tus derechos</h2>
                <p>Puedes pedir en cualquier momento acceder a tus datos, corregirlos, que los borremos o que dejemos de usarlos (derechos ARCO). También si quieres que borremos un comentario que dejaste o un tablero que creaste. Escríbenos a <a href="mailto:hola@arquitrivia.com" className="text-black underline hover:text-[#ff3366]">hola@arquitrivia.com</a> con suficiente detalle para identificarlo (nombre que usaste, fecha aproximada, código del tablero). Lo borramos sin pedir más explicaciones.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Contacto</h2>
                <p>El responsable de tus datos es <strong>Basicgram Creative Studio</strong>, que opera arquitrivia. Para cualquier duda sobre privacidad, escribe a <a href="mailto:hola@arquitrivia.com" className="text-black underline hover:text-[#ff3366]">hola@arquitrivia.com</a>.</p>
              </section>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // --- VISTA: TÉRMINOS ---
  if (gameState === 'terms') {
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans relative flex flex-col">
        {renderToast()}
        <header className="relative z-50 border-b-4 border-black bg-white px-6 py-4 flex justify-between items-center sticky top-0 shrink-0">
          <button onClick={() => setGameState('landing')} className="flex items-center gap-2 font-bold uppercase hover:underline text-sm">
            <ArrowLeft size={18} /> Volver al inicio
          </button>
          <Logo className="text-base" />
        </header>

        <main className="relative z-10 max-w-2xl mx-auto px-6 py-10 md:py-16 flex-1">
          <div className="bg-white border-4 border-black p-6 md:p-10 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-block bg-[#ffe600] border-4 border-black px-3 py-1.5 font-black text-[11px] uppercase tracking-widest mb-5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] -rotate-2">
              Términos de Uso
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tighter mb-2 uppercase">Las reglas de la casa</h1>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-8">Última actualización: mayo de 2026</p>

            <div className="space-y-6 text-gray-800 font-medium leading-relaxed text-sm md:text-base">
              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Qué es arquitrivia</h2>
                <p>arquitrivia.com es una plataforma web gratuita para que profesores y alumnos jueguen trivia en clase. No requiere registro ni pago. Al usarla, aceptas estos términos.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Uso aceptable</h2>
                <p>Puedes usar arquitrivia para fines educativos, profesionales o personales. Lo que <strong>no</strong> puedes hacer:</p>
                <ul className="list-disc list-inside space-y-2 mt-3">
                  <li>Subir contenido que viole derechos de terceros (texto copiado de libros sin autorización, imágenes con copyright, etc.).</li>
                  <li>Subir contenido ofensivo, ilegal, sexualmente explícito, violento o discriminatorio.</li>
                  <li>Usar la plataforma para spam, fraude, suplantación de identidad o actividades comerciales no autorizadas.</li>
                  <li>Intentar romper, hackear o sobrecargar el sistema.</li>
                  <li>Usar bots automatizados para crear tableros, comentarios o partidas masivamente.</li>
                </ul>
                <p className="mt-3">Nos reservamos el derecho de eliminar contenido o bloquear acceso a usuarios que violen estas reglas.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Tu contenido</h2>
                <p>Los tableros, preguntas y comentarios que creas son tuyos. Tú mantienes los derechos sobre ellos. Pero al subirlos a arquitrivia, nos das permiso de almacenarlos, mostrarlos y permitir que otros usuarios accedan a ellos (solo si los compartes públicamente o por código). No los vamos a vender ni a usar fuera de la plataforma.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Disponibilidad y errores</h2>
                <p>arquitrivia se ofrece "tal cual está". Hacemos nuestro mejor esfuerzo por mantenerla funcionando, pero no garantizamos disponibilidad 24/7 ni que esté libre de errores. Si pierdes un tablero por una falla técnica, lo lamentamos pero no nos hacemos responsables.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Marcas y propiedad intelectual</h2>
                <p>"arquitrivia" y el diseño visual de la plataforma son nuestros. No los uses para crear productos derivados sin permiso. El código fuente puede abrirse o mantenerse privado según decisión del equipo.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Cambios a estos términos</h2>
                <p>Podemos actualizar estos términos con el tiempo. Si lo hacemos, cambiamos la fecha al inicio del documento. Si sigues usando arquitrivia después del cambio, asumimos que aceptas la nueva versión.</p>
              </section>

              <section>
                <h2 className="text-lg md:text-xl font-black uppercase mb-2">Contacto</h2>
                <p>Para cualquier duda sobre estos términos, escribe a <a href="mailto:hola@arquitrivia.com" className="text-black underline hover:text-[#ff3366]">hola@arquitrivia.com</a>.</p>
              </section>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // --- VISTA: EDITOR DE TABLEROS (NUBE) ---
  if (gameState === 'editor') {
    // Modo trabajo: diseño sobrio para laptop/iPad. El brutalismo grande se queda en las pantallas de juego.
    const blank = isBlankBoard(editingCategories);
    const step = blank ? 1 : boardCode ? 3 : 2;
    const activeCat = editingCategories[activeEditCatIndex];
    const card = 'bg-white border border-[#e6e4df] rounded-xl p-5';
    const field = 'w-full bg-white border border-[#d9d6cf] rounded-lg px-3 py-2.5 text-base text-[#1a1a1a] placeholder:text-[#a8a59d] focus:outline-none focus:border-black focus:ring-2 focus:ring-[#ffe600]';
    const eyebrow = 'text-xs font-semibold tracking-wide text-[#8a877f] uppercase mb-1';
    const renderStep = (n, label) => {
      const state = step > n ? 'done' : step === n ? 'now' : 'next';
      return (
        <div className="flex items-center gap-2.5">
          <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
            state === 'done' ? 'bg-black text-[#ffe600]' : state === 'now' ? 'bg-[#ffe600] text-black border-2 border-black' : 'bg-white text-[#8a877f] border border-[#d9d6cf]'
          }`}>{state === 'done' ? <Check size={16} strokeWidth={3} /> : n}</span>
          <span className={`text-sm md:text-[15px] ${state === 'now' ? 'font-semibold text-black' : state === 'done' ? 'text-black' : 'text-[#8a877f]'}`}>{label}</span>
        </div>
      );
    };
    return (
      <div className="min-h-screen bg-[#f6f5f1] text-[#1a1a1a] flex flex-col font-sans">
        {renderToast()}
        <header className="sticky top-0 z-50 bg-white border-b border-[#e6e4df] px-4 md:px-8 h-16 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-4 md:gap-5 min-w-0">
            <button onClick={() => setGameState('setup')} className="flex items-center gap-1.5 text-sm text-[#5c5a54] hover:text-black shrink-0">
              <ArrowLeft size={16} /> Salir
            </button>
            <span className="font-black text-xl tracking-tight hidden sm:inline">arquitrivia</span>
            <span className="hidden md:inline w-px h-6 bg-[#e6e4df]" />
            <span className={`hidden md:inline text-sm ${boardCode ? 'text-[#1f8a4c]' : 'text-[#8a877f]'}`}>{boardCode ? 'Guardado en la nube' : 'Sin guardar'}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleStartFreshBoard}
              className="flex items-center gap-1.5 text-sm text-[#1a1a1a] px-3 py-2 rounded-lg border border-[#d9d6cf] bg-white hover:bg-[#f6f5f1]"
              title="Empezar un tablero nuevo desde cero"
            >
              <RotateCcw size={14} /> <span className="hidden md:inline">Empezar de cero</span><span className="md:hidden">Nuevo</span>
            </button>
            <button
              onClick={handleSaveEditor}
              disabled={isSaving}
              className="flex items-center gap-1.5 text-sm font-semibold bg-[#ffe600] text-black border border-black rounded-lg px-4 py-2 hover:bg-[#ffd900] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Cloud size={14} />}
              {isSaving ? 'Guardando…' : 'Guardar y compartir'}
            </button>
          </div>
        </header>

        <nav aria-label="Pasos" className="bg-white border-b border-[#e6e4df] px-4 py-3 md:py-4 flex items-center justify-center gap-3 md:gap-4 overflow-x-auto">
          {renderStep(1, "Sube tu cuestionario")}
          <span className="w-6 md:w-12 h-px bg-[#d9d6cf] shrink-0" />
          {renderStep(2, "Revisa y acomoda")}
          <span className="w-6 md:w-12 h-px bg-[#d9d6cf] shrink-0" />
          {renderStep(3, "Guarda y comparte")}
        </nav>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 pb-20 grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
          <aside className="space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pb-2">
            <section className={card}>
              <div className={eyebrow}>Paso 1{!blank && ' · Listo'}</div>
              <h2 className="text-lg font-semibold mb-1">Sube tu cuestionario</h2>
              {AI_URL ? (
                <>
                  <p className="text-sm text-[#5c5a54] mb-4">
                    {blank
                      ? 'En PDF o Word, y te lo convertimos en tablero. Para que salga bien, tiene que venir así:'
                      : '¿Quieres usar otro archivo? Al generar se reemplazan las preguntas que tienes ahora.'}
                  </p>
                  <details open={blank} className="group mb-4">
                    <summary className="text-sm font-medium cursor-pointer list-none flex items-center gap-1 mb-2 [&::-webkit-details-marker]:hidden">
                      <ChevronRight size={16} className="transition-transform group-open:rotate-90" /> Cómo debe venir tu cuestionario
                    </summary>
                    <ol className="space-y-1.5 text-sm list-decimal pl-5 text-[#3d3b36] mb-3">
                      <li><b className="font-semibold text-black">De 3 a 6 temas.</b> Cada tema es una columna del tablero.</li>
                      <li><b className="font-semibold text-black">5 preguntas por tema</b>, de la más fácil (100) a la más difícil (500). Con {aiCategories} temas son {aiCategories * 5} preguntas.</li>
                      <li><b className="font-semibold text-black">Cada pregunta con su respuesta</b>, corta: de 1 a 6 palabras.</li>
                      <li><b className="font-semibold text-black">Archivo de texto</b> en Word o PDF, de máximo 8 MB. Una foto o un escaneo no se puede leer.</li>
                    </ol>
                    <pre className="bg-[#f6f5f1] rounded-lg p-3 text-xs font-mono whitespace-pre-wrap leading-snug text-[#3d3b36] mb-3">{'Tema 1: Instalaciones hidráulicas\n1. Tanque que almacena agua en la azotea.\n   Respuesta: Tinaco\n2. Depósito subterráneo de agua.\n   Respuesta: Cisterna\n…'}</pre>
                    <a
                      href="/plantilla-cuestionario-arquitrivia.docx"
                      download
                      onClick={() => track('ai_template_download')}
                      className="inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-2 hover:text-[#5c5a54]"
                    >
                      <FileUp size={14} className="rotate-180" /> Descargar plantilla de Word
                    </a>
                  </details>
                  <div className="space-y-3">
                    <label className="relative flex items-center gap-2.5 border border-dashed border-[#a8a59d] rounded-lg p-3 cursor-pointer hover:bg-[#f6f5f1] min-w-0">
                      <FileUp size={18} className="shrink-0 text-[#5c5a54]" />
                      <span className="text-sm truncate">{aiFile ? aiFile.name : 'Elegir archivo PDF o Word'}</span>
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          if (f && f.size > 8 * 1024 * 1024) { setAiFile(null); setAiError('Tu archivo pesa más de 8 MB. Quítale imágenes o guárdalo como PDF de solo texto.'); return; }
                          setAiFile(f); setAiError('');
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </label>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <input type="text" value={aiSubject} onChange={(e) => setAiSubject(e.target.value.slice(0, 80))} placeholder="Materia (opcional)" className={field} />
                      <select value={aiCategories} onChange={(e) => setAiCategories(Number(e.target.value))} className={`${field} w-auto`} aria-label="Número de temas de tu cuestionario">
                        {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} temas</option>)}
                      </select>
                    </div>
                    <button
                      onClick={handleGenerateFromFile}
                      disabled={!aiFile || aiLoading}
                      className={`w-full rounded-lg px-4 py-3 text-base font-semibold flex items-center justify-center gap-2 disabled:cursor-not-allowed ${
                        blank ? 'bg-[#ffe600] border border-black text-black hover:bg-[#ffd900] disabled:opacity-50' : 'bg-black text-white hover:bg-[#333] disabled:opacity-40'
                      }`}
                    >
                      {aiLoading ? <><Loader2 size={18} className="animate-spin" /> Armando tu tablero…</> : 'Convertir en tablero'}
                    </button>
                  </div>
                  {aiLoading && <p className="mt-3 text-sm text-[#5c5a54]">Leyendo tu documento y acomodando las preguntas. Tarda entre 10 y 40 segundos.</p>}
                  {aiError && <p className="mt-3 text-sm text-[#c2264d] bg-[#fff6f8] border border-[#ffb3c4] rounded-lg px-3 py-2">{aiError}</p>}
                </>
              ) : (
                <p className="text-sm text-[#5c5a54]">Llena las preguntas a mano en el paso 2.</p>
              )}
            </section>

            <section className={card}>
              <div className={eyebrow}>Paso 3</div>
              <h2 className="text-lg font-semibold mb-1">Guarda y comparte</h2>
              {boardCode ? (
                <>
                  <p className="text-sm text-[#5c5a54] mb-2">Este es el link de tu tablero. Si cambias algo, vuelve a guardar.</p>
                  <p className="text-sm font-mono bg-[#f6f5f1] rounded-lg px-3 py-2 break-all">{`${window.location.origin}/b/${boardCode}`}</p>
                </>
              ) : (
                <p className="text-sm text-[#5c5a54]">Cuando termines, dale a <b className="font-semibold text-black">Guardar y compartir</b>. Te damos un link para abrirlo en cualquier computadora; mándatelo por WhatsApp o correo.</p>
              )}
            </section>

            <section className="rounded-xl p-5 text-sm text-[#5c5a54] leading-relaxed border border-[#e6e4df]">
              <h3 className="text-sm font-semibold text-black mb-1.5">Cómo funciona el tablero</h3>
              <ul className="space-y-1 list-disc pl-4">
                <li>Cada tema es una columna, de 1 a 6.</li>
                <li>100 es la pregunta más fácil y 500 la más difícil.</li>
                <li>Usa las flechas para cambiar el orden.</li>
              </ul>
            </section>
          </aside>

          <div className="min-w-0 space-y-4">
            <div>
              <div className={eyebrow}>Paso 2</div>
              <h1 className="text-2xl md:text-[28px] font-bold tracking-tight leading-tight">{blank ? 'Escribe tus preguntas' : 'Revisa y acomoda tus preguntas'}</h1>
              <p className="text-[15px] text-[#5c5a54] mt-1">
                {blank
                  ? 'Sube tu cuestionario en el paso 1 o llena los espacios aquí abajo, tema por tema.'
                  : 'Lee cada pregunta con su respuesta y corrige lo que haga falta antes de jugar.'}
              </p>
            </div>

            {aiReview && (
              <section role="status" className="bg-[#fffbe0] border border-[#f0dc5a] rounded-xl p-4 flex gap-3 items-start text-sm">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1 text-[#3d3b36]">
                  <p><b className="font-semibold text-black">Revisa antes de jugar.</b> Acomodamos las preguntas lo mejor que pudimos con tu documento, pero se pueden colar errores.</p>
                  {aiReview.missing > 0 && (
                    <p>{aiReview.missing === 1 ? 'Tu documento no alcanzó para 1 pregunta' : `Tu documento no alcanzó para ${aiReview.missing} preguntas`}: te dejamos esos espacios vacíos para que los llenes.</p>
                  )}
                  {aiReview.unchecked > 0 && (
                    <p className="text-[#c2264d]">{aiReview.unchecked === 1 ? 'Hay 1 pregunta marcada en rosa' : `Hay ${aiReview.unchecked} preguntas marcadas en rosa`}: no encontramos su respuesta en tu documento.</p>
                  )}
                </div>
                <button onClick={() => setAiReview(null)} aria-label="Cerrar aviso" className="shrink-0 p-1 rounded hover:bg-black/5"><X size={16} /></button>
              </section>
            )}

            {blank && (
              <div className="border border-dashed border-[#a8a59d] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                <p className="text-[#5c5a54]">¿No tienes tu cuestionario a la mano? Empieza con un tablero de ejemplo y cámbiale lo que quieras.</p>
                <button onClick={handleLoadSampleBoard} className="shrink-0 rounded-lg border border-[#d9d6cf] bg-white px-3 py-2 font-medium hover:bg-[#f6f5f1]">Usar tablero de ejemplo</button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 items-center">
              {editingCategories.map((cat, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveEditCatIndex(idx)}
                  className={`px-4 py-2 rounded-full text-[15px] border transition-colors ${
                    activeEditCatIndex === idx ? 'bg-black text-white border-black font-semibold' : 'bg-white text-[#1a1a1a] border-[#d9d6cf] hover:border-black'
                  }`}
                >
                  {cat.name || `Tema ${idx + 1}`}
                  {cat.questions.some((q) => q.check) && <span className="ml-1.5 inline-block w-2 h-2 rounded-full bg-[#ff3366] align-middle" />}
                </button>
              ))}
              {editingCategories.length < 6 && (
                <button onClick={handleAddCategory} className="px-4 py-2 rounded-full text-[15px] border border-dashed border-[#a8a59d] text-[#5c5a54] hover:border-black hover:text-black flex items-center gap-1" title="Añadir otro tema">
                  <Plus size={16} /> Agregar tema
                </button>
              )}
            </div>

            {activeCat && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <label className="flex-1 max-w-md">
                    <span className="sr-only">Nombre del tema</span>
                    <input
                      type="text"
                      value={activeCat.name}
                      onChange={(e) => handleUpdateCategoryName(e.target.value)}
                      placeholder="Nombre del tema, ej.: Estructuras metálicas"
                      className={`${field} text-xl font-semibold`}
                    />
                  </label>
                  {editingCategories.length > 1 && (
                    <button onClick={handleRemoveCategory} className="sm:ml-auto text-sm text-[#c2264d] hover:underline flex items-center gap-1 self-start sm:self-auto">
                      <Trash2 size={14} /> Eliminar tema
                    </button>
                  )}
                </div>

                {activeCat.questions.map((q, qIndex) => (
                  <div key={q.id} className={`rounded-xl border p-3 md:p-4 grid grid-cols-[56px_1fr_32px] md:grid-cols-[64px_minmax(0,1fr)_minmax(0,280px)_32px] gap-3 items-start ${q.check ? 'bg-[#fff6f8] border-[#ffb3c4]' : 'bg-white border-[#e6e4df]'}`}>
                    <span className="bg-black text-[#ffe600] font-bold text-[15px] rounded-md text-center py-2">{q.points}</span>
                    <label className="min-w-0">
                      <span className="sr-only">Pregunta de {q.points} puntos</span>
                      <textarea
                        value={q.q}
                        onChange={(e) => handleUpdateQuestion(qIndex, 'q', e.target.value)}
                        rows="2"
                        placeholder="Escribe la pregunta"
                        className={`${field} resize-none leading-snug`}
                      />
                    </label>
                    <div className="flex flex-col gap-1 row-span-2 md:row-span-1 md:order-last">
                      <button onClick={() => handleMoveQuestion(qIndex, -1)} disabled={qIndex === 0} aria-label="Subir pregunta (más fácil)" title="Subir (más fácil)" className="h-7 rounded-md border border-[#d9d6cf] bg-white flex items-center justify-center hover:border-black disabled:opacity-30 disabled:cursor-not-allowed"><ChevronUp size={16} /></button>
                      <button onClick={() => handleMoveQuestion(qIndex, 1)} disabled={qIndex === activeCat.questions.length - 1} aria-label="Bajar pregunta (más difícil)" title="Bajar (más difícil)" className="h-7 rounded-md border border-[#d9d6cf] bg-white flex items-center justify-center hover:border-black disabled:opacity-30 disabled:cursor-not-allowed"><ChevronDown size={16} /></button>
                    </div>
                    <label className="min-w-0 col-start-2 md:col-start-auto">
                      <span className="sr-only">Respuesta de {q.points} puntos</span>
                      <input
                        type="text"
                        value={q.a}
                        onChange={(e) => handleUpdateQuestion(qIndex, 'a', e.target.value)}
                        placeholder="Respuesta"
                        className={`${field} font-semibold`}
                      />
                    </label>
                    {q.check && (
                      <div className="col-start-2 col-span-2 md:col-span-2 flex flex-wrap items-center gap-2 text-sm text-[#c2264d]">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span className="flex-1 min-w-0">No encontramos esta respuesta en tu documento. Revísala.</span>
                        <button onClick={() => handleClearCheck(qIndex)} className="text-[#1a1a1a] underline underline-offset-2">Ya la revisé</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>

        {showFreshBoardConfirm && (
          <div className="fixed inset-0 bg-black/30 z-[100] flex items-center justify-center p-4">
            <div ref={freshBoardConfirmRef} role="dialog" aria-modal="true" aria-label="Confirmar empezar de cero" className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl">
              <h2 className="text-xl font-semibold mb-2">¿Empezar un tablero nuevo?</h2>
              <p className="text-[#5c5a54] mb-3 text-sm leading-relaxed">
                Se borra lo que tienes ahora en el editor y empiezas con 4 temas en blanco.
              </p>
              {boardCode && (
                <p className="text-[#3d3b36] mb-4 text-sm bg-[#f6f5f1] rounded-lg p-3">
                  No te preocupes: tu tablero anterior <span className="font-mono uppercase">{boardCode}</span> sigue guardado en la nube. Lo abres con el link que te mandaste.
                </p>
              )}
              <div className="flex gap-2 justify-end mt-4">
                <button onClick={() => setShowFreshBoardConfirm(false)} className="rounded-lg border border-[#d9d6cf] px-4 py-2 text-sm hover:bg-[#f6f5f1]">Cancelar</button>
                <button onClick={handleConfirmFreshBoard} className="rounded-lg bg-black text-white px-4 py-2 text-sm font-semibold hover:bg-[#c2264d]">Sí, empezar de cero</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- VISTA: POST-GUARDADO ---
  if (gameState === 'editorSaved') {
    const shareUrl = `${window.location.origin}/b/${boardCode}`;
    const editUrl = `${window.location.origin}/e/${boardCode}/${editKey}`;
    const softBtn = 'flex-1 rounded-lg border border-[#d9d6cf] bg-white hover:bg-[#f6f5f1] px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors';
    return (
      <div className="min-h-screen bg-[#f6f5f1] text-[#1a1a1a] flex flex-col font-sans">
        {renderToast()}
        <header className="sticky top-0 z-50 bg-white border-b border-[#e6e4df] px-4 md:px-8 h-16 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-4 md:gap-5 min-w-0">
            <button onClick={() => setGameState('editor')} className="flex items-center gap-1.5 text-sm text-[#5c5a54] hover:text-black shrink-0">
              <ArrowLeft size={16} /> Seguir editando
            </button>
            <span className="font-black text-xl tracking-tight hidden sm:inline">arquitrivia</span>
          </div>
          <span className="text-sm text-[#1f8a4c] flex items-center gap-1.5"><Check size={16} /> Guardado en la nube</span>
        </header>

        <main className="max-w-2xl mx-auto px-4 md:px-8 py-8 md:py-12 flex-1 w-full flex flex-col gap-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight mb-2">Listo, tu tablero está guardado</h1>
            <p className="text-base text-[#5c5a54] leading-relaxed">Abre este link en la compu del salón y tu tablero carga al instante. Mándatelo a tu WhatsApp para tenerlo a la mano.</p>
          </div>

          <section className="bg-white rounded-xl border border-[#e6e4df] p-5 md:p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8a877f] mb-2">1. Link para jugar</h2>
            <div className="bg-[#fffbd6] border border-[#ede3a1] rounded-lg px-4 py-3 font-mono text-sm md:text-base break-all mb-4">{shareUrl}</div>
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={whatsappUrl(`Mi tablero de arquitrivia para jugar en clase: ${shareUrl}`)}
                onClick={() => track('share', { channel: 'whatsapp', link: 'play' })}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 rounded-lg bg-[#25D366] hover:bg-[#1fbe5b] text-black border border-black px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle size={16} /> Mándatelo por WhatsApp
              </a>
              <button onClick={handleCopyBoardCode} aria-label="Copiar link al portapapeles" className={softBtn}>
                {codeJustCopied ? <><Check size={16} className="text-[#1f8a4c]" /> ¡Copiado!</> : <><Link size={16} /> Copiar link</>}
              </button>
            </div>
            <a
              onClick={() => track('share', { channel: 'email', link: 'play' })}
              href={mailtoUrl('Mi tablero de arquitrivia', `Este es el link de mi tablero para jugar en clase:\n${shareUrl}${editKey ? `\n\nLink PRIVADO para editarlo (no compartir):\n${editUrl}` : ''}`)}
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-[#5c5a54] underline hover:text-black"
            >
              <Mail size={14} /> O mándatelo a tu correo
            </a>
          </section>

          {editKey && (
            <section className="bg-white rounded-xl border border-[#e6e4df] p-5 md:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8a877f] mb-2">2. Tu link privado para editar</h2>
              <p className="text-sm text-[#5c5a54] mb-4">Con este link corriges tus preguntas desde cualquier compu o celular. No lo compartas: quien lo tenga puede cambiar tu tablero.</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href={whatsappUrl(`Link PRIVADO para editar mi tablero de arquitrivia (no compartir): ${editUrl}`)}
                  onClick={() => track('share', { channel: 'whatsapp', link: 'edit' })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={softBtn}
                >
                  <MessageCircle size={16} /> Guardarlo en mi WhatsApp
                </a>
                <button onClick={handleCopyEditLink} className={softBtn}>
                  {editLinkJustCopied ? <><Check size={16} className="text-[#1f8a4c]" /> ¡Copiado!</> : <><Link size={16} /> Copiar link de edición</>}
                </button>
              </div>
            </section>
          )}

          {leadState !== 'dismissed' && (
            <section className="bg-[#fffbe0] rounded-xl border border-[#f0dc5a] p-5 md:p-6" aria-label="Avisos de arquitrivia (opcional)">
              {leadState === 'done' ? (
                <p className="text-sm text-[#3d3b36] flex items-center gap-2"><Check size={16} className="text-[#1f8a4c]" /> Listo, te avisamos cuando haya novedades. Gracias.</p>
              ) : (
                <form onSubmit={handleSubmitLead} className="flex flex-col gap-3">
                  <div>
                    <h2 className="text-base font-bold">¿Te avisamos cuando haya tableros nuevos?</h2>
                    <p className="text-sm text-[#5c5a54] mt-1">Te mandamos novedades y la plantilla de Word para armar tus tableros. Es opcional: jugar nunca pide registro.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[['name', 'Nombre', 'text', 'name'], ['email', 'Correo', 'email', 'email'], ['school', 'Escuela', 'text', 'organization']].map(([key, label, type, ac]) => (
                      <label key={key} className="flex flex-col gap-1 text-xs font-semibold text-[#5c5a54]">
                        {label}
                        <input
                          type={type}
                          autoComplete={ac}
                          value={leadForm[key]}
                          maxLength={key === 'email' ? 200 : 150}
                          onChange={(e) => setLeadForm({ ...leadForm, [key]: e.target.value })}
                          className="rounded-lg border border-[#d9d6cf] bg-white px-3 py-2 text-sm font-normal text-[#1a1a1a] focus:outline-none focus:border-black"
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-[#8a877f]">Solo los usamos para avisos de arquitrivia. No los vendemos ni los compartimos, y puedes pedir que los borremos cuando quieras. <a href="/privacy" onClick={(e) => { e.preventDefault(); setGameState('privacy'); }} className="underline hover:text-black">Aviso de privacidad</a>.</p>
                  {leadError && <p className="text-sm text-[#c8234f]">{leadError}</p>}
                  <div className="flex flex-wrap gap-3">
                    <button type="submit" disabled={leadSending} className="rounded-lg bg-black text-white px-4 py-2.5 text-sm font-semibold hover:bg-[#333] disabled:opacity-60 flex items-center gap-2">
                      {leadSending && <Loader2 size={14} className="animate-spin" />} Avísenme
                    </button>
                    <button type="button" onClick={() => { rememberLead('dismissed'); track('datos_omitidos', { origin: 'saved' }); }} className="rounded-lg border border-[#d9d6cf] bg-white px-4 py-2.5 text-sm font-semibold hover:bg-[#f6f5f1]">
                      Ahora no
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          <section className="bg-white rounded-xl border border-[#e6e4df] p-5 md:p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8a877f] mb-3">{editKey ? '3.' : '2.'} ¿Y ahora?</h2>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handlePlaySavedBoard}
                disabled={teams.length === 0}
                className="flex-1 rounded-lg bg-[#ffe600] text-black border border-black px-4 py-3 font-bold hover:bg-[#ffd900] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Play size={16} fill="currentColor" /> Jugar este tablero ahora
              </button>
              <button onClick={() => setGameState('editor')} className={softBtn}>
                Seguir editando
              </button>
            </div>
            {teams.length === 0 && (
              <p className="text-sm text-[#c8234f] mt-3">Necesitas al menos un equipo para jugar. Agrégalo en la pantalla de equipos.</p>
            )}
          </section>
        </main>
        <WorkFooter />
      </div>
    );
  }

  // --- VISTA: POST-PARTIDA (LEAD GEN / FEEDBACK) ---
  if (gameState === 'postgame') {
    const ranked = teams
      .map((t, i) => ({ ...t, color: TEAM_COLORS[i % TEAM_COLORS.length] }))
      .sort((a, b) => b.score - a.score);
    const topScore = ranked.length ? ranked[0].score : 0;
    const leaders = ranked.filter(t => t.score === topScore);
    const isTie = ranked.length > 1 && leaders.length > 1;
    const winner = leaders[0];
    const actionBtn = 'border-4 border-black px-6 py-5 font-black uppercase tracking-wide text-xl md:text-2xl flex items-center justify-center gap-3 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px] transition-all';
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans selection:bg-black selection:text-white relative flex flex-col overflow-x-hidden">
        {renderToast()}
        <div className="absolute inset-0 z-0 pointer-events-none opacity-15" style={{
          backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          maskImage: 'linear-gradient(to bottom, white, transparent 70%)',
          WebkitMaskImage: 'linear-gradient(to bottom, white, transparent 70%)'
        }}></div>
        <header className="relative z-10 border-b-4 border-black bg-white px-6 py-4 flex justify-between items-center sticky top-0 shrink-0">
          <button onClick={handleFinalizeCleanupToHome} className="flex items-center gap-2 font-bold uppercase hover:underline">
            <ArrowLeft size={20} /> Salir al inicio
          </button>
          <Logo className="text-xl" />
        </header>
        <main className="relative z-10 max-w-6xl mx-auto px-6 py-10 md:py-14 flex-1 w-full flex flex-col gap-10">
          {ranked.length > 0 && (
            <section aria-label="Resultados">
              <div className="inline-block bg-black text-[#ffe600] border-4 border-black px-4 py-2 font-black text-sm md:text-base uppercase tracking-widest mb-6 -rotate-1">
                {endReason === 'completo' ? 'Se acabaron las casillas' : 'Partida terminada'}
              </div>
              <h1 className="font-black uppercase tracking-tighter leading-[0.9] text-6xl md:text-8xl lg:text-9xl break-words">
                {isTie ? '¡Empate!' : `¡Gana ${winner.name}!`}
              </h1>
              <p className="mt-4 font-black uppercase tracking-tight text-2xl md:text-4xl">
                {isTie ? `${leaders.map(t => t.name).join(' y ')} con ${topScore} puntos` : `${topScore} puntos`}
              </p>

              <ol className="mt-10 flex flex-col gap-4">
                {ranked.map((t) => {
                  const pos = ranked.findIndex(r => r.score === t.score) + 1;
                  const lead = t.score === topScore;
                  return (
                    <li key={t.id} className={`flex items-center gap-4 md:gap-6 border-4 border-black px-4 md:px-6 py-3 md:py-4 ${lead ? 'bg-[#ffe600] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]' : 'bg-white'}`}>
                      <span className="font-black text-3xl md:text-5xl w-12 md:w-16 tabular-nums">{pos}°</span>
                      <span className="w-8 h-8 md:w-10 md:h-10 shrink-0 border-4 border-black" style={{ backgroundColor: t.color }}></span>
                      <span className="flex-1 min-w-0 font-black uppercase tracking-tight text-2xl md:text-4xl truncate">{t.name}</span>
                      <span className={`font-black tabular-nums tracking-tighter text-4xl md:text-6xl ${t.score < 0 ? 'text-[#ff3366]' : ''}`}>{t.score}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <section aria-label="¿Qué sigue?" className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ranked.length > 0 && (
              <button onClick={() => handlePostgameAction('jugar_de_nuevo')} className={`${actionBtn} bg-[#ffe600] text-black`}>
                <RotateCcw size={26} strokeWidth={3} /> Jugar de nuevo
              </button>
            )}
            <button onClick={() => handlePostgameAction('otro_tablero')} className={`${actionBtn} bg-white text-black`}>
              <Play size={24} strokeWidth={3} fill="currentColor" /> Otro tablero
            </button>
            <button onClick={() => handlePostgameAction('crear_tablero')} className={`${actionBtn} bg-[#00d0ff] text-black`}>
              <Settings size={24} strokeWidth={3} /> Crea tu tablero
            </button>
          </section>

          <div className="bg-white border-4 border-black p-8 md:p-12 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] relative overflow-hidden">
            {reviewSent ? (
              <div className="text-center py-6">
                <MessageSquareHeart size={56} className="mx-auto mb-4" />
                <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tighter">¡Gracias por tu opinión!</h2>
                <p className="mt-3 text-lg font-bold text-gray-700">La revisamos y en breve aparece en la página.</p>
              </div>
            ) : (
            <>
            <h2 className="text-3xl md:text-4xl font-black tracking-tighter leading-tight mb-3 uppercase relative z-10">¿Cómo te fue hoy?</h2>
            <p className="text-lg font-bold text-gray-700 mb-8 relative z-10">
              arquitrivia es 100% gratis. Una reseña corta nos ayuda a que más maestros lo conozcan. Es opcional.
            </p>
            <form onSubmit={handleSubmitComment} className="bg-[#faf9f6] border-4 border-black p-6 md:p-8 relative z-10 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
              <h3 className="font-black uppercase tracking-widest mb-6 border-b-4 border-black pb-4">Evalúa tu experiencia:</h3>

              <div className="space-y-6">
                <div>
                  <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Tu Nombre o Apodo</label>
                  <input
                    type="text"
                    value={newCommentName}
                    onChange={(e) => setNewCommentName(e.target.value.slice(0, 100))}
                    maxLength={100}
                    placeholder="Ej: Profe Roberto, Ana, Los Constructores..."
                    required
                    className="w-full bg-white border-4 border-black px-4 py-3 font-bold focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Tu Rol</label>
                    <div className="relative">
                      <select
                        value={newCommentRole}
                        onChange={(e) => setNewCommentRole(e.target.value)}
                        className="w-full bg-white border-4 border-black px-4 py-3 font-bold focus:outline-none focus:ring-4 focus:ring-[#ffe600] appearance-none transition-colors shadow-inner uppercase text-sm cursor-pointer"
                      >
                        <option value="Profesor">Profesor / Docente</option>
                        <option value="Estudiante">Estudiante / Alumno</option>
                        <option value="Arquitecto">Arquitecto Profesional</option>
                        <option value="Otro">Otro</option>
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                        <ChevronRight size={20} className="rotate-90" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Universidad / Institución (Opcional)</label>
                    <input
                      type="text"
                      value={newCommentSchool}
                      onChange={(e) => setNewCommentSchool(e.target.value)}
                      placeholder="Ej: UNAM, Tec de Monterrey, UANL..."
                      className="w-full bg-white border-4 border-black px-4 py-3 font-bold focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Calificación</label>
                  <div className="flex gap-2 bg-white border-4 border-black p-3 w-fit shadow-inner">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setNewCommentRating(star)}
                        className="hover:scale-110 transition-transform"
                      >
                        <Star size={32} fill={newCommentRating >= star ? "#000" : "transparent"} className="text-black" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Comentarios sobre la plataforma</label>
                  <textarea
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value.slice(0, 1000))}
                    maxLength={1000}
                    rows="3"
                    required
                    placeholder="Cuéntanos cómo fue la dinámica con tu grupo..."
                    className="w-full bg-white border-4 border-black px-4 py-3 font-medium focus:outline-none focus:bg-[#ffe600]/20 transition-colors shadow-inner resize-none"
                  />
                  <div className={`text-xs font-bold uppercase tracking-widest text-right mt-1 ${newCommentText.length > 900 ? 'text-[#ff3366]' : 'text-gray-400'}`}>{newCommentText.length}/1000</div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-xs text-gray-500 mb-2">Evidencia de clase (Opcional 📸)</label>
                  <div className="relative overflow-hidden bg-white border-4 border-black border-dashed p-6 text-center hover:bg-[#ffe600]/20 transition-colors cursor-pointer group">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <div className="flex flex-col items-center gap-2 pointer-events-none">
                      <Camera size={32} className="text-gray-400 group-hover:text-black transition-colors" />
                      <span className="font-bold uppercase text-sm text-gray-500 group-hover:text-black transition-colors">
                        {newCommentImage ? "¡Foto cargada! Haz clic para cambiarla" : "Haz clic aquí para subir una foto increíble de tu grupo (Max 2MB)"}
                      </span>
                    </div>
                  </div>
                  {newCommentImage && (
                    <div className="mt-4 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] w-32 h-32 relative transform -rotate-2 bg-white p-2">
                      <img src={newCommentImage} alt="Preview" className="w-full h-full object-cover border-2 border-black" />
                      <button
                        type="button"
                        onClick={() => setNewCommentImage(null)}
                        aria-label="Eliminar foto cargada"
                        className="absolute -top-3 -right-3 bg-[#ff3366] text-white border-2 border-black p-1 hover:scale-110 transition-transform z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-black"
                        title="Eliminar foto"
                      >
                        <X size={16} strokeWidth={4} />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingComment}
                  className="w-full bg-black text-white hover:bg-[#ffe600] hover:text-black font-black text-xl py-5 border-4 border-black transition-all flex justify-center items-center gap-3 uppercase tracking-wide shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] mt-4 disabled:bg-gray-400"
                >
                  {isSubmittingComment ? <Loader2 className="animate-spin" /> : <MessageSquareHeart size={24} />}
                  {isSubmittingComment ? "Publicando..." : "Publicar reseña"}
                </button>
              </div>
            </form>
            </>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // --- VISTA: CÓMO SE JUEGA (pantalla de arranque) ---
  if (gameState === 'howToPlay') {
    return (
      <div className="min-h-screen bg-[#faf9f6] text-black font-sans relative flex flex-col">
        {renderToast()}
        <div className="absolute inset-0 z-0 pointer-events-none opacity-20" style={{
          backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}></div>

        <header className="relative z-50 border-b-4 border-black bg-white px-6 py-4 flex justify-between items-center sticky top-0 shrink-0">
          <button onClick={() => setGameState('landing')} className="flex items-center gap-2 font-bold uppercase hover:underline text-sm">
            <ArrowLeft size={18} /> Salir al inicio
          </button>
          <Logo className="text-base" />
        </header>

        <main className="relative z-10 max-w-3xl mx-auto px-6 py-10 md:py-14 flex-1 w-full">
          <div className="bg-white border-4 border-black p-6 md:p-10 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-block bg-[#ffe600] border-4 border-black px-4 py-2 font-black text-xs uppercase tracking-widest mb-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -rotate-2">
              Antes de empezar
            </div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tighter mb-6 uppercase">Cómo se juega</h1>

            <div className="bg-[#faf9f6] border-4 border-black p-5 md:p-6 mb-8 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
              <p className="font-bold text-base md:text-lg leading-relaxed">
                Vas a ver un tablero con casillas. <strong>Cada casilla es una pregunta.</strong> El número que ves son los <strong>puntos que vale</strong> — entre más alto el número, más difícil la pregunta. Los equipos eligen qué casilla abrir.
              </p>
            </div>

            <h2 className="font-black uppercase tracking-widest text-sm text-gray-500 mb-4">Las 3 reglas de oro</h2>
            <div className="space-y-4 mb-10">
              <div className="flex gap-4 items-start">
                <div className="bg-[#00ff66] border-4 border-black w-10 h-10 shrink-0 flex items-center justify-center font-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">1</div>
                <p className="font-medium text-gray-700 leading-relaxed pt-1">
                  <strong>Acierta o castiga.</strong> Por turnos: el equipo en turno elige y tiene que contestar. Acierta, suma. Falla o se queda callado, resta.
                </p>
              </div>
              <div className="flex gap-4 items-start">
                <div className="bg-[#00d0ff] border-4 border-black w-10 h-10 shrink-0 flex items-center justify-center font-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">2</div>
                <p className="font-medium text-gray-700 leading-relaxed pt-1">
                  <strong>El reloj no perdona.</strong> 20 segundos por pregunta. Si llega a cero sin respuesta, cuenta como error: resta y pasa el turno.
                </p>
              </div>
              <div className="flex gap-4 items-start">
                <div className="bg-[#ffe600] border-4 border-black w-10 h-10 shrink-0 flex items-center justify-center font-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">3</div>
                <p className="font-medium text-gray-700 leading-relaxed pt-1">
                  <strong>Pregunta quemada.</strong> Casilla abierta es casilla jugada. Una vez revelada la respuesta, queda sellada por el resto de la partida.
                </p>
              </div>
            </div>

            <button
              onClick={() => setGameState('playing')}
              className="w-full bg-[#00ff66] hover:bg-black text-black hover:text-white font-black text-xl md:text-2xl py-5 md:py-6 border-4 border-black transition-all flex justify-center items-center gap-3 uppercase tracking-wide shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px]"
            >
              <Play size={28} fill="currentColor" /> ¡Empezar!
            </button>
          </div>
        </main>
      </div>
    );
  }

  // --- VISTA: TABLERO DE JUEGO EN VIVO ---
  return (
    <div className="h-screen bg-[#faf9f6] text-black flex flex-col font-sans select-none relative overflow-hidden">
      {renderToast()}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-20 fixed" style={{
        backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
        backgroundSize: '40px 40px'
      }}></div>

      <header className="relative z-10 border-b-4 border-black bg-white px-4 md:px-6 py-3 flex justify-between items-center shadow-[0px_4px_0px_0px_rgba(0,0,0,1)] shrink-0">
        <div className="flex gap-4 overflow-x-auto hide-scrollbar flex-1 items-center justify-start md:justify-center pr-4">
          {teams.map(t => (
            <div key={t.id} aria-current={currentTeam?.id === t.id ? 'true' : undefined} className={`flex flex-col items-center px-4 md:px-6 py-2 border-4 border-black min-w-[120px] md:min-w-[140px] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] shrink-0 ${currentTeam?.id === t.id ? 'bg-[#ffe600] -translate-y-1' : 'bg-white'}`}>
              <span className="text-[10px] font-black uppercase tracking-widest truncate w-full text-center mb-1">{currentTeam?.id === t.id ? `▶ Turno · ${t.name}` : t.name}</span>
              <span className="text-2xl md:text-3xl font-black">{t.score}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 md:gap-4 ml-4 md:ml-8 shrink-0">
          <button
            onClick={() => setShowRulesModal(true)}
            className="px-4 py-2 md:px-5 md:py-3 border-4 border-black hover:bg-[#00d0ff] hover:text-black transition-all group shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] bg-white flex items-center gap-2 font-black uppercase tracking-widest text-xs md:text-sm"
            title="Ver Reglas"
          >
            <Info size={18} className="group-hover:scale-110 transition-transform" />
            <span className="hidden sm:inline">Reglas</span>
          </button>
          <button
            onClick={() => setShowResetConfirm(true)}
            aria-label="Terminar partida"
            className="px-4 py-2 md:px-5 md:py-3 border-4 border-black hover:bg-[#ff3366] hover:text-white transition-all group shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] bg-white flex items-center gap-2 font-black uppercase tracking-widest text-xs md:text-sm focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#ff3366]"
            title="Terminar Partida"
          >
            <RotateCcw size={18} className="group-hover:-rotate-180 transition-transform duration-500" />
            <span className="hidden sm:inline">Terminar</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 min-h-0 p-3 md:p-6 max-w-[1600px] w-full mx-auto overflow-hidden">
        <div
          className="grid gap-2 md:gap-3 h-full w-full"
          style={{
            gridTemplateColumns: `repeat(${categories.length}, minmax(0, 1fr))`,
            gridTemplateRows: 'auto repeat(5, minmax(0, 1fr))'
          }}
        >
          {categories.map((cat, i) => (
            <div key={`header-${i}`} className="flex items-center justify-center text-center p-2 bg-black text-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
              <h3 className="font-black text-xs md:text-sm lg:text-base uppercase tracking-widest leading-tight">
                {cat.name || `Cat ${i + 1}`}
              </h3>
            </div>
          ))}

          {[0, 1, 2, 3, 4].map(rowIndex => (
            <React.Fragment key={`row-${rowIndex}`}>
              {categories.map((cat, colIndex) => {
                const q = cat.questions[rowIndex];
                return (
                  <div
                    key={q.id}
                    onClick={() => handleOpenQuestion(colIndex, rowIndex)}
                    className={`
                      relative flex items-center justify-center p-2 transition-all duration-200 border-4 border-black min-h-0
                      ${q.answered
                        ? 'bg-[#faf9f6] text-gray-300 cursor-default shadow-inner'
                        : 'bg-white cursor-pointer hover:bg-[#ffe600] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[4px] hover:translate-y-[4px] active:shadow-none active:translate-x-[6px] active:translate-y-[6px]'}
                    `}
                  >
                    {!q.answered ? (
                      <span className="text-2xl md:text-4xl lg:text-5xl xl:text-6xl font-black tracking-tighter">
                        {q.points}
                      </span>
                    ) : (
                      <div className="w-10 h-2 bg-gray-300"></div>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </main>

      {activeQuestion && (
        <div className="fixed inset-0 bg-[#faf9f6]/95 backdrop-blur-md z-50 flex flex-col overflow-y-auto">
          <div className="fixed inset-0 z-0 pointer-events-none opacity-20" style={{
            backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
            backgroundSize: '40px 40px'
          }}></div>
          <div className="min-h-full flex items-start justify-center p-4 pt-12 md:p-12 md:pt-20 text-center relative z-10 pb-24">
            <div ref={activeQuestionRef} role="dialog" aria-modal="true" aria-label="Pregunta del tablero" className="animate-in fade-in zoom-in-95 duration-200 max-w-5xl w-full py-12 bg-white border-4 border-black p-6 md:p-8 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] shrink-0">

              <div className="inline-flex items-center gap-3 px-6 py-2 border-4 border-black bg-[#ffe600] mb-10 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                <h2 className="text-black font-black text-sm uppercase tracking-widest">
                  {categories[activeQuestion.catIndex].name || "Categoría"} — {activeQuestion.points} PTS
                </h2>
              </div>

              {!showAnswer && (
                <div className="absolute top-6 right-6 md:top-12 md:right-12 z-20">
                  <div className={`border-4 border-black p-3 md:p-4 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] flex flex-col items-center justify-center min-w-[100px] md:min-w-[120px] transition-colors duration-300 ${timeLeft <= 5 ? 'bg-[#ff3366] text-white animate-pulse' : 'bg-white text-black'}`}>
                    <span className="text-[10px] md:text-xs font-black uppercase tracking-widest mb-1">Tiempo</span>
                    <span className="text-4xl md:text-6xl font-black tabular-nums leading-none tracking-tighter">{timeLeft}</span>
                  </div>
                </div>
              )}

              <h1 className="text-black font-black text-4xl md:text-6xl lg:text-7xl leading-tight mb-16 tracking-tighter uppercase break-words">
                {activeQuestion.q}
              </h1>

              {!showAnswer ? (
                <>
                  {currentTeam && (
                    <div className="inline-block bg-[#ffe600] border-4 border-black px-5 py-2 font-black text-xl md:text-2xl uppercase tracking-wide mb-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                      Contesta: {currentTeam.name}
                    </div>
                  )}
                  {timeLeft === 0 && (
                    <div className="text-[#ff3366] font-black text-3xl uppercase tracking-widest mb-8 animate-bounce">
                      ¡TIEMPO AGOTADO!
                    </div>
                  )}
                  <button
                    onClick={handleShowAnswer}
                    className="bg-black hover:bg-[#ffe600] hover:text-black text-white border-4 border-black font-black text-xl px-12 py-6 transition-all duration-200 uppercase tracking-widest shadow-[8px_8px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px]"
                  >
                    Revelar Respuesta
                  </button>
                </>
              ) : (
                <div className="animate-in fade-in slide-in-from-bottom-8 duration-300">
                  {timeoutInfo && (
                    <div className="text-[#ff3366] font-black text-4xl md:text-6xl uppercase tracking-tighter mb-6">
                      ¡Tiempo agotado!
                    </div>
                  )}
                  <div className="mb-16 border-t-4 border-black pt-10">
                    <span className="block text-gray-500 font-bold text-sm uppercase tracking-widest mb-4">Respuesta Oficial</span>
                    <span className="text-black font-black text-5xl md:text-7xl tracking-tighter leading-none uppercase bg-[#ffe600] px-4 py-2 inline-block border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] break-words max-w-full">{activeQuestion.a}</span>
                  </div>

                  {timeoutInfo ? (
                  <div className="bg-[#faf9f6] border-4 border-black p-8 max-w-3xl mx-auto shadow-inner">
                    <p className="text-black font-black uppercase tracking-tight text-2xl md:text-4xl mb-8">
                      {timeoutInfo.name} <span className="text-[#ff3366]">−{timeoutInfo.points}</span>
                    </p>
                    <button
                      onClick={markQuestionAnswered}
                      autoFocus
                      className="bg-black text-white hover:bg-[#ffe600] hover:text-black border-4 border-black font-black text-2xl px-12 py-6 uppercase tracking-widest shadow-[8px_8px_0px_0px_rgba(255,230,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px] transition-all"
                    >
                      Continuar
                    </button>
                  </div>
                  ) : (
                  <div className="bg-[#faf9f6] border-4 border-black p-8 max-w-5xl mx-auto shadow-inner">
                    <h3 className="text-black font-black mb-6 uppercase tracking-widest text-lg">Contestó: {currentTeam?.name}</h3>
                    {currentTeam && (
                      <div className="flex flex-col sm:flex-row justify-center gap-6">
                        <button
                          onClick={() => handleAwardPoints(currentTeam.id, activeQuestion.points)}
                          className="flex-1 max-w-sm bg-white hover:bg-[#00ff66] text-black border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] px-6 py-6 flex flex-col items-center justify-center gap-2 transition-all"
                        >
                          <Check size={40} strokeWidth={4} />
                          <span className="font-black text-xl uppercase tracking-wide">Correcta</span>
                          <span className="font-black text-3xl">+{activeQuestion.points}</span>
                        </button>
                        <button
                          onClick={() => handleAwardPoints(currentTeam.id, -activeQuestion.points)}
                          className="flex-1 max-w-sm bg-white hover:bg-[#ff3366] hover:text-white text-black border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] px-6 py-6 flex flex-col items-center justify-center gap-2 transition-all"
                        >
                          <X size={40} strokeWidth={4} />
                          <span className="font-black text-xl uppercase tracking-wide">Falló o no contestó</span>
                          <span className="font-black text-3xl">-{activeQuestion.points}</span>
                        </button>
                      </div>
                    )}

                    <button
                      onClick={markQuestionAnswered}
                      className="mt-10 px-8 py-4 font-bold uppercase tracking-widest hover:bg-gray-200 border-4 border-transparent hover:border-black transition-all"
                    >
                      Anular pregunta (sin puntos, mismo turno)
                    </button>
                  </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showRulesModal && (
        <div className="fixed inset-0 bg-[#faf9f6]/95 z-[100] flex items-start justify-center p-4 pt-12 md:pt-20 backdrop-blur-md overflow-y-auto">
          <div ref={rulesModalRef} role="dialog" aria-modal="true" aria-label="Reglas del juego" className="relative z-10 w-full max-w-4xl bg-white border-4 border-black p-8 md:p-12 shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] mb-24 shrink-0">
            <button
              onClick={() => setShowRulesModal(false)}
              aria-label="Cerrar modal de reglas"
              className="absolute top-4 right-4 bg-white border-4 border-black p-2 hover:bg-[#ffe600] transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#00d0ff]"
            >
              <X size={24} strokeWidth={4} />
            </button>

            <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-10 uppercase flex items-center gap-4">
              <Info size={40} className="text-[#00d0ff]" /> Reglas del Juego
            </h2>

            <div className="space-y-8">
              <div className="flex gap-6 items-start">
                <div className="bg-[#00ff66] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">1</div>
                <div>
                  <h3 className="text-xl md:text-2xl font-black uppercase mb-2">Acierta o Castiga</h3>
                  <p className="font-bold text-gray-700 leading-relaxed text-sm md:text-lg">
                    Se juega por turnos. El equipo en turno elige y tiene que contestar: acertar suma los puntos; fallar o quedarse callado <strong className="text-[#ff3366]">resta los puntos</strong> de su marcador.
                  </p>
                </div>
              </div>
              <div className="flex gap-6 items-start">
                <div className="bg-[#00d0ff] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">2</div>
                <div>
                  <h3 className="text-xl md:text-2xl font-black uppercase mb-2">El Reloj Implacable</h3>
                  <p className="font-bold text-gray-700 leading-relaxed text-sm md:text-lg">
                    Tienen <strong>20 segundos</strong> para dar su respuesta definitiva. Si el reloj llega a cero sin respuesta, cuenta como error: se restan los puntos y pasa el turno.
                  </p>
                </div>
              </div>
              <div className="flex gap-6 items-start">
                <div className="bg-[#ffe600] border-4 border-black w-12 h-12 shrink-0 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">3</div>
                <div>
                  <h3 className="text-xl md:text-2xl font-black uppercase mb-2">Pregunta Quemada</h3>
                  <p className="font-bold text-gray-700 leading-relaxed text-sm md:text-lg">
                    Una vez que el maestro revela la respuesta oficial, la casilla queda <strong>deshabilitada</strong> por el resto de la partida para todos.
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowRulesModal(false)}
              className="mt-12 w-full bg-black text-white hover:bg-[#00d0ff] hover:text-black font-black text-xl py-5 border-4 border-black transition-all uppercase tracking-wide shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px]"
            >
              ¡Entendido, a jugar!
            </button>
          </div>
        </div>
      )}

      {showResetConfirm && (
        <div className="fixed inset-0 bg-[#faf9f6]/90 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div ref={resetConfirmRef} role="dialog" aria-modal="true" aria-label="Confirmar terminar partida" className="bg-white border-4 border-black p-10 max-w-md w-full text-center shadow-[16px_16px_0px_0px_rgba(0,0,0,1)]">
            <div className="mb-6 inline-block bg-[#ff3366] text-white border-4 border-black p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <AlertTriangle size={48} strokeWidth={2} />
            </div>
            <h2 className="text-3xl font-black uppercase tracking-tighter mb-4">¿Terminar la Partida?</h2>
            <p className="text-gray-600 font-bold mb-10">
              Cerraremos el tablero y declararemos a los ganadores definitivos.
            </p>
            <div className="flex gap-4">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 bg-[#faf9f6] border-4 border-black hover:bg-white font-black py-4 uppercase tracking-wider transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-y-[4px] hover:translate-x-[4px]"
              >
                Cancelar
              </button>
              <button
                onClick={() => handleFinishGameInitiate('manual')}
                className="flex-1 bg-black text-white border-4 border-black hover:bg-[#ff3366] hover:text-white font-black py-4 uppercase tracking-wider transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-y-[4px] hover:translate-x-[4px]"
              >
                Sí, Terminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
