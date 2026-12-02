// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** A 24-bit colour, independent of any UI framework. */
export class RgbColor {
  constructor(
    readonly r: number,
    readonly g: number,
    readonly b: number,
  ) {}

  equals(other: RgbColor): boolean {
    return this.r === other.r && this.g === other.g && this.b === other.b;
  }

  toString(): string {
    return '#' + hex(this.r) + hex(this.g) + hex(this.b);
  }
}

function hex(channel: number): string {
  return Math.max(0, Math.min(255, Math.round(channel))).toString(16).toUpperCase().padStart(2, '0');
}

/**
 * WCAG 2.x contrast maths, used to keep the readout legible against whatever theme the user has
 * selected.
 */
export const Contrast = {
  /** WCAG 2.1 minimum contrast for non-text graphics. */
  minimumGraphicRatio: 3.0,

  ratio(foreground: string | RgbColor, background: string | RgbColor): number {
    const fg = typeof foreground === 'string' ? parseOrThrow(foreground) : foreground;
    const bg = typeof background === 'string' ? parseOrThrow(background) : background;

    const lighter = Math.max(relativeLuminance(fg), relativeLuminance(bg));
    const darker = Math.min(relativeLuminance(fg), relativeLuminance(bg));
    return (lighter + 0.05) / (darker + 0.05);
  },

  isDistinguishable(foreground: string | null, background: string | null): boolean {
    const fg = tryParse(foreground);
    const bg = tryParse(background);
    return fg !== null && bg !== null && this.ratio(fg, bg) >= this.minimumGraphicRatio;
  },

  /**
   * Returns `foreground` unchanged when it already contrasts with `background`; otherwise
   * lightens or darkens it until it does, falling back to pure white or black.
   */
  ensureDistinguishable(foreground: string | null, background: string | null): RgbColor {
    const color = tryParse(foreground);
    if (color === null) {
      return new RgbColor(255, 255, 255);
    }

    const backdrop = tryParse(background);
    if (backdrop === null || this.ratio(color, backdrop) >= this.minimumGraphicRatio) {
      return color;
    }

    for (const adjust of [lighten, darken]) {
      for (let amount = 0.05; amount <= 1.0001; amount += 0.05) {
        const candidate = adjust(color, amount);
        if (this.ratio(candidate, backdrop) >= this.minimumGraphicRatio) {
          return candidate;
        }
      }
    }

    const white = new RgbColor(255, 255, 255);
    const black = new RgbColor(0, 0, 0);
    return this.ratio(white, backdrop) >= this.ratio(black, backdrop) ? white : black;
  },

  tryParse,
};

export function tryParse(text: string | null | undefined): RgbColor | null {
  if (typeof text !== 'string') {
    return null;
  }

  const trimmed = text.trim();
  if (trimmed.length !== 7 || trimmed[0] !== '#') {
    return null;
  }

  const r = parseByte(trimmed, 1);
  const g = parseByte(trimmed, 3);
  const b = parseByte(trimmed, 5);
  if (r === null || g === null || b === null) {
    return null;
  }

  return new RgbColor(r, g, b);
}

function parseOrThrow(text: string): RgbColor {
  const parsed = tryParse(text);
  if (parsed === null) {
    throw new TypeError('Colours must be #RRGGBB strings.');
  }
  return parsed;
}

function parseByte(text: string, start: number): number | null {
  const slice = text.slice(start, start + 2);
  if (!/^[0-9a-fA-F]{2}$/.test(slice)) {
    return null;
  }
  return parseInt(slice, 16);
}

function lighten(color: RgbColor, amount: number): RgbColor {
  return new RgbColor(
    color.r + (255 - color.r) * amount,
    color.g + (255 - color.g) * amount,
    color.b + (255 - color.b) * amount,
  );
}

function darken(color: RgbColor, amount: number): RgbColor {
  return new RgbColor(color.r * (1 - amount), color.g * (1 - amount), color.b * (1 - amount));
}

function relativeLuminance(color: RgbColor): number {
  return 0.2126 * linearize(color.r) + 0.7152 * linearize(color.g) + 0.0722 * linearize(color.b);
}

function linearize(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

/**
 * Picks the first theme accent colour that is legible against the given background, so the
 * progress bar stays visible in every theme.
 */
export function chooseAccent(
  candidates: readonly (string | null)[] | null,
  background: string | null,
): RgbColor | null {
  if (candidates === null) {
    return null;
  }

  let firstParsed: RgbColor | null = null;
  for (const candidate of candidates) {
    const color = tryParse(candidate);
    if (color === null) {
      continue;
    }

    firstParsed ??= color;

    if (background === null || Contrast.isDistinguishable(candidate, background)) {
      return color;
    }
  }

  return firstParsed !== null
    ? Contrast.ensureDistinguishable(firstParsed.toString(), background)
    : null;
}
