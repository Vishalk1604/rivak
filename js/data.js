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
  if (!isConfigured) {
    const { demoProducts } = await import('./showcase.js');
    return demoProducts();
  }
  const sb = await getClient();
  const { data, error } = await sb
    .from('products')
    .select('*')
    .order('featured', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
