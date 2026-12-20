import { CONFIG } from './config.js';

export const isConfigured = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

let clientPromise = null;
export function getClient() {
  if (!isConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
      .then(({ createClient }) => createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true },
      }));
  }
  return clientPromise;
}

/** Public URL for a storage path (or pass-through for data:/http URLs). */
export function imgUrl(path) {
  if (!path) return '';
  if (/^(data:|https?:|blob:)/.test(path)) return path;
  const base = CONFIG.supabaseUrl.replace(/\/$/, '');
  return `${base}/storage/v1/object/public/${CONFIG.bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export async function fetchProducts() {
  if (!isConfigured) return demoProducts();
  const sb = await getClient();
  const { data, error } = await sb
    .from('products')
    .select('*')
    .order('featured', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

// ───────────── Demo data (used until Supabase is configured) ─────────────
function dressSvg(fill, trim, kind) {
  const shapes = {
    gown:  'M138 96 Q150 104 162 96 L168 150 Q172 170 166 176 L214 300 Q150 322 86 300 L134 176 Q128 170 132 150 Z',
    frock: 'M138 120 Q150 128 162 120 L166 160 L206 262 Q150 280 94 262 L134 160 Z',
    kurta: 'M136 96 Q150 106 164 96 L196 116 L210 178 L194 182 L182 140 L184 300 L116 300 L118 140 L106 182 L90 178 L104 116 Z',
    shirt: 'M138 120 Q150 130 162 120 L194 136 L206 186 L190 190 L180 156 L180 262 L120 262 L120 156 L110 190 L94 186 L106 136 Z',
    saree: 'M138 96 Q150 104 162 96 L196 120 L176 170 L210 300 Q150 318 90 300 L126 176 L132 150 Z',
  };
  const d = shapes[kind] || shapes.gown;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 375">
  <rect width="300" height="375" fill="#f4f0fb"/>
  <rect x="12" y="12" width="276" height="351" fill="none" stroke="#c9a24b" stroke-width="1"/>
  <rect x="18" y="18" width="264" height="339" fill="none" stroke="#c9a24b" stroke-width=".5"/>
  <path d="M150 52 a14 14 0 1 1 0.1 0 M150 80 L150 92" fill="none" stroke="#6e6275" stroke-width="2"/>
  <path d="${d}" fill="${fill}" stroke="${trim}" stroke-width="2"/>
  <path d="M150 300 L150 334 M128 338 L172 338" stroke="#6e6275" stroke-width="3"/>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function demoProducts() {
  const items = [
    ['Rosewood Anarkali Gown', 'ladies', 'Gown', 2499, 3299, '#6b2d3f', '#d8c3a0', 'gown', ['S','M','L','XL'], ['Wine'], true],
    ['Ivory Chikankari Kurta', 'ladies', 'Kurta', 1299, 1599, '#f3ead8', '#b08d57', 'kurta', ['S','M','L','XL','XXL'], ['Ivory'], true],
    ['Emerald Silk Saree', 'ladies', 'Saree', 3899, null, '#24473a', '#d8c3a0', 'saree', ['Free size'], ['Emerald'], true],
    ['Dusty Rose Co-ord Set', 'ladies', 'Co-ord', 1799, 2199, '#c69a9a', '#6b2d3f', 'kurta', ['S','M','L'], ['Rose'], false],
    ['Midnight Velvet Kurta', 'ladies', 'Kurta', 2199, null, '#2b2540', '#b08d57', 'kurta', ['M','L','XL'], ['Navy'], false],
    ['Mustard Block-print Gown', 'ladies', 'Gown', 1999, 2499, '#c79a3b', '#3b1f2b', 'gown', ['S','M','L'], ['Mustard'], true],
    ['Lace Collar Frock', 'girls', 'Frock', 899, 1199, '#e9d3d0', '#6b2d3f', 'frock', ['2-3Y','3-4Y','4-5Y','5-6Y'], ['Blush'], true],
    ['Little Lehenga Set', 'girls', 'Lehenga', 1599, 1999, '#8c2f39', '#d8c3a0', 'gown', ['4-5Y','5-6Y','6-8Y'], ['Maroon'], true],
    ['Sage Smocked Dress', 'girls', 'Frock', 999, null, '#9aa68a', '#3b1f2b', 'frock', ['1-2Y','2-3Y','3-4Y'], ['Sage'], true],
    ['Classic Kurta Pyjama', 'boys', 'Kurta set', 1099, 1399, '#e8dcc2', '#3b1f2b', 'kurta', ['3-4Y','4-5Y','6-8Y','8-10Y'], ['Cream'], true],
    ['Navy Oxford Shirt', 'boys', 'Shirt', 699, 899, '#2f3b57', '#d8c3a0', 'shirt', ['4-5Y','6-8Y','8-10Y'], ['Navy'], true],
    ['Waistcoat Party Set', 'boys', 'Set', 1499, null, '#4a2c2a', '#b08d57', 'shirt', ['5-6Y','6-8Y'], ['Brown'], false],
    ['Muslin Baby Jhabla', 'kids', 'Jhabla', 449, 599, '#f1e7d0', '#b08d57', 'shirt', ['0-3M','3-6M','6-12M'], ['Natural'], true],
    ['Teddy Knit Romper', 'kids', 'Romper', 799, null, '#b9a089', '#3b1f2b', 'frock', ['3-6M','6-12M','1-2Y'], ['Fawn'], true],
  ];
  const now = Date.now();
  return items.map(([name, category, type, price, mrp, fill, trim, kind, sizes, colors, in_stock], i) => ({
    id: `demo-${i + 1}`,
    name, category, type, price, mrp, sizes, colors, in_stock,
    featured: i % 5 === 0,
    description: 'A demo piece shown until your shop is connected. Soft, breathable fabric with fine finishing — add your own description from the admin panel.',
    images: [
      { full: dressSvg(fill, trim, kind), thumb: dressSvg(fill, trim, kind) },
      { full: dressSvg(trim, fill, kind), thumb: dressSvg(trim, fill, kind) },
    ],
    created_at: new Date(now - i * 86400000).toISOString(),
  }));
}
