# Rivak — Women & Kids Clothing Gallery

A mobile-first, Victorian-styled clothing gallery with a secure admin panel.
Customers browse, add to a cart saved on their own phone, and order on WhatsApp.

- **Phone:** opens straight onto the gallery. Search on top, filter & sort, bottom nav
  (All · Ladies · Girls · Boys · Kids), WhatsApp button in the corner.
- **Desktop:** full hero section, top navigation, wider gallery.
- **Cart:** stored in the visitor's browser only (`localStorage`). "Send order on WhatsApp"
  sends the list to your number.
- **Admin (`/admin/`):** sign in, add/edit/delete products, upload several photos per piece
  (auto-compressed on the phone), reorder photos, mark sold out / new, sizes, colours.
  Works on a phone.
- **Optional AI:** one tap turns a model photo into a mannequin-only photo (see below).

Palette and logo are taken from the RIVAK brand repo. Colours live in `css/theme.css` (`:root`),
the logo files in `assets/`.

No build step: plain HTML, CSS and JavaScript. Any static host works.

---

## 1. Preview it right now

Without any setup the site runs in **demo mode** with 33 sample pieces.
Edit `js/showcase.js` to change display order, names, example INR prices and sizes.
Each piece uses a matching pair of WebP files in `assets/collection/` and
`assets/collection/thumbs/`. The mannequin images are AI recreations.
Confirm details and stock before taking orders. Configuring Supabase switches
the shop to the database catalogue and leaves these examples out.

```bash
npx http-server -p 8080      # or: python -m http.server 8080
```

- Shop: http://localhost:8080
- Admin demo (no login, nothing saved): http://localhost:8080/admin/?demo

## 2. Connect the free backend (Supabase) — about 15 minutes

1. Create a free account at **supabase.com** → **New project** (pick the Mumbai region for India).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Users → Add user → Create new user**: your email + a strong password,
   tick *Auto confirm*.
