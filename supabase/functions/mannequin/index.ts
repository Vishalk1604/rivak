// ════════════════════════════════════════════════════════════════
//  RIVAK — "mannequin" Edge Function (optional)
//  Takes a product photo already uploaded to the `products` bucket and
//  asks Google's Gemini image model to re-create JUST the garment on a
//  plain dress-form mannequin. Returns the new image (base64) to the
//  admin panel, which compresses + uploads it like any other photo.
//
//  Deploy:   supabase functions deploy mannequin
//  Secrets:  supabase secrets set GEMINI_API_KEY=...   (from aistudio.google.com)
//            supabase secrets set GEMINI_IMAGE_MODEL=gemini-2.5-flash-image   (optional)
//  Only signed-in admins can call it (checked below with is_admin()).
// ════════════════════════════════════════════════════════════════
import { createClient } from 'jsr:@supabase/supabase-js@2';

const MODEL = Deno.env.get('GEMINI_IMAGE_MODEL') ?? 'gemini-2.5-flash-image';
const BUCKET = 'products';

const PROMPT = `Re-create this clothing photo as a clean e-commerce product image.
Show ONLY the garment, dressed on a plain matte ivory dress-form mannequin (headless, no arms,
on a simple dark wooden stand). Use a child-size form if the garment is children's wear.
Completely remove the human model: no face, skin, hair, hands, feet, jewellery or body.
Remove the background, any text, watermarks, logos and other people.
Preserve the garment EXACTLY: identical colours, fabric texture, print, embroidery,
embellishments, neckline, sleeves, length, drape, dupatta/stole if present, and proportions.
Do not invent or change design details.
Soft, even studio lighting; seamless warm off-white background; straight-on front view;
the whole garment visible and centred; portrait 4:5 framing; photorealistic.`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    // 1. Caller must be a signed-in admin
    const auth = req.headers.get('Authorization') ?? '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: isAdmin, error: adminErr } = await sb.rpc('is_admin');
    if (adminErr || isAdmin !== true) return json({ error: 'Not authorised' }, 403);

    // 2. Only accept paths inside our own bucket (no arbitrary URLs)
    const { path } = await req.json();
    if (typeof path !== 'string' || !/^p\/[\w-]+\.(webp|jpg|jpeg|png)$/.test(path)) {
      return json({ error: 'Invalid image path' }, 400);
    }
    const { data: file, error: dlErr } = await sb.storage.from(BUCKET).download(path);
    if (dlErr || !file) return json({ error: 'Image not found' }, 404);
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const b64 = btoa(bin);

    // 3. Ask Gemini to re-create the garment on a mannequin
    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'GEMINI_API_KEY is not set' }, 500);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: file.type || 'image/webp', data: b64 } }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:5' } },
      }),
    });
    if (!res.ok) return json({ error: `Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}` }, 502);
    const out = await res.json();
    const part = out?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData || p.inline_data);
    const img = part?.inlineData ?? part?.inline_data;
    if (!img?.data) return json({ error: 'The model did not return an image (it may have refused this photo).' }, 502);

    return json({ image: img.data, mime: img.mimeType ?? img.mime_type ?? 'image/png' });
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
