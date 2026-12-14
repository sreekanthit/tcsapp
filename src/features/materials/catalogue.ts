/**
 * Default material catalogue.
 *
 * These are SAMPLE laminates modelled on common Indian laminate ranges.
 * The material codes are illustrative only: replace them with the real codes
 * from your supplier's shade card, either in the Material Catalogue screen
 * (admin) or in server/prisma/seed.ts.
 *
 * Texture images are generated in the browser (see three/materials/textures.ts)
 * until real scanned texture photos are uploaded.
 */
import type { Material, MaterialCategory } from '../../types';

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  wooden: 'Wooden finishes',
  matte: 'Matte finishes',
  glossy: 'Glossy finishes',
  acrylic: 'Acrylic finishes',
  textured: 'Textured laminates',
  premium: 'Premium laminates',
  pastel: 'Pastel colours',
  digital: 'Digital laminates',
  internal: 'Internal laminates',
};

export const DEFAULT_MATERIALS: Material[] = [
  // ---------- Wooden ----------
  { id: 'wd-walnut', name: 'Royal Walnut', brand: 'CenturyLam', code: 'CL-4521 SF', category: 'wooden', finish: 'Suede', pricePerSqft: 90, available: true, color: '#6b4630', accent: '#4a2e1d', pattern: 'wood', roughness: 0.6 },
  { id: 'wd-oak', name: 'Natural Oak', brand: 'Merino', code: 'MR-21088 HG', category: 'wooden', finish: 'Matte', pricePerSqft: 80, available: true, color: '#c49a6c', accent: '#9c7448', pattern: 'wood', roughness: 0.65 },
  { id: 'wd-teak', name: 'Burma Teak', brand: 'Greenlam', code: 'GL-5734 SD', category: 'wooden', finish: 'Suede', pricePerSqft: 95, available: true, color: '#9a6a3c', accent: '#6f4824', pattern: 'wood', roughness: 0.55 },
  { id: 'wd-ash', name: 'Nordic Ash', brand: 'Royale Touche', code: 'RT-1192 SM', category: 'wooden', finish: 'Super Matte', pricePerSqft: 85, available: true, color: '#d8c3a5', accent: '#b9a081', pattern: 'wood', roughness: 0.75 },
  { id: 'wd-wenge', name: 'Dark Wenge', brand: 'CenturyLam', code: 'CL-4610 SF', category: 'wooden', finish: 'Suede', pricePerSqft: 90, available: false, color: '#3d2a20', accent: '#24170f', pattern: 'wood', roughness: 0.6 },

  // ---------- Matte ----------
  { id: 'mt-ivory', name: 'Ivory Silk', brand: 'Merino', code: 'MR-10021 SM', category: 'matte', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#efe8da', pattern: 'plain', roughness: 0.85 },
  { id: 'mt-sage', name: 'Sage Green', brand: 'Greenlam', code: 'GL-3091 SM', category: 'matte', finish: 'Super Matte', pricePerSqft: 70, available: true, color: '#8f9e86', pattern: 'plain', roughness: 0.85 },
  { id: 'mt-charcoal', name: 'Charcoal Grey', brand: 'Royale Touche', code: 'RT-2204 SM', category: 'matte', finish: 'Super Matte', pricePerSqft: 70, available: true, color: '#3b3b3b', pattern: 'plain', roughness: 0.85 },
  { id: 'mt-beige', name: 'Desert Beige', brand: 'CenturyLam', code: 'CL-1180 MT', category: 'matte', finish: 'Matte', pricePerSqft: 55, available: true, color: '#d6c2a3', pattern: 'plain', roughness: 0.8 },
  { id: 'mt-navy', name: 'Midnight Blue', brand: 'Merino', code: 'MR-10340 SM', category: 'matte', finish: 'Super Matte', pricePerSqft: 70, available: true, color: '#26324a', pattern: 'plain', roughness: 0.85 },

  // ---------- Glossy ----------
  { id: 'gl-white', name: 'Frosty White Gloss', brand: 'Greenlam', code: 'GL-0001 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 110, available: true, color: '#f7f6f2', pattern: 'plain', roughness: 0.12, clearcoat: 1 },
  { id: 'gl-sage', name: 'Sage Mint Gloss', brand: 'Merino', code: 'MR-21530 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 115, available: true, color: '#a9c3ae', pattern: 'plain', roughness: 0.1, clearcoat: 1 },
  { id: 'gl-mint', name: 'Pastel Mint Gloss', brand: 'Greenlam', code: 'GL-6612 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 115, available: true, color: '#c4ddcd', pattern: 'plain', roughness: 0.1, clearcoat: 1 },
  { id: 'gl-ivory', name: 'Ivory Gloss', brand: 'Merino', code: 'MR-20101 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 110, available: true, color: '#efe8da', pattern: 'plain', roughness: 0.1, clearcoat: 1 },
  { id: 'gl-cappuccino', name: 'Cappuccino Gloss', brand: 'Merino', code: 'MR-20114 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 110, available: true, color: '#a08068', pattern: 'plain', roughness: 0.12, clearcoat: 1 },
  { id: 'gl-wine', name: 'Burgundy Gloss', brand: 'CenturyLam', code: 'CL-7720 HG', category: 'glossy', finish: 'High Gloss', pricePerSqft: 120, available: true, color: '#5c1f2b', pattern: 'plain', roughness: 0.12, clearcoat: 1 },

  // ---------- Acrylic ----------
  { id: 'ac-pearl', name: 'Pearl White Acrylic', brand: 'Rehau', code: 'RH-AC 101', category: 'acrylic', finish: 'High Gloss', pricePerSqft: 260, available: true, color: '#fbfaf7', pattern: 'plain', roughness: 0.05, clearcoat: 1 },
  { id: 'ac-black', name: 'Jet Black Acrylic', brand: 'Rehau', code: 'RH-AC 140', category: 'acrylic', finish: 'High Gloss', pricePerSqft: 280, available: true, color: '#111111', pattern: 'plain', roughness: 0.05, clearcoat: 1 },
  { id: 'ac-taupe', name: 'Taupe Acrylic', brand: 'Senosan', code: 'SN-AC 233', category: 'acrylic', finish: 'High Gloss', pricePerSqft: 270, available: true, color: '#8b7d70', pattern: 'plain', roughness: 0.05, clearcoat: 1 },

  // ---------- Textured ----------
  { id: 'tx-linen', name: 'Linen Weave', brand: 'Royale Touche', code: 'RT-TX 3310', category: 'textured', finish: 'Textured', pricePerSqft: 120, available: true, color: '#cfc4b3', accent: '#b5a892', pattern: 'linen', roughness: 0.9 },
  { id: 'tx-stone', name: 'Concrete Stone', brand: 'Greenlam', code: 'GL-TX 8801', category: 'textured', finish: 'Textured', pricePerSqft: 130, available: true, color: '#8e8c88', accent: '#6d6b67', pattern: 'stone', roughness: 0.9 },
  { id: 'tx-fluted', name: 'Fluted Oak', brand: 'Merino', code: 'MR-FL 450', category: 'textured', finish: 'Textured', pricePerSqft: 180, available: true, color: '#b48a5f', accent: '#8a6440', pattern: 'fluted', roughness: 0.7 },

  // ---------- Premium ----------
  { id: 'pr-marble', name: 'Statuario Marble', brand: 'Greenlam Clads', code: 'GL-PR 9901', category: 'premium', finish: 'High Gloss', pricePerSqft: 220, available: true, color: '#f1efea', accent: '#9a958c', pattern: 'stone', roughness: 0.15, clearcoat: 0.8 },
  { id: 'pr-bronze', name: 'Brushed Bronze', brand: 'Royale Touche', code: 'RT-MT 5501', category: 'premium', finish: 'Matte', pricePerSqft: 240, available: true, color: '#8c6a45', accent: '#6b5033', pattern: 'metal', roughness: 0.4, metalness: 0.6 },
  { id: 'pr-velvet', name: 'Velvet Mocha', brand: 'Merino Luxe', code: 'MR-LX 7712', category: 'premium', finish: 'Super Matte', pricePerSqft: 200, available: true, color: '#5a4337', pattern: 'linen', accent: '#4c372c', roughness: 0.95 },

  // ---------- Pastel colours (super matte, popular for kitchens) ----------
  { id: 'pa-sage', name: 'Sage Green', brand: 'Merino', code: 'ME-PS 3100', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#b9c8b1', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-mint', name: 'Mint Whisper', brand: 'CenturyLam', code: 'CE-PS 3107', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#c8e6d6', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-pistachio', name: 'Pistachio', brand: 'Greenlam', code: 'GR-PS 3114', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#d4e3b5', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-olive-mist', name: 'Olive Mist', brand: 'Royale Touche', code: 'RO-PS 3121', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#c5c7a4', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-powder-blue', name: 'Powder Blue', brand: 'Virgo', code: 'VI-PS 3128', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#bcd4e6', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-sky', name: 'Baby Sky', brand: 'Stylam', code: 'ST-PS 3135', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#cfe3f0', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-teal-mist', name: 'Teal Mist', brand: 'Merino', code: 'ME-PS 3142', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#a9cfcb', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-denim', name: 'Soft Denim', brand: 'CenturyLam', code: 'CE-PS 3149', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#a7b8cf', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-lavender', name: 'Lavender', brand: 'Greenlam', code: 'GR-PS 3156', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#d4c8e6', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-lilac', name: 'Lilac Haze', brand: 'Royale Touche', code: 'RO-PS 3163', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#c9b6d9', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-mauve', name: 'Dusty Mauve', brand: 'Virgo', code: 'VI-PS 3170', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#cdb1b8', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-blush', name: 'Blush Pink', brand: 'Stylam', code: 'ST-PS 3177', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#efd0cb', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-rose', name: 'Rose Quartz', brand: 'Merino', code: 'ME-PS 3184', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#e8c4c8', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-peach', name: 'Peach Cream', brand: 'CenturyLam', code: 'CE-PS 3191', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#f5d5bf', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-apricot', name: 'Apricot', brand: 'Greenlam', code: 'GR-PS 3198', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#f2c7a5', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-coral', name: 'Pastel Coral', brand: 'Royale Touche', code: 'RO-PS 3205', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#f0b9a8', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-butter', name: 'Butter Yellow', brand: 'Virgo', code: 'VI-PS 3212', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#f5e6b3', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-lemon', name: 'Lemon Sorbet', brand: 'Stylam', code: 'ST-PS 3219', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#f3eab8', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-sand', name: 'Desert Sand', brand: 'Merino', code: 'ME-PS 3226', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#e4d3b9', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-cream', name: 'Vanilla Cream', brand: 'CenturyLam', code: 'CE-PS 3233', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#f3ead7', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-ivory', name: 'Ivory', brand: 'Greenlam', code: 'GR-PS 3240', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#f6f1e6', pattern: 'plain', roughness: 0.75 },
  { id: 'pa-greige', name: 'Greige', brand: 'Royale Touche', code: 'RO-PS 3247', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#d6cfc4', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-dove', name: 'Dove Grey', brand: 'Virgo', code: 'VI-PS 3254', category: 'pastel', finish: 'Super Matte', pricePerSqft: 60, available: true, color: '#d3d3cf', pattern: 'plain', roughness: 0.9 },
  { id: 'pa-cloud', name: 'Cloud Grey', brand: 'Stylam', code: 'ST-PS 3261', category: 'pastel', finish: 'Suede', pricePerSqft: 70, available: true, color: '#e2e4e3', pattern: 'plain', roughness: 0.75 },

  // ---------- Digital (printed pattern) laminates ----------
  { id: 'dg-terrazzo', name: 'Terrazzo Chips', brand: 'Greenlam Digital', code: 'DG-5200', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#ece7df', accent: '#b58a6a', pattern: 'terrazzo', roughness: 0.6 },
  { id: 'dg-terrazzo-pink', name: 'Rosy Terrazzo', brand: 'Merino Digital', code: 'DG-5211', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#f1dcd6', accent: '#9c8b82', pattern: 'terrazzo', roughness: 0.6 },
  { id: 'dg-geo', name: 'Geometric Hex', brand: 'Royale Touche Print', code: 'DG-5222', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#e9e4dc', accent: '#9c8f80', pattern: 'geometric', roughness: 0.55 },
  { id: 'dg-geo-mint', name: 'Mint Geometric', brand: 'CenturyLam Digi', code: 'DG-5233', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#d8ebe1', accent: '#7fa695', pattern: 'geometric', roughness: 0.55 },
  { id: 'dg-floral', name: 'Botanical Leaves', brand: 'Greenlam Digital', code: 'DG-5244', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#eef0e6', accent: '#7d9a76', pattern: 'floral', roughness: 0.6 },
  { id: 'dg-floral-blush', name: 'Blush Florals', brand: 'Merino Digital', code: 'DG-5255', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#f5e6e1', accent: '#c99490', pattern: 'floral', roughness: 0.6 },
  { id: 'dg-onyx', name: 'Onyx Marble', brand: 'Royale Touche Print', code: 'DG-5266', category: 'digital', finish: 'High Gloss', pricePerSqft: 190, available: true, color: '#2b2a2c', accent: '#c9b48a', pattern: 'marble', roughness: 0.2, clearcoat: 0.7 },
  { id: 'dg-calacatta', name: 'Calacatta Gold', brand: 'CenturyLam Digi', code: 'DG-5277', category: 'digital', finish: 'High Gloss', pricePerSqft: 190, available: true, color: '#f4f1ea', accent: '#c7a96d', pattern: 'marble', roughness: 0.2, clearcoat: 0.7 },
  { id: 'dg-cane', name: 'Rattan Cane', brand: 'Greenlam Digital', code: 'DG-5288', category: 'digital', finish: 'Textured', pricePerSqft: 140, available: true, color: '#d9be93', accent: '#8a6a43', pattern: 'cane', roughness: 0.65 },
  { id: 'dg-concrete', name: 'Urban Concrete', brand: 'Merino Digital', code: 'DG-5299', category: 'digital', finish: 'Textured', pricePerSqft: 140, available: true, color: '#a9a7a2', accent: '#7d7b77', pattern: 'concrete', roughness: 0.85 },
  { id: 'dg-stripes', name: 'Pastel Stripes', brand: 'Royale Touche Print', code: 'DG-5310', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#f0e5d6', accent: '#c9d6c4', pattern: 'stripes', roughness: 0.7 },
  { id: 'dg-leather', name: 'Tan Leather', brand: 'CenturyLam Digi', code: 'DG-5321', category: 'digital', finish: 'Textured', pricePerSqft: 140, available: true, color: '#a0714a', accent: '#6e4b2f', pattern: 'leather', roughness: 0.7 },
  { id: 'dg-fluted-sage', name: 'Sage Fluted', brand: 'Greenlam Digital', code: 'DG-5332', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#b7c4ae', accent: '#8a9a80', pattern: 'fluted', roughness: 0.7 },
  { id: 'dg-walnut-print', name: 'Printed Walnut Book-match', brand: 'Merino Digital', code: 'DG-5343', category: 'digital', finish: 'Matte', pricePerSqft: 140, available: true, color: '#7a5236', accent: '#4d3220', pattern: 'wood', roughness: 0.5 },

  // ---------- Internal ----------
  { id: 'in-frost', name: 'Frosty White (0.8 mm)', brand: 'CenturyLam', code: 'CL-IN 0101', category: 'internal', finish: 'Matte', pricePerSqft: 0, available: true, color: '#f2f0eb', pattern: 'plain', roughness: 0.8 },
  { id: 'in-maple', name: 'Light Maple (0.8 mm)', brand: 'Merino', code: 'MR-IN 0204', category: 'internal', finish: 'Matte', pricePerSqft: 15, available: true, color: '#dcc59f', accent: '#c4a97f', pattern: 'wood', roughness: 0.75 },
  { id: 'in-grey', name: 'Dove Grey (0.8 mm)', brand: 'Greenlam', code: 'GL-IN 0310', category: 'internal', finish: 'Matte', pricePerSqft: 10, available: true, color: '#b9b7b2', pattern: 'plain', roughness: 0.8 },
  { id: 'in-oak', name: 'Sand Oak (0.8 mm)', brand: 'Royale Touche', code: 'RT-IN 0412', category: 'internal', finish: 'Matte', pricePerSqft: 20, available: true, color: '#cfb08a', accent: '#b0916c', pattern: 'wood', roughness: 0.75 },

  // ---------- Handle finishes (shown under Hardware, not in the laminate catalogue) ----------
  { id: 'hf-gold', name: 'Champagne Gold', brand: 'Hettich', code: 'HT-GD', category: 'premium', finish: 'Matte', pricePerSqft: 0, available: true, color: '#c8a96a', pattern: 'metal', roughness: 0.3, metalness: 1 },
  { id: 'hf-black', name: 'Matte Black', brand: 'Hettich', code: 'HT-BK', category: 'premium', finish: 'Matte', pricePerSqft: 0, available: true, color: '#1d1d1d', pattern: 'metal', roughness: 0.5, metalness: 0.8 },
  { id: 'hf-steel', name: 'Brushed Steel', brand: 'Hafele', code: 'HF-SS', category: 'premium', finish: 'Matte', pricePerSqft: 0, available: true, color: '#b9bbbd', pattern: 'metal', roughness: 0.3, metalness: 1 },
];

/** Ids of the materials that are handle finishes (kept apart from laminates in the UI). */
export const HANDLE_FINISH_IDS = ['hf-gold', 'hf-black', 'hf-steel'];
