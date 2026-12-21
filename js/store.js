import { CONFIG, SECTIONS } from './config.js';
import { fetchProducts, imgUrl, isConfigured } from './data.js';
import { Cart } from './cart.js';
import { $, $$, el, icon, money, discount, waLink, toast } from './ui.js';

// History can be unavailable inside sandboxed previews — never let it break the page.
function safeReplace(st, _t, url) { try { history.replaceState(st, '', url); } catch { /* ignore */ } }
function safePush(st) { try { history.pushState(st, ''); } catch { /* ignore */ } }

// ───────────────────────── state ─────────────────────────
const params = new URLSearchParams(location.search);
const state = {
  products: [],
  section: SECTIONS.some((s) => s.id === params.get('c')) ? params.get('c') : 'all',
  q: '',
  sort: 'new',
  min: null,
  max: null,
  types: new Set(),
  sizes: new Set(),
  inStock: false,
};
const KIDS = new Set(['girls', 'boys', 'kids']);

// ───────────────────────── shop address & contact ─────────────────────────
function renderShopInfo() {
  const shop = CONFIG.shop || {};
  const lines = (shop.addressLines || []).filter(Boolean);
  const mapUrl = shop.mapsUrl || (lines.length ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${CONFIG.brandName} ${lines.join(', ')}`)}` : '');
  const tel = shop.phoneTel ? `tel:${shop.phoneTel.replace(/[^\d+]/g, '')}` : '';

  // desktop strip
  const strip = $('[data-info-strip]');
  $('[data-strip-address]').textContent = lines.length ? `Visit us in ${shop.city || lines[lines.length - 1]}` : '';
  $('[data-strip-hours]').textContent = shop.hours || '';
  const sp = $('[data-strip-phone]');
  sp.textContent = shop.phoneDisplay ? `Call / WhatsApp ${shop.phoneDisplay}` : '';
  if (tel) sp.href = tel;
  [$('[data-strip-address]'), $('[data-strip-hours]'), sp].forEach((n) => { n.hidden = !n.textContent; });
  strip.hidden = !(lines.length || shop.hours || shop.phoneDisplay);

  // visit section
  $('[data-visit]').hidden = !lines.length;
  $('[data-visit-address]').replaceChildren(...lines.flatMap((l, i) => (i ? [el('br'), l] : [l])));
  $('[data-visit-hours]').textContent = shop.hours || '';
  $('[data-visit-map]').href = mapUrl;
  const call = $('[data-visit-call]');
  call.hidden = !tel;
  if (tel) { call.href = tel; call.textContent = 'Call us'; call.title = shop.phoneDisplay || ''; }

  // footer + cart
  const fa = $('[data-footer-address]');
  fa.replaceChildren(...[
    lines.length ? el('a', { href: mapUrl, target: '_blank', rel: 'noopener' }, lines.join(', ')) : null,
    lines.length && shop.phoneDisplay ? el('br') : null,
    shop.phoneDisplay ? el('a', { href: tel }, shop.phoneDisplay) : null,
  ].filter(Boolean));
  const pick = $('[data-cart-pickup]');
  pick.hidden = !lines.length;
  pick.textContent = lines.length ? `Prefer to see it in person? Visit us at ${lines.join(', ')}.` : '';
}

// ───────────────────────── sections / nav ─────────────────────────
const NAV_ICONS = {
  all:    '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  ladies: '<path d="M10 3h4l-1 4 4 14H7l4-14z"/><path d="M9.5 10h5"/>',
  girls:  '<circle cx="12" cy="5" r="2"/><path d="M10 9h4l4 9H6z"/><path d="M10 18v3M14 18v3"/>',
  boys:   '<path d="M8 4l-4 3 2 3 2-1v11h8V9l2 1 2-3-4-3-2 2h-4z"/>',
  kids:   '<circle cx="12" cy="13" r="6"/><circle cx="7" cy="6.5" r="2.2"/><circle cx="17" cy="6.5" r="2.2"/><path d="M10 15c1 1 3 1 4 0"/><circle cx="10" cy="12" r=".6"/><circle cx="14" cy="12" r=".6"/>',
};

