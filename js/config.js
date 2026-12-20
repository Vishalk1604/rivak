// ─────────────────────────────────────────────────────────────
//  RIVAK — site settings. This is the only file you must edit.
// ─────────────────────────────────────────────────────────────
//  Leave supabaseUrl empty to run the site in DEMO mode with
//  sample products (handy for previewing the design).
//  The anon key is SAFE to publish: all writes are blocked by
//  Row Level Security unless the user is a logged-in admin.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  brandName: 'Rivak',
  tagline: 'Timeless attire for women & little ones',

  // Supabase → Project Settings → API
  supabaseUrl: '',      // e.g. 'https://abcdxyz.supabase.co'
  supabaseAnonKey: '',  // the "anon" / "publishable" key
  bucket: 'products',

  // WhatsApp number with country code, digits only (no +, no spaces)
  whatsappNumber: '918286955631',
  whatsappGreeting: 'Hello Rivak! ',

  // Shop address & contact — shown in the desktop top strip, the
  // "Visit the shop" section, the cart and the footer.
  // Leave addressLines empty ([]) to hide the address everywhere.
  shop: {
    addressLines: ['Shop No. 12, Fashion Street', 'Sample Nagar, Mumbai', 'Maharashtra 400001'],
    city: 'Mumbai',                       // short form for the top strip
    hours: 'Mon – Sat · 10:30 AM – 8:30 PM',
    mapsUrl: '',                          // optional: paste your Google Maps share link; otherwise built from the address
    phoneDisplay: '+91 82869 55631',
    phoneTel: '+918286955631',
  },

  currency: '₹',
  locale: 'en-IN',

  // Turn on after deploying supabase/functions/mannequin (see README)
  enableAiMannequin: false,
};

// Store sections shown in the bottom navigation.
// "kids" shows every children's item (girls + boys + unisex kids).
export const SECTIONS = [
  { id: 'all',    label: 'All' },
  { id: 'ladies', label: 'Ladies' },
  { id: 'girls',  label: 'Girls' },
  { id: 'boys',   label: 'Boys' },
  { id: 'kids',   label: 'Kids' },
];

// Categories a product can belong to (admin picks one).
export const CATEGORIES = [
  { id: 'ladies', label: 'Ladies' },
  { id: 'girls',  label: 'Girls' },
  { id: 'boys',   label: 'Boys' },
  { id: 'kids',   label: 'Kids (unisex / baby)' },
];

export const SIZE_PRESETS = {
  ladies: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free size'],
  girls:  ['0-1Y', '1-2Y', '2-3Y', '3-4Y', '4-5Y', '5-6Y', '6-8Y', '8-10Y', '10-12Y', '12-14Y'],
  boys:   ['0-1Y', '1-2Y', '2-3Y', '3-4Y', '4-5Y', '5-6Y', '6-8Y', '8-10Y', '10-12Y', '12-14Y'],
  kids:   ['0-3M', '3-6M', '6-12M', '1-2Y', '2-3Y', '3-4Y'],
};
