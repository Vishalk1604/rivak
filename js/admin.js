import { CONFIG, CATEGORIES, SIZE_PRESETS } from './config.js';
import { getClient, imgUrl, isConfigured, fetchProducts } from './data.js';
import { compressImage, base64ToBlob } from './images.js';
import { $, $$, el, money, toast } from './ui.js';

const DEMO = !isConfigured && (new URLSearchParams(location.search).has('demo') || location.hash === '#demo');
const IDLE_LIMIT_MS = 30 * 60 * 1000; // auto sign-out after 30 minutes of inactivity

// ═════════════════════ data layer ═════════════════════
// Every write below is ALSO enforced server-side by Row Level Security
// (supabase/schema.sql). Hiding buttons in the UI is not the security.
const api = DEMO ? demoApi() : supabaseApi();

function supabaseApi() {
  const sb = () => getClient();
  return {
    async session() { const { data } = await (await sb()).auth.getSession(); return data.session; },
    async signIn(email, password) {
      const { error } = await (await sb()).auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() { await (await sb()).auth.signOut(); },
    async isAdmin() {
      const { data, error } = await (await sb()).rpc('is_admin');
      if (error) throw error;
      return data === true;
    },
    list: () => fetchProducts(),
    async save(row, id) {
      const client = await sb();
      const q = id ? client.from('products').update(row).eq('id', id) : client.from('products').insert(row);
      const { data, error } = await q.select().single();
      if (error) throw error;
      return data;
    },
    async setStock(id, in_stock) {
      const { error } = await (await sb()).from('products').update({ in_stock }).eq('id', id);
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await (await sb()).from('products').delete().eq('id', id);
      if (error) throw error;
    },
    async upload(path, blob) {
      const { error } = await (await sb()).storage.from(CONFIG.bucket).upload(path, blob, {
        contentType: blob.type, cacheControl: '31536000', upsert: false,
      });
      if (error) throw error;
      return path;
    },
    async removeFiles(paths) {
      const list = paths.filter((p) => p && !/^(data:|blob:|https?:)/.test(p));
      if (!list.length) return;
      const { error } = await (await sb()).storage.from(CONFIG.bucket).remove(list);
      if (error) console.warn('Could not delete files', error);
    },
    async mannequin(path) {
      const { data, error } = await (await sb()).functions.invoke('mannequin', { body: { path } });
      if (error) throw error;
      if (!data?.image) throw new Error(data?.error || 'No image returned');
      return base64ToBlob(data.image, data.mime || 'image/png');
    },
  };
}

function demoApi() {
  let rows = null;
  return {
    session: async () => ({ demo: true }),
    signIn: async () => {}, signOut: async () => {}, isAdmin: async () => true,
    async list() { rows ??= await fetchProducts(); return rows.map((r) => ({ ...r })); },
    async save(row, id) {
      if (id) { const i = rows.findIndex((r) => r.id === id); rows[i] = { ...rows[i], ...row }; return rows[i]; }
      const r = { ...row, id: `demo-${Date.now()}`, created_at: new Date().toISOString() }; rows.unshift(r); return r;
    },
    async setStock(id, v) { rows.find((r) => r.id === id).in_stock = v; },
    async remove(id) { rows = rows.filter((r) => r.id !== id); },
    async upload(_path, blob) { return URL.createObjectURL(blob); },
    async removeFiles() {},
    async mannequin() { throw new Error('AI mannequin needs Supabase + the mannequin function (see README).'); },
  };
}

// ═════════════════════ views & auth ═════════════════════
function show(view) { $$('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== view; }); }

async function boot() {
  $('[data-cur]').textContent = CONFIG.currency;
  if (!isConfigured && !DEMO) return show('setup');
  try {
    const s = await api.session();
    if (s && await api.isAdmin()) return enterApp();
    if (s) await api.signOut();
  } catch (e) { console.error(e); }
  show('login');
}

$('[data-login-form]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const btn = $('button[type="submit"]', f);
  const err = $('[data-login-error]');
  err.hidden = true;
  btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    await api.signIn(f.email.value.trim(), f.password.value);
    if (!(await api.isAdmin())) {
      await api.signOut();
      throw new Error('This account is not an admin.');
    }
    f.reset();
    enterApp();
  } catch (ex) {
    err.textContent = /invalid/i.test(ex.message) ? 'Wrong email or password.' : ex.message;
    err.hidden = false;
  } finally { btn.disabled = false; btn.textContent = 'Sign in'; }
});

$('[data-logout]').addEventListener('click', logout);
async function logout(reason) {
  await api.signOut().catch(() => {});
  products = [];
  show('login');
  if (typeof reason === 'string') { const e = $('[data-login-error]'); e.textContent = reason; e.hidden = false; }
}

let idleTimer;
function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => logout('Signed out after 30 minutes of inactivity.'), IDLE_LIMIT_MS);
}
['pointerdown', 'keydown', 'scroll', 'visibilitychange'].forEach((ev) => addEventListener(ev, () => { if (!$('[data-view="app"]').hidden) armIdle(); }, { passive: true }));

