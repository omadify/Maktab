// Global 3-Script Uzbek Alphabet Engine (Yangi Lotin 2026 OʻRQ–1184, Eski Lotin 1995, Kirill)
const STORAGE_KEY = 'norin_script';
const DEFAULT_SCRIPT = 'uz_new';

export const SCRIPTS = {
  uz_new: {
    id: 'uz_new',
    label: 'Yangi',
    fullLabel: 'Yangi lotin (2026: Ö, Ğ, Ş, Ç)',
    lang: 'uz-Latn-2026'
  },
  uz_old: {
    id: 'uz_old',
    label: 'Eski',
    fullLabel: 'Eski lotin (O‘, G‘, Sh, Ch)',
    lang: 'uz-Latn'
  },
  uz_cyrl: {
    id: 'uz_cyrl',
    label: 'Кирилл',
    fullLabel: 'Kirill alifbosi (Ў, Ғ, Ш, Ч)',
    lang: 'uz-Cyrl'
  }
};

const VALID_SCRIPTS = new Set(Object.keys(SCRIPTS));

const PROTECTED_RE = new RegExp(
  [
    'https?:\\/\\/[^\\s<>"\')\\]]+',
    '[\\w.+-]+@[\\w.-]+\\.[a-zA-Z]{2,}',
    '\\b[\\w.-]+\\.(?:pdf|png|jpe?g|webp|svg|csv|xlsx|exe|apk|json|html|css|mjs|cjs|js)\\b',
    '\\bv?\\d+\\.\\d+\\.\\d+(?:-[\\w.]+)?\\b',
    'Ctrl\\+[A-Z]',
    '\\b26-AF\\b',
    '\\b[A-D]-?\\d{1,2}\\b',
    '\\b(?:A4|PDF|CSV|KPI|SQL|API|RBAC|STEAM|StartUp|PIIMA|CEFR|IELTS|TOEFL|SAT|IT|APK|EXE|SMS|ID|URL|HTTP|HTTPS|UI|UX|XSS|Excel|Telegram|WhatsApp|Google|GitHub|Supabase|Render|Owner Studio|Demo)\\b'
  ].join('|'),
  'g'
);

const CYR_TO_LAT = {
  'А': 'A', 'а': 'a', 'Б': 'B', 'б': 'b', 'В': 'V', 'в': 'v', 'Г': 'G', 'г': 'g',
  'Д': 'D', 'д': 'd', 'З': 'Z', 'з': 'z', 'И': 'I', 'и': 'i', 'Й': 'Y', 'й': 'y',
  'К': 'K', 'к': 'k', 'Қ': 'Q', 'қ': 'q', 'Л': 'L', 'л': 'l', 'М': 'M', 'м': 'm',
  'Н': 'N', 'н': 'n', 'О': 'O', 'о': 'o', 'П': 'P', 'п': 'p', 'Р': 'R', 'р': 'r',
  'С': 'S', 'с': 's', 'Т': 'T', 'т': 't', 'У': 'U', 'у': 'u', 'Ф': 'F', 'ф': 'f',
  'Х': 'X', 'х': 'x', 'Ҳ': 'H', 'ҳ': 'h', 'Ж': 'J', 'ж': 'j', 'Э': 'E', 'э': 'e',
  'Ў': 'O‘', 'ў': 'o‘', 'Ғ': 'G‘', 'ғ': 'g‘', 'Ы': 'I', 'ы': 'i'
};

const LAT_TO_CYR = {
  A: 'А', a: 'а', B: 'Б', b: 'б', C: 'С', c: 'с', D: 'Д', d: 'д',
  E: 'Е', e: 'е', F: 'Ф', f: 'ф', G: 'Г', g: 'г', H: 'Ҳ', h: 'ҳ',
  I: 'И', i: 'и', J: 'Ж', j: 'ж', K: 'К', k: 'к', L: 'Л', l: 'л',
  M: 'М', m: 'м', N: 'Н', n: 'н', O: 'О', o: 'о', P: 'П', p: 'п',
  Q: 'Қ', q: 'қ', R: 'Р', r: 'р', S: 'С', s: 'с', T: 'Т', t: 'т',
  U: 'У', u: 'у', V: 'В', v: 'в', W: 'В', w: 'в', X: 'Х', x: 'х',
  Y: 'Й', y: 'й', Z: 'З', z: 'з'
};

