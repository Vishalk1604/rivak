import { CONFIG } from './config.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Tiny DOM builder. Text is always inserted as text (never HTML),
 * so product names typed in the admin can't inject markup.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'style') node.style.cssText = v;
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

/** Inline SVG icon from trusted, hard-coded path markup. */
export function icon(paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths; // constants only — never user data
  return svg;
}

const fmt = new Intl.NumberFormat(CONFIG.locale, { maximumFractionDigits: 2 });
export const money = (n) => `${CONFIG.currency}${fmt.format(Number(n) || 0)}`;

export function discount(price, mrp) {
  const p = Number(price); const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

export const waLink = (text) =>
  `https://wa.me/${String(CONFIG.whatsappNumber).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

let toastTimer;
export function toast(message, actionLabel, action) {
  const t = $('[data-toast]');
  if (!t) return;
  t.replaceChildren(document.createTextNode(message));
  if (actionLabel && action) {
    const b = el('button', { type: 'button', class: 'toast-action' }, actionLabel);
    b.addEventListener('click', () => { t.hidden = true; action(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}