function renderSections() {
  const bottom = $('[data-bottom-nav]');
  const desk = $('[data-sections]');
  const tabs = $('[data-sections-tabs]');
  bottom.replaceChildren(...SECTIONS.map((s) => {
    const b = el('button', { type: 'button', dataset: { section: s.id } }, icon(NAV_ICONS[s.id] || NAV_ICONS.all), el('span', {}, s.label));
    return b;
  }));
  desk.replaceChildren(...SECTIONS.map((s) => el('button', { type: 'button', dataset: { section: s.id } }, s.label)));
  tabs.replaceChildren(...SECTIONS.map((s) => el('button', { type: 'button', role: 'tab', dataset: { section: s.id } }, s.label)));
  for (const root of [bottom, desk, tabs]) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-section]');
      if (!b) return;
      setSection(b.dataset.section);
    });
  }
  markSection();
}

function setSection(id) {
  if (state.section === id) { scrollToGallery(); return; }
  state.section = id;
  state.types.clear();
  state.sizes.clear();
  const url = new URL(location.href);
  if (id === 'all') url.searchParams.delete('c'); else url.searchParams.set('c', id);
  safeReplace(history.state, '', url);
  markSection();
  render();
  scrollToGallery();
}

function scrollToGallery() {
  const g = $('#gallery');
  const top = g.getBoundingClientRect().top + scrollY - $('.topbar').offsetHeight;
  if (scrollY > top || matchMedia('(min-width:1024px)').matches) scrollTo({ top, behavior: 'smooth' });
}