function isUpperChar(ch) {
  return Boolean(ch && ch !== ch.toLowerCase() && ch === ch.toUpperCase());
}

function cyrillicToOldLatin(str) {
  if (!/[А-Яа-яЁёЎўҚқҒғҲҳ]/.test(str)) return str;
  const dig = {
    'Ш': 'Sh', 'ш': 'sh', 'Ч': 'Ch', 'ч': 'ch', 'Щ': 'Sh', 'щ': 'sh',
    'Ё': 'Yo', 'ё': 'yo', 'Ю': 'Yu', 'ю': 'yu', 'Я': 'Ya', 'я': 'ya', 'Ц': 'Ts', 'ц': 'ts'
  };
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const prev = i > 0 ? str[i - 1] : '';
    const next = i + 1 < str.length ? str[i + 1] : '';
    if (dig[ch]) {
      const rep = dig[ch];
      out += isUpperChar(ch) && isUpperChar(next) ? rep.toUpperCase() : rep;
      continue;
    }
    if (ch === 'Е' || ch === 'е') {
      const startOrAfterVowel = !prev || !/[А-Яа-яЁёЎўҚқҒғҲҳ]/.test(prev) || /[АЕИОУЎЭЁЮЯЪЬаеиоуўэёюяъь]/.test(prev);
      if (startOrAfterVowel) {
        out += ch === 'Е' ? (isUpperChar(next) ? 'YE' : 'Ye') : 'ye';
      } else {
        out += ch === 'Е' ? 'E' : 'e';
      }
      continue;
    }
    if (ch === 'Ъ' || ch === 'ъ') {
      out += '’';
      continue;
    }
    if (ch === 'Ь' || ch === 'ь') {
      continue;
    }
    out += CYR_TO_LAT[ch] || ch;
  }
  return out;
}

