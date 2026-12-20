// Cart lives only in this browser (localStorage). Nothing is sent to a server.
const KEY = 'rivak.cart.v1';

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function write(items) {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage full / private mode */ }
  listeners.forEach((fn) => fn(items));
}
const listeners = new Set();

export const Cart = {
  items: read,
  onChange(fn) { listeners.add(fn); },
  count() { return read().reduce((n, i) => n + i.qty, 0); },
  total() { return read().reduce((n, i) => n + i.qty * Number(i.price || 0), 0); },
  add(product, size = '', qty = 1) {
    const items = read();
    const found = items.find((i) => i.id === product.id && i.size === size);
    if (found) found.qty = Math.min(found.qty + qty, 20);
    else items.push({
      id: product.id, size, qty,
      name: product.name, price: Number(product.price),
      thumb: product.images?.[0]?.thumb || product.images?.[0]?.full || '',
    });
    write(items);
  },
  setQty(id, size, qty) {
    let items = read();
    if (qty <= 0) items = items.filter((i) => !(i.id === id && i.size === size));
    else items.forEach((i) => { if (i.id === id && i.size === size) i.qty = Math.min(qty, 20); });
    write(items);
  },
  clear() { write([]); },
  /** Refresh names/prices from the live catalogue and drop deleted items. */
  sync(products) {
    const map = new Map(products.map((p) => [p.id, p]));
    const items = read().filter((i) => map.has(i.id)).map((i) => {
      const p = map.get(i.id);
      return { ...i, name: p.name, price: Number(p.price), thumb: p.images?.[0]?.thumb || p.images?.[0]?.full || i.thumb };
    });
    write(items);
  },
};