function markSection() {
  $$('[data-section]').forEach((b) => {
    const on = b.dataset.section === state.section;
    if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(on));
    else if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const s = SECTIONS.find((x) => x.id === state.section);
  $('[data-section-title]').textContent = state.section === 'all' ? 'The Collection' : s.label;
}

// ───────────────────────── filtering ─────────────────────────
function inSection(p, section = state.section) {
  if (section === 'all') return true;
  if (section === 'kids') return KIDS.has(p.category);
  return p.category === section;
}

function visibleProducts() {
  const q = state.q.trim().toLowerCase();
  const terms = q ? q.split(/\s+/) : [];
  let list = state.products.filter((p) => {
    if (!inSection(p)) return false;
    if (state.inStock && !p.in_stock) return false;
    const price = Number(p.price);
    if (state.min != null && price < state.min) return false;
    if (state.max != null && price > state.max) return false;
    if (state.types.size && !state.types.has(p.type)) return false;
    if (state.sizes.size && !(p.sizes || []).some((s) => state.sizes.has(s))) return false;
    if (terms.length) {
      const hay = [p.name, p.type, p.description, p.category, ...(p.colors || [])].join(' ').toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
  const by = {
    new: (a, b) => (b.featured - a.featured) || (new Date(b.created_at) - new Date(a.created_at)),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name),
  }[state.sort];
  list = list.sort(by);
  // sold-out pieces always sink to the bottom
  return list.sort((a, b) => Number(b.in_stock) - Number(a.in_stock));
}

// ───────────────────────── render grid ─────────────────────────
function renderSkeleton() {
  $('[data-grid]').replaceChildren(...Array.from({ length: 8 }, () =>
    el('div', { class: 'card skeleton', 'aria-hidden': 'true' },
      el('div', { class: 'card-media' }, el('div', { class: 'frame' })),
      el('div', { class: 'card-body' }, el('div', { class: 'bar', style: 'width:70%' }), el('div', { class: 'bar', style: 'width:40%' })))));
}

function render() {
  const list = visibleProducts();
  const grid = $('[data-grid]');
  grid.replaceChildren(...list.map(card));
  $('[data-empty]').hidden = list.length > 0;
  $('p', $('[data-empty]')).textContent = 'No pieces match your search.';
  $('[data-result-count]').textContent = `${list.length} ${list.length === 1 ? 'piece' : 'pieces'}`;
  renderActiveFilters();
}

function card(p) {
  const img = p.images?.[0];
  const off = discount(p.price, p.mrp);
  const pic = el('img', {
    src: imgUrl(img?.thumb || img?.full), alt: p.name, loading: 'lazy', decoding: 'async', class: 'loading',
    width: 400, height: 500,
  });
  pic.addEventListener('load', () => pic.classList.remove('loading'), { once: true });
  pic.addEventListener('error', () => pic.classList.remove('loading'), { once: true });

  const add = el('button', { class: 'card-add', type: 'button', 'aria-label': `Add ${p.name} to cart`, disabled: !p.in_stock }, '+');
  add.addEventListener('click', () => {
    if ((p.sizes || []).length > 1) { openProduct(p, { needSize: true }); return; }
    Cart.add(p, p.sizes?.[0] || '');
    toast(`Added “${p.name}” to your cart`);
  });

  const media = el('button', { class: 'card-media', type: 'button', 'aria-label': `View ${p.name}` },
    el('div', { class: 'frame' },
      !p.in_stock ? el('span', { class: 'badge sold' }, 'Sold out') : (p.featured ? el('span', { class: 'badge' }, 'New') : null),
      off && p.in_stock ? el('span', { class: 'badge off' }, `${off}% off`) : null,
      pic));
  media.addEventListener('click', () => openProduct(p));

  return el('article', { class: `card${p.in_stock ? '' : ' is-sold'}` },
    media,
    el('div', { class: 'card-body' },
      p.type ? el('span', { class: 'card-type' }, p.type) : null,
      el('h3', { class: 'card-name' }, p.name),
      el('div', { class: 'card-foot' },
        el('span', { class: 'price' }, money(p.price), p.mrp && Number(p.mrp) > Number(p.price) ? el('s', {}, money(p.mrp)) : null),
        add)));
}

function renderHero() {
  const box = $('[data-hero-showcase]');
  if (!box) return;
  const picks = [...state.products].filter((p) => p.in_stock && p.images?.length)
    .sort((a, b) => b.featured - a.featured).slice(0, 3);
  box.replaceChildren(...picks.map((p) => {
    const button = el('button', { type: 'button', 'aria-label': `View ${p.name}` },
      el('img', { src: imgUrl(p.images[0].thumb || p.images[0].full), alt: '', loading: 'lazy' }),
      el('span', {}, p.name));
    button.addEventListener('click', () => openProduct(p));
    return button;
  }));
}

// ───────────────────────── search ─────────────────────────
let searchTimer;
$('[data-search]').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.q = e.target.value; render(); }, 120);
});
$('[data-search]').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.target.blur(); scrollToGallery(); }
});

// ───────────────────────── active filter pills ─────────────────────────
function renderActiveFilters() {
  const pills = [];
  const pill = (label, clear) => {
    const b = el('button', { type: 'button', 'aria-label': `Remove filter ${label}` }, label);
    b.addEventListener('click', () => { clear(); render(); });
    pills.push(b);
  };
  if (state.q) pill(`“${state.q}”`, () => { state.q = ''; $('[data-search]').value = ''; });
  if (state.min != null) pill(`From ${money(state.min)}`, () => { state.min = null; });
  if (state.max != null) pill(`Up to ${money(state.max)}`, () => { state.max = null; });
  state.types.forEach((t) => pill(t, () => state.types.delete(t)));
  state.sizes.forEach((s) => pill(`Size ${s}`, () => state.sizes.delete(s)));
  if (state.inStock) pill('In stock', () => { state.inStock = false; });
  $('[data-active-filters]').replaceChildren(...pills);
  const filtered = state.min != null || state.max != null || state.types.size || state.sizes.size || state.inStock || state.sort !== 'new';
  $('[data-filter-dot]').hidden = !filtered;
}
$('[data-clear-all]').addEventListener('click', () => { clearFilters(); state.q = ''; $('[data-search]').value = ''; render(); });
function clearFilters() {
  state.sort = 'new'; state.min = null; state.max = null; state.types.clear(); state.sizes.clear(); state.inStock = false;
}