function toCanonicalOldLatin(str) {
  let s = cyrillicToOldLatin(str);
  s = s
    .replace(/Ö/g, 'O‘')
    .replace(/ö/g, 'o‘')
    .replace(/Ğ/g, 'G‘')
    .replace(/ğ/g, 'g‘')
    .replace(/Ş(?=[A-ZÖĞŞÇ])/g, 'SH')
    .replace(/Ş/g, 'Sh')
    .replace(/ş/g, 'sh')
    .replace(/Ç(?=[A-ZÖĞŞÇ])/g, 'CH')
    .replace(/Ç/g, 'Ch')
    .replace(/ç/g, 'ch');
  s = s.replace(/([^OGog\s])['‘’ʻʼ`]([A-Za-z])/g, '$1’$2');
  s = s.replace(/([OGog])['‘’ʻʼ`]/g, '$1‘');
  return s;
}

function oldLatinToNewLatin(oldStr) {
  return oldStr
    .replace(/O['‘’ʻʼ`]/g, 'Ö')
    .replace(/o['‘’ʻʼ`]/g, 'ö')
    .replace(/G['‘’ʻʼ`]/g, 'Ğ')
    .replace(/g['‘’ʻʼ`]/g, 'ğ')
    .replace(/SH/g, 'Ş')
    .replace(/Sh/g, 'Ş')
    .replace(/sh/g, 'ş')
    .replace(/CH/g, 'Ç')
    .replace(/Ch/g, 'Ç')
    .replace(/ch/g, 'ç')
    .replace(/([A-Za-zÖöĞğŞşÇç])['‘’ʻ`]([A-Za-zÖöĞğŞşÇç])/g, '$1ʼ$2');
}

function oldLatinToCyrillic(oldStr) {
  let s = oldStr
    .replace(/O['‘’ʻʼ`]/g, 'Ў')
    .replace(/o['‘’ʻʼ`]/g, 'ў')
    .replace(/G['‘’ʻʼ`]/g, 'Ғ')
    .replace(/g['‘’ʻʼ`]/g, 'ғ')
    .replace(/SH|Sh/g, 'Ш')
    .replace(/sh/g, 'ш')
    .replace(/CH|Ch/g, 'Ч')
    .replace(/ch/g, 'ч')
    .replace(/(TS|Ts)(?=iy|io|en|ik|el|ir|IY|IO|EN|IK|EL|IR)/g, 'Ц')
    .replace(/ts(?=iy|io|en|ik|el|ir)/g, 'ц')
    .replace(/YE|Ye/g, 'Е')
    .replace(/ye/g, 'е')
    .replace(/YO|Yo/g, 'Ё')
    .replace(/yo/g, 'ё')
    .replace(/YU|Yu/g, 'Ю')
    .replace(/yu/g, 'ю')
    .replace(/YA|Ya/g, 'Я')
    .replace(/ya/g, 'я')
    .replace(/([A-Za-zЎўҒғШшЧчЕеЁёЮюЯяЦц])['‘’ʻʼ`]([A-Za-zЎўҒғШшЧчЕеЁёЮюЯяЦц])/g, '$1ъ$2');

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === 'E' || ch === 'e') {
      const prev = i > 0 ? s[i - 1] : '';
      const isInitialOrAfterVowel =
        !prev ||
        !/[A-Za-zА-Яа-яЎўҒғҚқҲҳЁё]/.test(prev) ||
        /[AEIOUaeiouЎўЪъАЕИОУЭЁЮЯаеиоуэёюя]/.test(prev);
      if (isInitialOrAfterVowel) {
        out += ch === 'E' ? 'Э' : 'э';
      } else {
        out += ch === 'E' ? 'Е' : 'е';
      }
      continue;
    }
    out += LAT_TO_CYR[ch] || ch;
  }
  return out;
}

export function transliterate(text, targetScript = currentScript) {
  if (text == null || typeof text !== 'string' || !text.trim()) return text;
  if (!VALID_SCRIPTS.has(targetScript)) return text;

  const held = [];
  const masked = text.replace(PROTECTED_RE, match => {
    const idx = held.length;
    held.push(match);
    return `\uE000${idx}\uE001`;
  });

  const canonical = toCanonicalOldLatin(masked);
  let converted;
  if (targetScript === 'uz_new') converted = oldLatinToNewLatin(canonical);
  else if (targetScript === 'uz_cyrl') converted = oldLatinToCyrillic(canonical);
  else converted = canonical;

  return held.length
    ? converted.replace(/\uE000(\d+)\uE001/g, (_, idx) => held[Number(idx)] ?? '')
    : converted;
}

let currentScript = DEFAULT_SCRIPT;
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && VALID_SCRIPTS.has(saved)) currentScript = saved;
} catch {}

const TEXT_STATE = new WeakMap();
const ATTR_STATE = new WeakMap();
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'];

let observer = null;
let isApplyingDom = false;
let origDocumentTitle = typeof document !== 'undefined' ? document.title : '';

function isInIgnoredSubtree(node) {
  let el = node?.nodeType === 1 ? node : node?.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName) || el.hasAttribute?.('data-no-translit')) return true;
    el = el.parentElement;
  }
  return false;
}

function translateTextNode(node) {
  if (!node || node.nodeType !== 3 || isInIgnoredSubtree(node)) return;
  const val = node.nodeValue;
  if (!val || !val.trim()) return;
  let state = TEXT_STATE.get(node);
  if (!state) {
    state = { orig: val, last: val };
    TEXT_STATE.set(node, state);
  } else if (val !== state.last) {
    state.orig = val;
  }
  const next = transliterate(state.orig, currentScript);
  if (val !== next) {
    state.last = next;
    node.nodeValue = next;
  } else {
    state.last = val;
  }
}

function translateElementAttrs(el) {
  if (!el || el.nodeType !== 1 || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
  if (el.hasAttribute('data-no-translit') || el.closest?.('[data-no-translit]')) return;
  let map = ATTR_STATE.get(el);
  if (!map) {
    map = {};
    ATTR_STATE.set(el, map);
  }
  for (const attr of TRANSLATABLE_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const val = el.getAttribute(attr);
    if (!val || !val.trim()) continue;
    let rec = map[attr];
    if (!rec) {
      rec = { orig: val, last: val };
      map[attr] = rec;
    } else if (val !== rec.last) {
      rec.orig = val;
    }
    const next = transliterate(rec.orig, currentScript);
    if (val !== next) {
      rec.last = next;
      el.setAttribute(attr, next);
    } else {
      rec.last = val;
    }
  }
}

function walkAndTranslate(root) {
  if (!root || typeof document === 'undefined') return;
  if (root.nodeType === 3) {
    translateTextNode(root);
    return;
  }
  if (root.nodeType !== 1) return;
  translateElementAttrs(root);
  const walker = document.createTreeWalker(root, 1 | 4, null);
  let cur = walker.nextNode();
  while (cur) {
    if (cur.nodeType === 3) translateTextNode(cur);
    else if (cur.nodeType === 1) translateElementAttrs(cur);
    cur = walker.nextNode();
  }
}

function syncSwitcherButtons() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-script-opt]').forEach(btn => {
    const active = btn.getAttribute('data-script-opt') === currentScript;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

export function applyScriptToDocument() {
  if (typeof document === 'undefined' || isApplyingDom) return;
  isApplyingDom = true;
  if (observer) observer.disconnect();
  try {
    const meta = SCRIPTS[currentScript] || SCRIPTS[DEFAULT_SCRIPT];
    document.documentElement.dataset.script = currentScript;
    document.documentElement.lang = meta.lang;
    if (document.title) {
      const nextTitle = transliterate(origDocumentTitle || document.title, currentScript);
      if (document.title !== nextTitle) document.title = nextTitle;
    }
    if (document.body) walkAndTranslate(document.body);
    syncSwitcherButtons();
  } finally {
    if (observer && document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: TRANSLATABLE_ATTRS
      });
    }
    isApplyingDom = false;
  }
}

export function getScript() {
  return currentScript;
}

export function setScript(code, persist = true) {
  const next = VALID_SCRIPTS.has(code) ? code : DEFAULT_SCRIPT;
  currentScript = next;
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  }
  applyScriptToDocument();
  return currentScript;
}

export function scriptSwitcherHtml(extraClass = '') {
  const cls = extraClass ? `script-switcher ${extraClass}` : 'script-switcher';
  return `<div class="${cls}" role="group" aria-label="Yozuv alifbosi" data-no-translit="1">${Object.values(SCRIPTS)
    .map(
      s =>
        `<button type="button" class="script-btn ${s.id === currentScript ? 'active' : ''}" data-script-opt="${s.id}" title="${s.fullLabel}" aria-pressed="${s.id === currentScript ? 'true' : 'false'}">${s.label}</button>`
    )
    .join('')}</div>`;
}

let initialized = false;
export function initScriptEngine() {
  if (typeof document === 'undefined' || initialized) {
    applyScriptToDocument();
    return;
  }
  initialized = true;
  origDocumentTitle = document.title;

  document.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-script-opt]');
    if (!btn) return;
    const next = btn.getAttribute('data-script-opt');
    if (next && VALID_SCRIPTS.has(next)) setScript(next, true);
  });

  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY && e.newValue && VALID_SCRIPTS.has(e.newValue) && e.newValue !== currentScript) {
      setScript(e.newValue, false);
    }
  });

  observer = new MutationObserver(mutations => {
    if (isApplyingDom) return;
    isApplyingDom = true;
    observer.disconnect();
    try {
      for (const m of mutations) {
        if (m.type === 'characterData') {
          translateTextNode(m.target);
        } else if (m.type === 'attributes') {
          translateElementAttrs(m.target);
        } else if (m.type === 'childList') {
          for (const node of m.addedNodes) walkAndTranslate(node);
        }
      }
      syncSwitcherButtons();
    } finally {
      if (document.body) {
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: TRANSLATABLE_ATTRS
        });
      }
      isApplyingDom = false;
    }
  });

  applyScriptToDocument();
}
