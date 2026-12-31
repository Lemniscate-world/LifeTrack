// src/vedic.ts
// Vedic (sidereal) transits counted from the natal Moon — Chandra Rashi /
// gochara. Pure, offline, deterministic; ephemerides come from astronomy-engine
// through `astrology.ts`.
//
// Notes:
//   - Zodiac is sidereal, Lahiri ayanamsa (linear approximation: ~0.01° error
//     over a century around J2000 — plenty for sign/house boundaries, and the
//     UI says so).
//   - Houses are whole-sign houses counted from the natal Moon sign
//     (Chandra lagna): same sign as the Moon = house 1, next sign = house 2, …
//   - Navagraha only: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu
//     and Ketu (Rahu = mean north node, Ketu = opposite point).
//   - Favorable gochara houses follow the classical transit table from the
//     Moon (Phaladeepika / standard parashari gochara).

import {
  planetLongitude,
  isRetrograde,
  getTransitBody,
  type TransitBodyId,
} from './astrology';

const DAY_MS = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const TROPICAL_YEAR_DAYS = 365.2425;
/** Lahiri ayanamsa at J2000 (2000-01-01 12:00 TT), degrees. */
export const LAHIRI_J2000_DEG = 23.853;
/** General precession in longitude, arcseconds per year. */
const PRECESSION_ARCSEC_PER_YEAR = 50.29;

function normalize360(lon: number): number {
  return ((lon % 360) + 360) % 360;
}

/** Lahiri ayanamsa (degrees) at a date. Linear approximation around J2000. */
export function lahiriAyanamsa(date: Date): number {
  const years = (date.getTime() - J2000_MS) / (TROPICAL_YEAR_DAYS * DAY_MS);
  return LAHIRI_J2000_DEG + years * (PRECESSION_ARCSEC_PER_YEAR / 3600);
}

/** Tropical ecliptic longitude → sidereal (Vedic) longitude. */
export function toVedicLongitude(tropicalLon: number, date: Date): number {
  return normalize360(tropicalLon - lahiriAyanamsa(date));
}

export interface VedicSignInfo {
  index: number;
  /** Sanskrit name (Rashi). */
  name: string;
  /** Western equivalent, for orientation. */
  western: string;
  emoji: string;
}

export const VEDIC_SIGNS: VedicSignInfo[] = [
  { index: 0, name: 'Mesha', western: 'Bélier', emoji: '♈' },
  { index: 1, name: 'Vrishabha', western: 'Taureau', emoji: '♉' },
  { index: 2, name: 'Mithuna', western: 'Gémeaux', emoji: '♊' },
  { index: 3, name: 'Karka', western: 'Cancer', emoji: '♋' },
  { index: 4, name: 'Simha', western: 'Lion', emoji: '♌' },
  { index: 5, name: 'Kanya', western: 'Vierge', emoji: '♍' },
  { index: 6, name: 'Tula', western: 'Balance', emoji: '♎' },
  { index: 7, name: 'Vrishchika', western: 'Scorpion', emoji: '♏' },
  { index: 8, name: 'Dhanu', western: 'Sagittaire', emoji: '♐' },
  { index: 9, name: 'Makara', western: 'Capricorne', emoji: '♑' },
  { index: 10, name: 'Kumbha', western: 'Verseau', emoji: '♒' },
  { index: 11, name: 'Meena', western: 'Poissons', emoji: '♓' },
];

export function vedicSignIndexOfLongitude(lon: number): number {
  return Math.floor(normalize360(lon) / 30) % 12;
}

export function vedicSignOfLongitude(lon: number): VedicSignInfo {
  return VEDIC_SIGNS[vedicSignIndexOfLongitude(lon)];
}

/** 27 nakshatras (lunar mansions), each 13°20' wide. */
export const NAKSHATRAS: string[] = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni',
  'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
];

export interface NakshatraInfo {
  index: number;
  name: string;
  /** 1..4 quarter of the nakshatra. */
  pada: number;
}

export function nakshatraOfLongitude(lon: number): NakshatraInfo {
  const norm = normalize360(lon);
  // Exact 13°20′ boundaries (40/3°) are not representable in binary floating
  // point: nudge by an epsilon so a boundary longitude belongs to the next
  // nakshatra / pada instead of rounding down.
  const exact = (norm * 27) / 360;
  const index = Math.min(26, Math.floor(exact + 1e-9));
  const pos = exact - index;
  const pada = Math.min(4, Math.floor(pos * 4 + 1e-9) + 1);
  return { index, name: NAKSHATRAS[index], pada };
}