// ───────────────────────── sheets (open/close + back button) ─────────────────────────
let openSheet = null;
let lastFocus = null;
function showSheet(sheet, push = true) {
  if (openSheet && openSheet !== sheet) hideSheet(openSheet, false);
  lastFocus = document.activeElement;
  openSheet = sheet;
  sheet.hidden = false;
  sheet.scrollTop = 0;
  $('[data-scrim]').hidden = false;
  document.body.style.overflow = 'hidden';
  if (push) safePush({ sheet: true }, '');
  requestAnimationFrame(() => $('[data-close]', sheet)?.focus({ preventScroll: true }));
}
function hideSheet(sheet = openSheet, viaHistory = true) {
  if (!sheet) return;
  sheet.hidden = true;
  openSheet = null;
  $('[data-scrim]').hidden = true;
  document.body.style.overflow = '';
  if (sheet.matches('[data-product-sheet]')) {
    const url = new URL(location.href);
    if (url.searchParams.has('p')) { url.searchParams.delete('p'); safeReplace(history.state, '', url); }
  }
  lastFocus?.focus?.({ preventScroll: true });
  if (viaHistory && history.state?.sheet) history.back();
}
window.addEventListener('popstate', () => { if (openSheet) hideSheet(openSheet, false); });
$('[data-scrim]').addEventListener('click', () => hideSheet());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openSheet) hideSheet(); });
$$('[data-close]').forEach((b) => b.addEventListener('click', () => hideSheet()));