4. Back in **SQL Editor**, make that user an admin:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```
5. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up".
   (Even if someone signs up, they can't change anything because they're not in `admins`,
   but this keeps the user list clean.)
6. **Project Settings → API**: copy the *Project URL* and the *anon / publishable* key into
   `js/config.js`. Also set your `whatsappNumber` (country code + number, digits only).
7. Commit and push. Open `/admin/`, sign in, add your first product.

## 3. Put it online (free)

**Cloudflare Pages (recommended):** dash.cloudflare.com → Workers & Pages → Create → Pages →
Connect to Git → pick this repo → framework *None*, build command *empty*, output directory `/`.
Free, unlimited bandwidth, applies the security headers in `_headers`, and you can add your own
domain later.

**GitHub Pages:** repo Settings → Pages → Deploy from branch `main` / root. Also free; it ignores
`_headers` but the page-level Content-Security-Policy still applies.

## 4. How the admin is kept secure

- Logins go through Supabase Auth (hashed passwords, rate-limited, tokens refresh automatically).
- **Row Level Security** on the database and the photo bucket: anyone can *read* products, but
  insert/update/delete only work for users listed in the `admins` table. This is enforced by the
  database, not by hiding buttons, so the public anon key in `config.js` is safe to publish.
- The `admins` table can only be changed from the Supabase dashboard.
- Photo bucket accepts only images up to 5 MB; photos are re-encoded in the browser, which strips
  GPS/EXIF data.
- Admin signs out after 30 minutes of inactivity; admin pages are `noindex` and not cached.
- Strict Content-Security-Policy on every page; all product text is inserted as text, never HTML.
- Use a long unique password for the admin account. Turn on MFA in Supabase if you like.

## 5. Changing things

| What | Where |
|---|---|
| Colours | `css/theme.css` → `:root` |
| Logo | `assets/logo-dark.webp` (on light backgrounds), `assets/logo-light.webp` (on plum), `assets/icon-*.png` |
| WhatsApp number, shop address & hours, phone, shop name, currency | `js/config.js` (`shop` block) |
| Sections in the bottom nav / size presets | `js/config.js` (`SECTIONS`, `SIZE_PRESETS`) |
| Hero text | `index.html` (hero section) |

---

## Backend options & cost

Prices checked December 2026; free tiers change, so re-check before you rely on one.

| Option | What it gives you | Free tier | When you'd pay |
|---|---|---|---|
| **Supabase** *(used here)* | Database + admin login + photo storage + security rules, one service | 500 MB database, **1 GB file storage**, 5 GB bandwidth/month, 50k users. Project pauses after 1 week with **no requests at all** (any shop visit counts; you can un-pause in one click) | Pro: **$25/month** (8 GB DB, 100 GB storage, 250 GB bandwidth, no pausing) |
| Cloudflare R2 *(add-on for photos)* | Very cheap photo storage, **no bandwidth fees** | 10 GB storage/month | $0.015 per GB-month after that |
| Cloudinary *(alternative for photos)* | Photo storage with automatic resizing/CDN | 25 monthly credits (≈ 25 GB storage or bandwidth) | Plus plan ~$89/month |
| Firebase | Database + login + storage | Database free; **Cloud Storage now requires the pay-as-you-go plan** (has a free quota but needs a card) | Pay per use |
| Hosting: Cloudflare Pages / GitHub Pages / Netlify | Serves the website | Free | — |

**What 1 GB holds here:** each photo is saved as ~150–250 KB (full) + ~30–50 KB (grid
thumbnail). That's roughly **4,000 photos ≈ 1,000+ products with 3–4 photos each** on the free
plan. 5 GB monthly bandwidth ≈ 100,000+ gallery thumbnails viewed. When you outgrow it, either
upgrade Supabase to Pro or move photos to Cloudflare R2.

**Realistic monthly cost for a small boutique: ₹0.**

---

## AI: re-create catalogue photos on a mannequin

### Is it feasible?
Yes. Current image-*editing* models take a photo plus an instruction and return an edited photo.
The prompt in `supabase/functions/mannequin/index.ts` tells the model to remove the person and
background and show the same garment on a plain ivory dress form, keeping colours, print and
embroidery identical. Results are usually good for kurtas, gowns, frocks and sets. Expect
mistakes on:
- very detailed embroidery or small prints (the model may "redraw" them slightly),
- sarees and dupattas (the drape changes a lot without a body),
- back/side views and layered outfits.

So always compare with the original before publishing; the admin keeps **both** photos side by
side and you delete the one you don't want.

### How it works here
1. Admin uploads the catalogue photo as normal.
2. Taps **✦ Mannequin version** under the photo.
3. A Supabase Edge Function (server-side, your API key never reaches the browser, only admins can
   call it) sends the photo + prompt to the AI and returns the new image, which is compressed and
   added next to the original.

To switch it on:
```bash
npm i -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set GEMINI_API_KEY=your_key_from_aistudio.google.com
supabase functions deploy mannequin
```
then set `enableAiMannequin: true` in `js/config.js`.

### Which AI and what it costs (per photo)

| Model | Where | Approx. price per image | Notes |
|---|---|---|---|
| **Gemini 2.5 Flash Image ("Nano Banana")** *(wired in)* | Google AI Studio / Gemini API | **~$0.039 (≈ ₹3.5)** | Good at "keep the garment, remove the person". Billing account needed for API use |
| Nano Banana 2 / Pro | Gemini API | ~$0.067 / ~$0.134 | Higher fidelity on fine embroidery; change `GEMINI_IMAGE_MODEL` |
| FLUX.1 Kontext [pro] | fal.ai, Replicate, BFL | ~$0.04 | Strong at preserving details; would need a small change to the function |
| Qwen-Image-Edit *(open source, Apache-2.0)* | Self-host on a 24 GB+ GPU, or fal/Replicate ~$0.02–0.03 | Free to run yourself if you have the GPU | Commercial use allowed |
| FLUX.1 Kontext [dev] *(open weights)* | Self-host | — | **Non-commercial licence**: not for a shop without a paid licence |

**Budget:** 100 products ≈ $4 (≈ ₹350). Even 1,000 photos is ~$40. Re-tries cost the same again,
so budget ~1.5× for photos you regenerate.

*Free way to try first:* open aistudio.google.com, upload one of your catalogue photos, paste the
prompt from `index.ts`, and see if you like the result before setting anything up.

### The legal part, plainly
I'm not a lawyer and this isn't legal advice, but:
- **Removing the model helps with one risk**, using a real person's face and body to sell
  (likeness/personality rights). A mannequin-only image avoids that.
- **It does not automatically make the photo yours.** An AI re-creation of someone else's
  photograph can still be treated as a copy (a "derivative") of it, and the garment's print or
  design may belong to the brand.
- **The safest route is permission:** most wholesalers and catalogue suppliers *want* resellers
  to use their photos. Ask your supplier to confirm on WhatsApp/email that you may use their
  catalogue images on your website; keep that message. Your own photos (even phone photos on a
  mannequin) are always safe.
- If you use AI images, make sure colour and details match the real piece, otherwise you'll get
  returns and complaints.

---

## Project structure

```
index.html            storefront
admin/index.html      admin panel
css/theme.css         palette, fonts, shared components
css/store.css         storefront layout (mobile first)
css/admin.css         admin layout
js/config.js          ← your settings
js/store.js           gallery, search, filters, product view, cart drawer
js/cart.js            on-device cart (localStorage)
js/admin.js           admin logic
js/images.js          in-browser photo compression
js/data.js            Supabase client + catalogue loader
js/showcase.js        Local preview collection
supabase/schema.sql   database, security rules, photo bucket
supabase/functions/mannequin/   optional AI worker
_headers              security headers for Cloudflare Pages / Netlify
```