export type VedicBodyId =
  | 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn'
  | 'rahu' | 'ketu';

export interface VedicBodyInfo {
  id: VedicBodyId;
  /** French label. */
  label: string;
  /** Sanskrit / Vedic name. */
  sanskrit: string;
  emoji: string;
  /** Underlying tropical body in `astrology.ts`. */
  transitBody: TransitBodyId;
}

export const VEDIC_BODIES: VedicBodyInfo[] = [
  { id: 'sun', label: 'Soleil', sanskrit: 'Surya', emoji: '☀️', transitBody: 'sun' },
  { id: 'moon', label: 'Lune', sanskrit: 'Chandra', emoji: '🌙', transitBody: 'moon' },
  { id: 'mars', label: 'Mars', sanskrit: 'Mangala', emoji: '♂️', transitBody: 'mars' },
  { id: 'mercury', label: 'Mercure', sanskrit: 'Budha', emoji: '☿', transitBody: 'mercury' },
  { id: 'jupiter', label: 'Jupiter', sanskrit: 'Guru', emoji: '♃', transitBody: 'jupiter' },
  { id: 'venus', label: 'Vénus', sanskrit: 'Shukra', emoji: '♀', transitBody: 'venus' },
  { id: 'saturn', label: 'Saturne', sanskrit: 'Shani', emoji: '♄', transitBody: 'saturn' },
  { id: 'rahu', label: 'Rahu', sanskrit: 'Rahu', emoji: '☊', transitBody: 'node' },
  { id: 'ketu', label: 'Ketu', sanskrit: 'Ketu', emoji: '☋', transitBody: 'node' },
];

const VEDIC_BODY_BY_ID = new Map(VEDIC_BODIES.map((b) => [b.id, b]));

export function getVedicBody(id: VedicBodyId): VedicBodyInfo {
  return VEDIC_BODY_BY_ID.get(id)!;
}

/** Sidereal (Vedic) ecliptic longitude of a graha at a date (0-360°). */
export function vedicBodyLongitude(id: VedicBodyId, date: Date): number {
  const info = getVedicBody(id);
  let lon = planetLongitude(info.transitBody, date);
  if (id === 'ketu') lon = normalize360(lon + 180);
  return toVedicLongitude(lon, date);
}

/** Classical gochara favorable houses counted from the natal Moon. */
const FAVORABLE_HOUSES: Record<VedicBodyId, number[]> = {
  sun: [3, 6, 10, 11],
  moon: [1, 3, 6, 7, 10, 11],
  mars: [3, 6, 11],
  mercury: [2, 4, 6, 8, 10, 11],
  jupiter: [2, 5, 7, 9, 11],
  venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  saturn: [3, 6, 11],
  rahu: [3, 6, 10, 11],
  ketu: [3, 6, 10, 11],
};

/** Whole-sign house (1-12) of a transit sign, counted from the natal Moon sign. */
export function houseFromMoon(transitSignIndex: number, natalMoonSignIndex: number): number {
  return ((transitSignIndex - natalMoonSignIndex + 12) % 12) + 1;
}

export function isFavorableGochara(id: VedicBodyId, houseFromNatalMoon: number): boolean {
  return FAVORABLE_HOUSES[id].includes(houseFromNatalMoon);
}

export interface NatalMoonInfo {
  /** Tropical longitude at birth (for reference). */
  tropicalLongitude: number;
  /** Sidereal longitude (Lahiri). */
  longitude: number;
  sign: VedicSignInfo;
  /** Degrees inside the sign, 0-30. */
  degreeInSign: number;
  nakshatra: NakshatraInfo;
  ayanamsa: number;
}

/** Natal Moon (Chandra) in the sidereal zodiac. Place is not needed. */
export function natalMoonInfo(birthDate: Date): NatalMoonInfo {
  const tropicalLongitude = planetLongitude('moon', birthDate);
  const ayanamsa = lahiriAyanamsa(birthDate);
  const longitude = normalize360(tropicalLongitude - ayanamsa);
  const sign = vedicSignOfLongitude(longitude);
  return {
    tropicalLongitude,
    longitude,
    sign,
    degreeInSign: longitude - sign.index * 30,
    nakshatra: nakshatraOfLongitude(longitude),
    ayanamsa,
  };
}

export type SadeSatiPhase = 'none' | 'rising' | 'peak' | 'setting';

