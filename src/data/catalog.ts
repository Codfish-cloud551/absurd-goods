/**
 * ABSURD GOODS® — COLLECTION 001 · OBJECTS WITHOUT PURPOSE
 * Canonical catalogue. This is the single source of truth for every module:
 * 3D packaging, HUD, receipt, poster and campaign copy all read from here.
 * Do not invent product copy anywhere else.
 */
import type { ProductId, ProductSpec } from '../types'

export const BRAND = {
  name: 'ABSURD GOODS®',
  dept: 'The Department of Unnecessary Things.',
  slogan: 'NOTHING YOU NEED. EVERYTHING YOU WANT.',
  collection: 'COLLECTION 001',
  series: 'OBJECTS WITHOUT PURPOSE',
  year: '2026',
  maker: 'ABSURD GOODS MANUFACTURING UNIT',
  address: 'ZONE 04 / UNIT 117 / SOMEWHERE INDUSTRIAL',
  vat: 'EU 0000-ABSURD',
  disclaimer: 'ALL PRODUCTS ARE FICTIONAL. ALL TRANSACTIONS ARE THEORETICAL.',
} as const

export const PRODUCTS: Record<ProductId, ProductSpec> = {
  '001': {
    id: '001',
    name: 'SUNDAY',
    price: 19,
    tagline: '24 HOURS. ZERO OBLIGATIONS.',
    material: 'ROYAL BLUE MATTE ALUMINIUM CAN',
    shelf: 0,
    slot: 0,
    spec: {
      capacity: '1440 MIN / 0 CAL',
      batch: 'LOT 001-24H',
      origin: 'IMPORTED FROM A BETTER WEEK',
      weight: '0.00 KG — WEIGHTLESS',
      warning: 'DO NOT CONSUME BEFORE MONDAY',
    },
    campaign: { bg: '#E8E6DF', ink: '#101010', accent: '#2345F5' },
    description: [
      'A single measured portion of unstructured time, sealed under pressure and chilled to ambient indifference.',
      'Once opened, the contents evaporate at exactly the rate you were going to waste them anyway.',
    ],
    posterLines: ['SEALED SINCE 2026', 'NO APPOINTMENTS INSIDE', 'RETURNS ACCEPTED ONLY AS REGRET'],
  },
  '002': {
    id: '002',
    name: 'LIQUID LUCK',
    price: 88,
    tagline: 'RESULTS MAY VARY.',
    material: 'ACID GREEN TRANSPARENT PERFUME FLACON',
    shelf: 0,
    slot: 1,
    spec: {
      capacity: '50 ML / 1.7 FL OZ',
      batch: 'LOT 002-MAYBE',
      origin: 'BOTTLED UNDER A LADDER',
      weight: '184 G UNCERTAIN',
      warning: 'EFFECTIVENESS NOT STATISTICALLY SIGNIFICANT',
    },
    campaign: { bg: '#D5FF00', ink: '#101010', accent: '#101010' },
    description: [
      'Distilled from four-leaf clovers, unopened fortune cookies and one unusually confident coin toss.',
      'Apply to the pulse points before any decision you cannot defend afterward.',
    ],
    posterLines: ['FLAMMABLE WHEN HOPEFUL', 'SHAKE BEFORE BELIEVING', 'NOT TESTED ON WINNERS'],
  },
  '003': {
    id: '003',
    name: 'LUNAR AIR',
    price: 120,
    tagline: 'IMPORTED FROM NOWHERE.',
    material: 'CHROME SILVER VACUUM CYLINDER',
    shelf: 0,
    slot: 2,
    spec: {
      capacity: '1.2 L / VACUUM SEALED',
      batch: 'LOT 003-DARK SIDE',
      origin: 'COLLECTED AT 02:14 LOCAL ORBITAL TIME',
      weight: '0.00 KG — SUSPENDED',
      warning: 'DO NOT INHALE IN THE PRESENCE OF GRAVITY',
    },
    campaign: { bg: '#101010', ink: '#E8E6DF', accent: '#B9BEC5' },
    description: [
      'Bottled on the far side of a body that has never had weather. Contains no allergens, no oxygen and no memories.',
      'Rated for one deep, entirely unremarkable breath.',
    ],
    posterLines: ['PRESSURE: NOSTALGIC', 'HANDLE WITH DISTANCE', 'SHIPS IN 384,400 KM'],
  },
  '004': {
    id: '004',
    name: 'EXPIRED IDEAS',
    price: 9,
    tagline: 'BEST BEFORE YESTERDAY.',
    material: 'DECONSTRUCTED BLACK & WHITE PAPER CARTON',
    shelf: 1,
    slot: 0,
    spec: {
      capacity: '12 UNITS / PARTIALLY USED',
      batch: 'LOT 004-2AM',
      origin: 'RECOVERED FROM A NOTEBOOK, 2019',
      weight: '90 G OF POTENTIAL',
      warning: 'CONTENTS MAY RESEMBLE YOUR OWN',
    },
    campaign: { bg: '#D9D6CC', ink: '#101010', accent: '#2345F5' },
    description: [
      'A clearance carton of thoughts that arrived four minutes too late, folded flat and shipped in bulk.',
      'Every unit is pre-owned. Some are still warm. None are returnable to the person who had them.',
    ],
    posterLines: ['DO NOT REFRIGERATE', 'SMELLS FAINTLY OF 3AM', 'RECYCLABLE, UNLIKE THE REGRET'],
  },
  '005': {
    id: '005',
    name: 'UNDREAMED',
    price: 66,
    tagline: 'DO NOT OPEN WHILE AWAKE.',
    material: 'TRANSLUCENT FROSTED CAPSULE',
    shelf: 1,
    slot: 1,
    spec: {
      capacity: '1 DOSE / SUBLINGUAL',
      batch: 'LOT 005-REM',
      origin: 'FORMULATED BETWEEN 03:00 AND 04:00',
      weight: '2.4 G SUSPENDED',
      warning: 'CAUTION: CONTENTS HAVE NOT HAPPENED YET',
    },
    campaign: { bg: '#2345F5', ink: '#E8E6DF', accent: '#D5FF00' },
    description: [
      'A slow-release capsule of the dream you were scheduled to have on a night you do not remember.',
      'Frosted to conceal the shape of it. The shape is the point and the point is withheld.',
    ],
    posterLines: ['SWALLOW BEFORE SLEEP', 'NO REFILLS ON SUBCONSCIOUS', 'STORE AWAY FROM MORNING'],
  },
  '006': {
    id: '006',
    name: 'SYNTHETIC INTUITION',
    price: 45,
    tagline: 'TRUST YOUR ARTIFICIAL INSTINCT.',
    material: 'SILVER PHARMACEUTICAL FOIL BLISTER',
    shelf: 1,
    slot: 2,
    spec: {
      capacity: '8 TABLETS / PLACEBO GRADE',
      batch: 'LOT 006-GUT',
      origin: 'MANUFACTURED BY FEELING, NOT EVIDENCE',
      weight: '36 G CONFIDENT',
      warning: 'MAY CAUSE UNFOUNDED CERTAINTY',
    },
    campaign: { bg: '#B9BEC5', ink: '#101010', accent: '#2345F5' },
    description: [
      'Eight individually sealed hunches, pharmaceutical grade and entirely unverified.',
      'Take one before entering any room. The dosage curve peaks exactly at the moment you speak first.',
    ],
    posterLines: ['NO PRESCRIPTION REQUIRED', 'DOUBLE BLIND, DOUBLE SURE', 'KEEP OUT OF REACH OF REASON'],
  },
  '007': {
    id: '007',
    name: 'NOTHING',
    price: 999,
    tagline: 'CONTAINS ABSOLUTELY NOTHING.',
    material: 'MINIMAL PURE WHITE RIGID GIFT BOX',
    shelf: 2,
    slot: 0,
    spec: {
      capacity: '0.00 L / EXACTLY ZERO',
      batch: 'LOT 007-Ø',
      origin: 'ASSEMBLED IN AN EMPTY ROOM',
      weight: '0 G — CERTIFIED',
      warning: 'DO NOT EXPECT ANYTHING',
    },
    campaign: { bg: '#F2F0EA', ink: '#101010', accent: '#101010' },
    description: [
      'The flagship. An archival rigid box, hand-finished, containing a quantity of nothing measured to four decimal places.',
      'The most expensive object we sell is the one that is not there.',
    ],
    posterLines: ['CERTIFICATE OF ABSENCE INCLUDED', 'VOLUME: 0.00 L', 'SELLS OUT EVERY SEASON'],
  },
  '008': {
    id: '008',
    name: 'UNSEEN COLOR',
    price: 77,
    tagline: 'VISIBLE TO NOBODY.',
    material: 'HOLOGRAPHIC LASER-CUT GLASS VESSEL',
    shelf: 2,
    slot: 1,
    spec: {
      capacity: '30 ML / NON-SPECTRAL',
      batch: 'LOT 008-ñ',
      origin: 'TINTED UNDER A CLOSED EYELID',
      weight: '210 G APPARENT',
      warning: 'COLOUR MAY NOT SURVIVE EXPOSURE TO HUMANS',
    },
    campaign: { bg: '#0A0A12', ink: '#E8E6DF', accent: '#D5FF00' },
    description: [
      'A pigment that falls between two wavelengths with no name and no use. Visible only in the moment before you describe it.',
      'Holographic vessel, dichroic coating, zero witnesses.',
    ],
    posterLines: ['COLOUR INDEX: UNDEFINED', 'IRIDESCENT IN DARKNESS', 'NO SWATCHES AVAILABLE'],
  },
  '009': {
    id: '009',
    name: 'FEELING PRESERVATIVE',
    price: 39,
    tagline: 'KEEP AWAY FROM REALITY.',
    material: 'DARK RED LABORATORY REAGENT BOTTLE',
    shelf: 2,
    slot: 2,
    spec: {
      capacity: '250 ML / SENSITIVE',
      batch: 'LOT 009-BITTER',
      origin: 'CULTURED IN A SEALED CONTAINER',
      weight: '410 G PRESSURE-BUILT',
      warning: 'CORROSIVE TO CASUAL OPTIMISM',
    },
    campaign: { bg: '#3A1418', ink: '#E8E6DF', accent: '#D5FF00' },
    description: [
      'A stabiliser for emotions past their intended date. One capful suspends a feeling indefinitely, sealed and legible.',
      'Handle with gloves. Do not store near photographs.',
    ],
    posterLines: ['SHELF LIFE: INDEFINITE', 'UNSTABLE WHEN DISCUSSED', 'HARMFUL IF RELEASED'],
  },
}

export const PRODUCTS_ORDERED: ProductSpec[] = [
  PRODUCTS['001'], PRODUCTS['002'], PRODUCTS['003'],
  PRODUCTS['004'], PRODUCTS['005'], PRODUCTS['006'],
  PRODUCTS['007'], PRODUCTS['008'], PRODUCTS['009'],
]

export const getProduct = (id: ProductId): ProductSpec => PRODUCTS[id]

export const euro = (n: number): string =>
  '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })

export const euroPrecise = (n: number): string => '€' + n.toFixed(2)