// ═════════════════════ product list ═════════════════════
let products = [];

async function enterApp() {
  show('app');
  armIdle();
  if (DEMO) toast('Demo mode — changes are not saved.');
  await reload();
}

async function reload() {
  try { products = await api.list(); } catch (e) { toast(`Could not load products: ${e.message}`); products = []; }
  renderList();
}

const catSel = $('[data-a-cat]');
catSel.append(...CATEGORIES.map((c) => el('option', { value: c.id }, c.label)));
$('[data-ed-cat]').append(...CATEGORIES.map((c) => el('option', { value: c.id }, c.label)));
[$('[data-a-search]'), catSel, $('[data-a-stock]')].forEach((n) => n.addEventListener('input', renderList));

function renderList() {
  const q = $('[data-a-search]').value.trim().toLowerCase();
  const cat = catSel.value;
  const stock = $('[data-a-stock]').value;
  const rows = products.filter((p) =>
    (!q || `${p.name} ${p.type}`.toLowerCase().includes(q)) &&
    (!cat || p.category === cat) &&
    (!stock || (stock === 'in') === Boolean(p.in_stock)));

  const inStock = products.filter((p) => p.in_stock).length;
  $('[data-stats]').replaceChildren(
    el('div', {}, el('strong', {}, String(products.length)), el('span', {}, 'Products')),
    el('div', {}, el('strong', {}, String(inStock)), el('span', {}, 'In stock')),
    el('div', {}, el('strong', {}, String(products.length - inStock)), el('span', {}, 'Sold out')));

  $('[data-a-list]').replaceChildren(...rows.map((p) => {
    const toggle = el('label', { class: 'switch' }, el('input', { type: 'checkbox', checked: p.in_stock, 'aria-label': 'In stock' }), el('span', { class: 'meta' }, 'Stock'));
    $('input', toggle).addEventListener('change', async (e) => {
      const v = e.target.checked;
      try { await api.setStock(p.id, v); p.in_stock = v; renderList(); toast(v ? 'Marked in stock' : 'Marked sold out'); } catch (ex) { e.target.checked = !v; toast(ex.message); }
    });
    const edit = el('button', { class: 'btn btn-line btn-sm edit', type: 'button' }, 'Edit');
    edit.addEventListener('click', () => openEditor(p));
    const cat = CATEGORIES.find((c) => c.id === p.category)?.label.split(' ')[0] || p.category;
    return el('li', { class: 'a-item' },
      el('img', { src: imgUrl(p.images?.[0]?.thumb || p.images?.[0]?.full), alt: '', loading: 'lazy' }),
      el('div', {},
        el('h3', {}, p.name),
        el('div', { class: 'meta' }, `${money(p.price)} · ${cat}${p.type ? ` · ${p.type}` : ''}`),
        !p.in_stock ? el('div', { class: 'meta sold' }, 'Sold out') : null),
      el('div', { class: 'a-item-actions' }, edit, toggle));
  }));
  $('[data-a-empty]').hidden = products.length > 0;
  $('[data-type-list]').replaceChildren(...[...new Set(products.map((p) => p.type).filter(Boolean))].map((t) => el('option', { value: t })));
}

// ═════════════════════ editor ═════════════════════
const editor = $('[data-editor]');
const form = $('[data-ed-form]');
let ed = null; // { id, images:[{full,thumb,fresh,busy,preview}], sizes:Set, removed:[] }

