// src/test/vedic.test.ts
// Vedic (sidereal, Lahiri ayanamsa) transits counted from the natal Moon —
// Chandra Rashi / gochara. References: March equinox 2026 Sun tropical ~0°,
// so sidereal Pisces (~335.8°); Lahiri ayanamsa ~23.853° at J2000, ~24.22° in 2026.
import { describe, it, expect } from 'vitest';
import { planetLongitude } from '../astrology';
import {
  VEDIC_BODIES,
  VEDIC_SIGNS,
  LAHIRI_J2000_DEG,
  lahiriAyanamsa,
  toVedicLongitude,
  vedicBodyLongitude,
  houseFromMoon,
  isFavorableGochara,
  natalMoonInfo,
  sadeSatiPhase,
  nextVedicSignChange,
  vedicTransitsFromMoon,
  birthDateFromPreferences,
  formatVedicDegree,
  vedicSignIndexOfLongitude,
  nakshatraOfLongitude,
  NAKSHATRAS,
} from '../vedic';

const EQUINOX = new Date('2026-03-20T14:46:00Z');
const J2000 = new Date(Date.UTC(2000, 0, 1, 12, 0, 0));

describe('vedic.lahiriAyanamsa', () => {
  it('is ~23.853° at J2000 and ~24.22° in 2026 (+50.29"/yr)', () => {
    expect(lahiriAyanamsa(J2000)).toBeCloseTo(LAHIRI_J2000_DEG, 6);
    const a2026 = lahiriAyanamsa(EQUINOX);
    expect(a2026).toBeGreaterThan(24.1);
    expect(a2026).toBeLessThan(24.3);
    // One century later: +1.397°.
    const a2100 = lahiriAyanamsa(new Date(Date.UTC(2100, 0, 1, 12, 0, 0)));
    expect(a2100 - LAHIRI_J2000_DEG).toBeCloseTo(1.397, 2);
  });

  it('toVedicLongitude subtracts the ayanamsa and wraps into 0-360', () => {
    const a = lahiriAyanamsa(EQUINOX);
    expect(toVedicLongitude(100, EQUINOX)).toBeCloseTo(100 - a, 9);
    expect(toVedicLongitude(5, EQUINOX)).toBeCloseTo(365 - a, 9);
    expect(toVedicLongitude(360, EQUINOX)).toBeCloseTo(360 - a, 9);
  });
});

describe('vedic signs and nakshatras', () => {
  it('exposes 12 Rashis starting with Mesha (Aries)', () => {
    expect(VEDIC_SIGNS).toHaveLength(12);
    expect(VEDIC_SIGNS[0].name).toBe('Mesha');
    expect(VEDIC_SIGNS[11].name).toBe('Meena');
    expect(vedicSignIndexOfLongitude(0)).toBe(0);
    expect(vedicSignIndexOfLongitude(359.9)).toBe(11);
    expect(vedicSignIndexOfLongitude(-1)).toBe(11);
  });

  it('has 27 nakshatras of 13°20′ with four padas each', () => {
    expect(NAKSHATRAS).toHaveLength(27);
    expect(nakshatraOfLongitude(0)).toEqual({ index: 0, name: 'Ashwini', pada: 1 });
    // 13°20′ exactly starts Bharani.
    expect(nakshatraOfLongitude(40 / 3).name).toBe('Bharani');
    expect(nakshatraOfLongitude(40 / 3).pada).toBe(1);
    // Last quarter of Ashwini = pada 4.
    const last = nakshatraOfLongitude(13.2);
    expect(last.name).toBe('Ashwini');
    expect(last.pada).toBe(4);
    // Revati at the very end.
    expect(nakshatraOfLongitude(359.9).name).toBe('Revati');
    expect(nakshatraOfLongitude(359.9).index).toBe(26);
  });

  it('formats degrees as d°mm′', () => {
    expect(formatVedicDegree(0)).toBe('0°00′');
    expect(formatVedicDegree(12.5)).toBe('12°30′');
    expect(formatVedicDegree(29.999)).toBe('30°00′');
    expect(formatVedicDegree(5.0167)).toBe('5°01′');
  });
});

describe('vedic body longitudes', () => {
  it('Sun is sidereal Pisces (~335.8°) at the March 2026 equinox', () => {
    const trop = planetLongitude('sun', EQUINOX);
    const sid = vedicBodyLongitude('sun', EQUINOX);
    expect(sid).toBeCloseTo((trop - lahiriAyanamsa(EQUINOX) + 360) % 360, 9);
    expect(sid).toBeGreaterThan(330);
    expect(sid).toBeLessThan(345);
    expect(vedicSignIndexOfLongitude(sid)).toBe(11); // Meena
  });

  it('covers the nine grahas', () => {
    expect(VEDIC_BODIES.map((b) => b.id)).toEqual([
      'sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu',
    ]);
  });

  it('Ketu is exactly opposite Rahu', () => {
    const rahu = vedicBodyLongitude('rahu', EQUINOX);
    const ketu = vedicBodyLongitude('ketu', EQUINOX);
    expect(ketu).toBeCloseTo((rahu + 180) % 360, 9);
  });
});