// ───────────────────────── product sheet ─────────────────────────
let current = null;
let chosenSize = '';
function openProduct(p, { needSize = false, push = true } = {}) {
  current = p;
  chosenSize = (p.sizes || []).length === 1 ? p.sizes[0] : '';
  const sheet = $('[data-product-sheet]');
  const imgs = (p.images || []).length ? p.images : [{ full: '' }];

  const slides = $('[data-p-slides]', sheet);
  slides.replaceChildren(...imgs.map((im, i) => el('img', {
    src: imgUrl(im.full || im.thumb), alt: `${p.name} — photo ${i + 1}`, loading: i ? 'lazy' : 'eager', decoding: 'async',
  })));
  slides.scrollLeft = 0;
  const dots = $('[data-p-dots]', sheet);
  dots.replaceChildren(...(imgs.length > 1 ? imgs.map((_, i) => el('span', { class: i ? '' : 'on' })) : []));
  slides.onscroll = () => {
    const i = Math.round(slides.scrollLeft / slides.clientWidth);
    [...dots.children].forEach((d, j) => d.classList.toggle('on', i === j));
  };

  $('[data-p-type]', sheet).textContent = [labelFor(p.category), p.type].filter(Boolean).join(' · ');
  $('[data-p-name]', sheet).textContent = p.name;
  const off = discount(p.price, p.mrp);
  $('[data-p-price]', sheet).replaceChildren(...[
    el('span', {}, money(p.price)),
    !isConfigured ? el('span', { class: 'stock' }, 'Preview price') : null,
    off ? el('s', {}, money(p.mrp)) : null,
    off ? el('span', { class: 'off' }, `${off}% off`) : null,
    !p.in_stock ? el('span', { class: 'stock' }, '· Sold out') : null,
  ].filter(Boolean));

  const sizesWrap = $('[data-p-sizes-wrap]', sheet);
  sizesWrap.hidden = !(p.sizes || []).length;
  $('[data-p-size-hint]', sheet).textContent = needSize ? '— please choose one' : '';
  $('[data-p-sizes]', sheet).replaceChildren(...(p.sizes || []).map((s) => {
    const b = el('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(s === chosenSize) }, s);
    b.addEventListener('click', () => {
      chosenSize = s;
      $$('[data-p-sizes] .chip-btn', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('[data-p-size-hint]', sheet).textContent = '';
    });
    return b;
  }));

  $('[data-p-colors]', sheet).textContent = (p.colors || []).length ? `Colour: ${p.colors.join(', ')}` : '';
  $('[data-p-desc]', sheet).textContent = p.description || '';

  const addBtn = $('[data-p-add]', sheet);
  addBtn.disabled = !p.in_stock;
  addBtn.textContent = p.in_stock ? 'Add to cart' : 'Sold out';

  const link = productLink(p);
  $('[data-p-wa]', sheet).href = waLink(`${CONFIG.whatsappGreeting}I'm interested in “${p.name}” (${money(p.price)}).\n${link}`);
  $('[data-p-wa]', sheet).textContent = p.in_stock ? 'Ask on WhatsApp' : 'Ask when it’s back';

  const url = new URL(location.href);
  url.searchParams.set('p', p.id);
  showSheet(sheet, push);
  safeReplace(history.state, '', url);
}

$('[data-p-add]').addEventListener('click', () => {
  if (!current) return;
  if ((current.sizes || []).length && !chosenSize) {
    $('[data-p-size-hint]').textContent = '— please choose one';
    $('[data-p-sizes] .chip-btn')?.focus();
    return;
  }
  Cart.add(current, chosenSize);
  toast(`Added “${current.name}”${chosenSize ? ` (${chosenSize})` : ''} to your cart`, 'View cart', openCart);
});

$('[data-p-share]').addEventListener('click', async () => {
  if (!current) return;
  const url = productLink(current);
  try {
    if (navigator.share) await navigator.share({ title: current.name, text: `${current.name} — ${money(current.price)}`, url });
    else { await navigator.clipboard.writeText(url); toast('Link copied'); }
  } catch { /* cancelled */ }
});

function productLink(p) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('p', p.id);
  return u.toString();
}
function labelFor(cat) { return ({ ladies: 'Ladies', girls: 'Girls', boys: 'Boys', kids: 'Kids' })[cat] || ''; }

function openFromUrl() {
  const id = new URLSearchParams(location.search).get('p');
  if (!id) return;
  const p = state.products.find((x) => String(x.id) === id);
  if (p) openProduct(p);
}

// ───────────────────────── filter sheet ─────────────────────────
const fForm = $('[data-filter-form]');
$('[data-open-filters]').addEventListener('click', () => {
  const pool = state.products.filter((p) => inSection(p));
  const types = [...new Set(pool.map((p) => p.type).filter(Boolean))].sort();
  const sizes = [...new Set(pool.flatMap((p) => p.sizes || []))];
  const order = (s) => { const m = s.match(/^(\d+)/); return m ? Number(m[1]) + (/M$/.test(s) ? 0 : 100) : 1000 + ['XS', 'S', 'M', 'L', 'XL', 'XXL'].indexOf(s); };
  sizes.sort((a, b) => order(a) - order(b));

  $('[data-type-set]').hidden = !types.length;
  $('[data-type-chips]').replaceChildren(...types.map((t) => chip('type', t, state.types.has(t))));
  $('[data-size-set]').hidden = !sizes.length;
  $('[data-size-chips]').replaceChildren(...sizes.map((s) => chip('size', s, state.sizes.has(s))));
  fForm.elements.sort.value = state.sort;
  fForm.elements.min.value = state.min ?? '';
  fForm.elements.max.value = state.max ?? '';
  fForm.elements.instock.checked = state.inStock;
  showSheet($('[data-filter-sheet]'));
});
function chip(name, value, checked) {
  return el('label', { class: 'chip' }, el('input', { type: 'checkbox', name, value, checked }), el('span', {}, value));
}
fForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = fForm.elements;
  state.sort = f.sort.value || 'new';
  const num = (v) => (v === '' || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v)));
  state.min = num(f.min.value);
  state.max = num(f.max.value);
  if (state.min != null && state.max != null && state.min > state.max) [state.min, state.max] = [state.max, state.min];
  state.types = new Set($$('input[name="type"]:checked', fForm).map((i) => i.value));
  state.sizes = new Set($$('input[name="size"]:checked', fForm).map((i) => i.value));
  state.inStock = f.instock.checked;
  render();
  hideSheet();
  scrollToGallery();
});
$('[data-filter-reset]').addEventListener('click', () => {
  fForm.reset();
  $$('input[type="checkbox"]', fForm).forEach((i) => { i.checked = false; });
  clearFilters();
  render();
});