$('[data-new]').addEventListener('click', () => openEditor(null));

function openEditor(p) {
  ed = {
    id: p?.id || null,
    images: (p?.images || []).map((i) => ({ ...i })),
    sizes: new Set(p?.sizes || []),
    removed: [],
    fresh: [],
  };
  form.reset();
  $('[data-ed-title]').textContent = p ? 'Edit product' : 'New product';
  $('[data-ed-error]').hidden = true;
  $('[data-ed-delete]').hidden = !p;
  const f = form.elements;
  f.name.value = p?.name || '';
  f.price.value = p?.price ?? '';
  f.mrp.value = p?.mrp ?? '';
  f.category.value = p?.category || CATEGORIES[0].id;
  f.type.value = p?.type || '';
  f.colors.value = (p?.colors || []).join(', ');
  f.description.value = p?.description || '';
  f.in_stock.checked = p ? Boolean(p.in_stock) : true;
  f.featured.checked = Boolean(p?.featured);
  renderImages();
  renderSizes();
  editor.hidden = false;
  editor.scrollTop = 0;
  $('[data-scrim]').hidden = false;
  document.body.style.overflow = 'hidden';
}

async function closeEditor({ discard = true } = {}) {
  if (!ed) return;
  if (ed.images.some((i) => i.busy)) { toast('Please wait for photos to finish uploading.'); return; }
  if (discard && ed.fresh.length) api.removeFiles(ed.fresh); // clean up uploads that were never saved
  ed = null;
  editor.hidden = true;
  $('[data-scrim]').hidden = true;
  document.body.style.overflow = '';
}
$('[data-ed-cancel]').addEventListener('click', () => closeEditor());
$('[data-ed-cancel2]').addEventListener('click', () => closeEditor());
$('[data-scrim]').addEventListener('click', () => closeEditor());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ed) closeEditor(); });

form.elements.category.addEventListener('change', renderSizes);