describe('vedic houses from the natal Moon', () => {
  it('counts whole-sign houses from the Moon sign (same = 1, next = 2, prev = 12)', () => {
    expect(houseFromMoon(4, 4)).toBe(1);
    expect(houseFromMoon(5, 4)).toBe(2);
    expect(houseFromMoon(3, 4)).toBe(12);
    expect(houseFromMoon(0, 11)).toBe(2);
    expect(houseFromMoon(11, 0)).toBe(12);
  });

  it('flags classical favorable gochara houses', () => {
    expect(isFavorableGochara('jupiter', 2)).toBe(true);
    expect(isFavorableGochara('jupiter', 3)).toBe(false);
    expect(isFavorableGochara('saturn', 3)).toBe(true);
    expect(isFavorableGochara('saturn', 1)).toBe(false);
    expect(isFavorableGochara('sun', 11)).toBe(true);
    expect(isFavorableGochara('venus', 12)).toBe(true);
  });

  it('detects Sade Sati phases (Saturn in 12th, 1st, 2nd from the Moon)', () => {
    expect(sadeSatiPhase(4, 3)).toBe('rising');  // 12th
    expect(sadeSatiPhase(4, 4)).toBe('peak');    // 1st
    expect(sadeSatiPhase(4, 5)).toBe('setting'); // 2nd
    expect(sadeSatiPhase(4, 8)).toBe('none');
    expect(sadeSatiPhase(11, 5)).toBe('none');
    expect(sadeSatiPhase(11, 10)).toBe('rising'); // wraps across signs
  });
});

describe('natalMoonInfo', () => {
  it('computes the sidereal Moon and nakshatra from a birth date', () => {
    const d = new Date('1990-05-15T12:00:00Z');
    const info = natalMoonInfo(d);
    const ayanamsa = lahiriAyanamsa(d);
    expect(info.ayanamsa).toBeCloseTo(ayanamsa, 9);
    expect(info.tropicalLongitude).toBeCloseTo(planetLongitude('moon', d), 9);
    expect(info.longitude).toBeCloseTo((info.tropicalLongitude - ayanamsa + 360) % 360, 9);
    expect(info.sign.index).toBe(Math.floor(info.longitude / 30));
    expect(info.degreeInSign).toBeGreaterThanOrEqual(0);
    expect(info.degreeInSign).toBeLessThan(30);
    expect(info.nakshatra.index).toBeGreaterThanOrEqual(0);
    expect(info.nakshatra.index).toBeLessThan(27);
    expect(info.nakshatra.pada).toBeGreaterThanOrEqual(1);
    expect(info.nakshatra.pada).toBeLessThanOrEqual(4);
    // Deterministic.
    expect(natalMoonInfo(d)).toEqual(info);
  });

  it('birthDateFromPreferences parses stored date/time, defaults to noon', () => {
    const noon = birthDateFromPreferences('1990-05-15')!;
    expect(noon).not.toBeNull();
    expect(noon.getFullYear()).toBe(1990);
    expect(noon.getMonth()).toBe(4);
    expect(noon.getDate()).toBe(15);
    expect(noon.getHours()).toBe(12);
    const timed = birthDateFromPreferences('1990-05-15', '07:30')!;
    expect(timed.getHours()).toBe(7);
    expect(timed.getMinutes()).toBe(30);
    expect(birthDateFromPreferences('')).toBeNull();
    expect(birthDateFromPreferences('not-a-date')).toBeNull();
  });
});

describe('vedicTransitsFromMoon', () => {
  it('returns all nine grahas with sign, degree, house from the Moon and gochara', () => {
    const natalMoonSign = 3; // Karka (arbitrary natal Moon)
    const rows = vedicTransitsFromMoon(natalMoonSign, EQUINOX);
    expect(rows).toHaveLength(9);
    expect(rows.map((r) => r.body.id)).toEqual(VEDIC_BODIES.map((b) => b.id));
    for (const r of rows) {
      expect(r.longitude).toBeGreaterThanOrEqual(0);
      expect(r.longitude).toBeLessThan(360);
      expect(r.sign.index).toBe(Math.floor(r.longitude / 30));
      expect(r.degreeInSign).toBeGreaterThanOrEqual(0);
      expect(r.degreeInSign).toBeLessThan(30);
      expect(r.houseFromMoon).toBe(houseFromMoon(r.sign.index, natalMoonSign));
      expect(r.houseFromMoon).toBeGreaterThanOrEqual(1);
      expect(r.houseFromMoon).toBeLessThanOrEqual(12);
      expect(r.favorable).toBe(isFavorableGochara(r.body.id, r.houseFromMoon));
      expect(r.nextChange).not.toBeNull();
      if (r.nextChange) {
        expect(r.nextChange.fromSign.index).toBe(r.sign.index);
        expect(r.nextChange.date.getTime()).toBeGreaterThan(EQUINOX.getTime());
      }
    }
    // The nodes are always retrograde, the Sun never is.
    expect(rows.find((r) => r.body.id === 'rahu')!.retrograde).toBe(true);
    expect(rows.find((r) => r.body.id === 'ketu')!.retrograde).toBe(true);
    expect(rows.find((r) => r.body.id === 'sun')!.retrograde).toBe(false);
  });

  it('the next ingress lands exactly on the sign boundary', () => {
    const start = new Date('2026-03-20T14:46:00Z');
    const ingress = nextVedicSignChange('moon', start)!;
    expect(ingress).not.toBeNull();
    const deltaDays = (ingress.date.getTime() - start.getTime()) / 86400000;
    expect(deltaDays).toBeGreaterThan(0);
    expect(deltaDays).toBeLessThan(3); // the Moon never takes > ~2.6d in a sign
    // Just before the crossing we are still in fromSign, just after in toSign.
    const before = new Date(ingress.date.getTime() - 60000);
    const after = new Date(ingress.date.getTime() + 60000);
    expect(vedicSignIndexOfLongitude(vedicBodyLongitude('moon', before))).toBe(ingress.fromSign.index);
    expect(vedicSignIndexOfLongitude(vedicBodyLongitude('moon', after))).toBe(ingress.toSign.index);
    expect(ingress.toSign.index).not.toBe(ingress.fromSign.index);
  });
});