// ───────────────────────── cart ─────────────────────────
function updateCartBadge() {
  const n = Cart.count();
  const b = $('[data-cart-count]');
  b.hidden = n === 0;
  b.textContent = n > 99 ? '99+' : String(n);
  $('[data-open-cart]').setAttribute('aria-label', `Open cart, ${n} ${n === 1 ? 'item' : 'items'}`);
}
function openCart() { $('[data-toast]').hidden = true; renderCart(); showSheet($('[data-cart-sheet]')); }
$('[data-open-cart]').addEventListener('click', openCart);

function renderCart() {
  const items = Cart.items();
  const list = $('[data-cart-list]');
  list.replaceChildren(...items.map((i) => {
    const minus = el('button', { type: 'button', 'aria-label': 'Decrease quantity' }, '−');
    const plus = el('button', { type: 'button', 'aria-label': 'Increase quantity' }, '+');
    minus.addEventListener('click', () => Cart.setQty(i.id, i.size, i.qty - 1));
    plus.addEventListener('click', () => Cart.setQty(i.id, i.size, i.qty + 1));
    const remove = el('button', { type: 'button', class: 'link-btn' }, 'Remove');
    remove.addEventListener('click', () => Cart.setQty(i.id, i.size, 0));
    return el('li', { class: 'cart-item' },
      el('img', { src: imgUrl(i.thumb), alt: '', loading: 'lazy' }),
      el('div', {},
        el('h3', {}, i.name),
        el('div', { class: 'meta' }, [i.size && `Size ${i.size}`, money(i.price)].filter(Boolean).join(' · ')),
        el('div', { class: 'qty' }, minus, el('output', {}, String(i.qty)), plus)),
      el('div', {}, el('div', { class: 'line-price' }, money(i.price * i.qty)), remove));
  }));
  const empty = items.length === 0;
  $('[data-cart-empty]').hidden = !empty;
  $('[data-cart-foot]').hidden = empty;
  $('[data-cart-total]').textContent = money(Cart.total());
  const lines = items.map((i, n) => `${n + 1}. ${i.name}${i.size ? ` (Size ${i.size})` : ''} × ${i.qty} — ${money(i.price * i.qty)}`);
  $('[data-cart-wa]').href = waLink(`${CONFIG.whatsappGreeting}I'd like to order:\n\n${lines.join('\n')}\n\nTotal: ${money(Cart.total())}`);
}
$('[data-cart-clear]').addEventListener('click', () => {
  if (confirm('Remove everything from your cart?')) Cart.clear();
});

// ───────────────────────── boot (runs last) ─────────────────────────
document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = new Date().getFullYear(); });
document.querySelectorAll('[data-tagline]').forEach((n) => { n.textContent = CONFIG.tagline; });
renderShopInfo();
document.querySelectorAll('[data-wa-link]').forEach((a) => { a.href = waLink(`${CONFIG.whatsappGreeting}I'd like to know more about your collection.`); });

renderSections();
renderSkeleton();
updateCartBadge();
Cart.onChange(() => { updateCartBadge(); if (!$('[data-cart-sheet]').hidden) renderCart(); });

fetchProducts()
  .then((list) => {
    state.products = list;
    Cart.sync(list);
    $('[data-demo-note]').hidden = isConfigured;
    renderHero();
    render();
    openFromUrl();
  })
  .catch((err) => {
    console.error(err);
    $('[data-grid]').replaceChildren();
    const empty = $('[data-empty]');
    empty.hidden = false;
    $('p', empty).textContent = 'Could not load the collection. Please check your connection and try again.';
  });