// ── sizes ──
function renderSizes() {
  const presets = SIZE_PRESETS[form.elements.category.value] || [];
  const all = [...new Set([...presets, ...ed.sizes])];
  $('[data-ed-sizes]').replaceChildren(...all.map((s) => {
    const b = el('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(ed.sizes.has(s)) }, s);
    b.addEventListener('click', () => {
      if (ed.sizes.has(s)) ed.sizes.delete(s); else ed.sizes.add(s);
      b.setAttribute('aria-pressed', String(ed.sizes.has(s)));
    });
    return b;
  }));
}
function addCustomSize() {
  const input = $('[data-ed-size-input]');
  const v = input.value.trim().slice(0, 20);
  if (!v) return;
  ed.sizes.add(v); input.value = ''; renderSizes();
}
$('[data-ed-size-add]').addEventListener('click', addCustomSize);
$('[data-ed-size-input]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSize(); } });

// ── images ──
function renderImages() {
  const box = $('[data-ed-images]');
  box.replaceChildren(...ed.images.map((im, i) => {
    const left = el('button', { type: 'button', 'aria-label': 'Move left', disabled: i === 0 || im.busy }, '←');
    const del = el('button', { type: 'button', 'aria-label': 'Remove photo', disabled: im.busy }, '✕');
    const right = el('button', { type: 'button', 'aria-label': 'Move right', disabled: i === ed.images.length - 1 || im.busy }, '→');
    left.addEventListener('click', () => move(i, -1));
    right.addEventListener('click', () => move(i, 1));
    del.addEventListener('click', () => removeImage(i));
    let ai = null;
    if (CONFIG.enableAiMannequin && !im.busy && !DEMO) {
      ai = el('button', { type: 'button', class: 'ai' }, '✦ Mannequin version');
      ai.addEventListener('click', () => makeMannequin(i));
    }
    return el('div', { class: 'ed-img' },
      i === 0 ? el('span', { class: 'cover-tag' }, 'Cover') : null,
      el('img', { src: im.preview || imgUrl(im.thumb || im.full), alt: `Photo ${i + 1}` }),
      im.busy ? el('div', { class: 'busy' }, im.busy) : null,
      el('div', { class: 'ed-img-bar' }, left, del, right),
      ai);
  }));
}
function move(i, d) {
  const j = i + d;
  [ed.images[i], ed.images[j]] = [ed.images[j], ed.images[i]];
  renderImages();
}
function removeImage(i) {
  const [im] = ed.images.splice(i, 1);
  const paths = [im.full, im.thumb].filter(Boolean);
  if (ed.fresh.includes(im.full)) {
    api.removeFiles(paths);
    ed.fresh = ed.fresh.filter((p) => !paths.includes(p));
  } else ed.removed.push(...paths);
  renderImages();
}

$('[data-ed-file]').addEventListener('change', async (e) => {
  const files = [...e.target.files].slice(0, 12);
  e.target.value = '';
  await Promise.all(files.map((f) => addImage(f)));
});

async function addImage(blob, insertAt = ed.images.length, label = 'Uploading…') {
  const slot = { busy: label, preview: URL.createObjectURL(blob) };
  ed.images.splice(insertAt, 0, slot);
  renderImages();
  try {
    const { full, thumb, ext } = await compressImage(blob);
    const id = crypto.randomUUID();
    const fullPath = await api.upload(`p/${id}.${ext}`, full);
    const thumbPath = await api.upload(`p/${id}_t.${ext}`, thumb);
    slot.full = fullPath; slot.thumb = thumbPath; slot.busy = null;
    ed.fresh.push(fullPath, thumbPath);
  } catch (ex) {
    ed.images.splice(ed.images.indexOf(slot), 1);
    toast(`Upload failed: ${ex.message}`);
  }
  renderImages();
}

async function makeMannequin(i) {
  const src = ed.images[i];
  if (!src?.full) return;
  const placeholder = { busy: '✦ Creating mannequin photo… (≈20 s)', preview: src.preview || imgUrl(src.thumb || src.full) };
  ed.images.splice(i + 1, 0, placeholder);
  renderImages();
  try {
    const blob = await api.mannequin(src.full);
    ed.images.splice(ed.images.indexOf(placeholder), 1);
    await addImage(blob, i + 1, 'Saving…');
    toast('Mannequin photo added next to the original. Remove whichever you don’t want.');
  } catch (ex) {
    ed.images.splice(ed.images.indexOf(placeholder), 1);
    renderImages();
    toast(`AI failed: ${ex.message}`);
  }
}

// ── save / delete ──
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = form.elements;
  const err = $('[data-ed-error]');
  const fail = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  err.hidden = true;
  if (ed.images.some((i) => i.busy)) return fail('Please wait for photos to finish uploading.');
  const name = f.name.value.trim();
  const price = Number(f.price.value);
  const mrp = f.mrp.value === '' ? null : Number(f.mrp.value);
  if (!name) return fail('Please enter a name.');
  if (f.price.value === '' || !(price >= 0)) return fail('Please enter a valid price.');
  if (mrp != null && !(mrp >= 0)) return fail('MRP must be a number.');
  if (!ed.images.length) return fail('Please add at least one photo.');

  const row = {
    name,
    price,
    mrp: mrp && mrp > price ? mrp : null,
    category: f.category.value,
    type: f.type.value.trim(),
    sizes: [...ed.sizes],
    colors: f.colors.value.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 12),
    description: f.description.value.trim(),
    in_stock: f.in_stock.checked,
    featured: f.featured.checked,
    images: ed.images.map(({ full, thumb }) => ({ full, thumb })),
  };
  const btn = $('[data-ed-save]');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    await api.save(row, ed.id);
    if (ed.removed.length) await api.removeFiles(ed.removed);
    ed.fresh = [];
    await closeEditor({ discard: false });
    toast('Saved');
    await reload();
  } catch (ex) {
    fail(`Could not save: ${ex.message}`);
  } finally { btn.disabled = false; btn.textContent = 'Save'; }
});

$('[data-ed-delete]').addEventListener('click', async () => {
  if (!ed?.id) return;
  if (!confirm('Delete this product and its photos? This cannot be undone.')) return;
  try {
    await api.remove(ed.id);
    await api.removeFiles([...ed.images.flatMap((i) => [i.full, i.thumb]), ...ed.removed]);
    ed.fresh = [];
    await closeEditor({ discard: false });
    toast('Deleted');
    await reload();
  } catch (ex) { toast(`Could not delete: ${ex.message}`); }
});

boot();