/**
 * Sade Sati = Saturn transiting the 12th, 1st or 2nd sign from the natal Moon.
 * `rising` = 12th (first phase), `peak` = 1st (Saturn over the Moon sign),
 * `setting` = 2nd (third phase).
 */
export function sadeSatiPhase(natalMoonSignIndex: number, saturnSignIndex: number): SadeSatiPhase {
  const house = houseFromMoon(saturnSignIndex, natalMoonSignIndex);
  if (house === 12) return 'rising';
  if (house === 1) return 'peak';
  if (house === 2) return 'setting';
  return 'none';
}

export interface VedicIngress {
  date: Date;
  fromSign: VedicSignInfo;
  toSign: VedicSignInfo;
}

function bisectMs(f: (ms: number) => number, lo: number, hi: number, iter = 45): number {
  let a = lo;
  let b = hi;
  let fa = f(a);
  for (let i = 0; i < iter; i++) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fa) === Math.sign(fm)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
    }
  }
  return (a + b) / 2;
}

/**
 * Next moment when a graha changes sidereal sign (retrograde re-entries
 * included — the first sign change after `fromDate`).
 */
export function nextVedicSignChange(id: VedicBodyId, fromDate: Date): VedicIngress | null {
  const body = getVedicBody(id);
  const transit = getTransitBody(body.transitBody);
  const startMs = fromDate.getTime();
  const fromIndex = vedicSignIndexOfLongitude(vedicBodyLongitude(id, fromDate));
  // Step must never cross a whole sign: stepDays * maxDailyMotion < 30°.
  const stepDays = Math.max(0.25, Math.min(12 / transit.maxDailyMotion, 5));
  const stepMs = stepDays * DAY_MS;
  const horizonDays = Math.min(
    transit.maxHorizonDays,
    Math.max(35, transit.typicalSignDays * 1.5 + 30),
  );
  const endMs = startMs + horizonDays * DAY_MS;

  let prevMs = startMs;
  let prevIndex = fromIndex;
  for (let ms = startMs + stepMs; ms <= endMs; ms += stepMs) {
    const idx = vedicSignIndexOfLongitude(vedicBodyLongitude(id, new Date(ms)));
    if (idx !== prevIndex) {
      const crossing = bisectMs(
        (t) => (vedicSignIndexOfLongitude(vedicBodyLongitude(id, new Date(t))) === prevIndex ? 1 : -1),
        prevMs,
        ms,
      );
      return {
        date: new Date(crossing),
        fromSign: VEDIC_SIGNS[prevIndex],
        toSign: VEDIC_SIGNS[vedicSignIndexOfLongitude(vedicBodyLongitude(id, new Date(crossing)))],
      };
    }
    prevMs = ms;
    prevIndex = idx;
  }
  return null;
}

export interface VedicTransitRow {
  body: VedicBodyInfo;
  /** Sidereal longitude, 0-360°. */
  longitude: number;
  sign: VedicSignInfo;
  degreeInSign: number;
  /** Whole-sign house counted from the natal Moon (1-12). */
  houseFromMoon: number;
  retrograde: boolean;
  favorable: boolean;
  nextChange: VedicIngress | null;
}

/** Current Vedic transits (gochara) of the nine grahas, from the natal Moon. */
export function vedicTransitsFromMoon(natalMoonSignIndex: number, date: Date): VedicTransitRow[] {
  return VEDIC_BODIES.map((body) => {
    const longitude = vedicBodyLongitude(body.id, date);
    const signIndex = vedicSignIndexOfLongitude(longitude);
    const sign = VEDIC_SIGNS[signIndex];
    const house = houseFromMoon(signIndex, natalMoonSignIndex);
    return {
      body,
      longitude,
      sign,
      degreeInSign: longitude - signIndex * 30,
      houseFromMoon: house,
      retrograde: isRetrograde(body.transitBody, date),
      favorable: isFavorableGochara(body.id, house),
      nextChange: nextVedicSignChange(body.id, date),
    };
  });
}

/** Parse stored birth date/time (local time, same convention as the natal chart). */
export function birthDateFromPreferences(birthDate: string, birthTime?: string): Date | null {
  if (!birthDate) return null;
  const date = new Date(`${birthDate}T${birthTime || '12:00'}:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Format degrees as `12°34′` for display. */
export function formatVedicDegree(deg: number): string {
  const d = Math.floor(deg);
  const m = Math.round((deg - d) * 60);
  if (m === 60) return `${d + 1}°00′`;
  return `${d}°${String(m).padStart(2, '0')}′`;
}
