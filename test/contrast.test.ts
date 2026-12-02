// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { Contrast, RgbColor, chooseAccent, tryParse } from '../src/services/contrast';

describe('Contrast.ratio', () => {
  it('is 21 for black on white', () => {
    expect(Contrast.ratio('#000000', '#FFFFFF')).toBeCloseTo(21, 6);
  });

  it('is 1 for white on white', () => {
    expect(Contrast.ratio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 6);
  });

  it('is symmetric', () => {
    expect(Contrast.ratio('#123456', '#ABCDEF')).toBeCloseTo(Contrast.ratio('#ABCDEF', '#123456'), 9);
  });

  it('accepts RgbColor values', () => {
    expect(Contrast.ratio(new RgbColor(0, 0, 0), new RgbColor(255, 255, 255))).toBeCloseTo(21, 6);
  });

  it('throws on unparseable colours', () => {
    expect(() => Contrast.ratio('nope', '#FFFFFF')).toThrow(TypeError);
    expect(() => Contrast.ratio('#FFFFFF', 'nope')).toThrow(TypeError);
  });
});

describe('tryParse', () => {
  it('validates the shape', () => {
    expect(tryParse('#000000')).not.toBeNull();
    expect(tryParse('#00000')).toBeNull();
    expect(tryParse('000000')).toBeNull();
    expect(tryParse('#GGGGGG')).toBeNull();
    expect(tryParse('')).toBeNull();
    expect(tryParse(null)).toBeNull();
  });

  it('reads each channel', () => {
    const color = tryParse('#1A2B3C');

    expect(color?.r).toBe(0x1a);
    expect(color?.g).toBe(0x2b);
    expect(color?.b).toBe(0x3c);
  });

  it('tolerates surrounding whitespace', () => {
    expect(tryParse('  #FFFFFF  ')).not.toBeNull();
  });
});

describe('Contrast.isDistinguishable', () => {
  it('is true for black on white', () => {
    expect(Contrast.isDistinguishable('#000000', '#FFFFFF')).toBe(true);
  });

  it('is false for white on white', () => {
    expect(Contrast.isDistinguishable('#FFFFFF', '#FFFFFF')).toBe(false);
  });

  it('is false for unparseable input', () => {
    expect(Contrast.isDistinguishable('bogus', '#FFFFFF')).toBe(false);
  });
});

describe('Contrast.ensureDistinguishable', () => {
  it('returns the colour unchanged when it already contrasts', () => {
    expect(Contrast.ensureDistinguishable('#000000', '#FFFFFF').equals(new RgbColor(0, 0, 0))).toBe(true);
  });

  it('lightens a colour that vanishes on white', () => {
    const result = Contrast.ensureDistinguishable('#FEFEFE', '#FFFFFF');

    expect(Contrast.ratio(result, new RgbColor(255, 255, 255))).toBeGreaterThanOrEqual(
      Contrast.minimumGraphicRatio,
    );
  });

  it('darkens a colour that vanishes on black', () => {
    const result = Contrast.ensureDistinguishable('#010101', '#000000');

    expect(Contrast.ratio(result, new RgbColor(0, 0, 0))).toBeGreaterThanOrEqual(
      Contrast.minimumGraphicRatio,
    );
  });

  it('falls back to white for an unparseable colour', () => {
    expect(Contrast.ensureDistinguishable('bogus', '#000000').equals(new RgbColor(255, 255, 255))).toBe(true);
  });

  it('returns the colour when the background is unknown', () => {
    expect(Contrast.ensureDistinguishable('#123456', 'bogus').equals(new RgbColor(0x12, 0x34, 0x56))).toBe(
      true,
    );
  });
});

describe('chooseAccent', () => {
  it('returns null for a null candidate list', () => {
    expect(chooseAccent(null, '#000000')).toBeNull();
  });

  it('picks the first distinguishable candidate', () => {
    const chosen = chooseAccent(['#FFFFFF', '#000000'], '#FFFFFF');

    expect(chosen?.equals(new RgbColor(0, 0, 0))).toBe(true);
  });

  it('skips unparseable candidates', () => {
    const chosen = chooseAccent(['bogus', '#000000'], '#FFFFFF');

    expect(chosen?.equals(new RgbColor(0, 0, 0))).toBe(true);
  });

  it('adjusts the first parseable candidate when none is distinguishable', () => {
    const chosen = chooseAccent(['#FEFEFE'], '#FFFFFF');

    expect(chosen).not.toBeNull();
    expect(Contrast.ratio(chosen as RgbColor, new RgbColor(255, 255, 255))).toBeGreaterThanOrEqual(
      Contrast.minimumGraphicRatio,
    );
  });

  it('returns null when nothing parses', () => {
    expect(chooseAccent(['bogus'], '#FFFFFF')).toBeNull();
  });
});

describe('RgbColor', () => {
  it('renders as uppercase hex', () => {
    expect(new RgbColor(0x1a, 0x2b, 0x3c).toString()).toBe('#1A2B3C');
  });

  it('clamps out-of-range channels', () => {
    expect(new RgbColor(300, -5, 128).toString()).toBe('#FF0080');
  });
});
