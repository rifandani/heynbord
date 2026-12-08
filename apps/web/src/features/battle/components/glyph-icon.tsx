import type { CSSProperties } from "react";

import type { Glyph } from "@/features/battle/glyphs";
import { FILLED_GLYPHS, GLYPHS } from "@/features/battle/glyphs";

/** Painted vector art shared by Damage Type, Race, Class and Unit stat symbols. */
const GLYPH_ART: Partial<Record<Glyph, string>> = {
  heart: "/stat/hp.svg",
  speed: "/stat/speed.svg",
  range: "/stat/range.svg",
  sword: "/damage/physical.svg",
  flame: "/damage/fire.svg",
  snow: "/damage/frost.svg",
  sun: "/damage/holy.svg",
  bolt: "/damage/lightning.svg",
  crown: "/race/human.svg",
  tusks: "/race/orc.svg",
  cog: "/race/goblin.svg",
  slashes: "/race/feral.svg",
  leaf: "/race/elf.svg",
  skull: "/race/undead.svg",
  warhelm: "/class/warrior.svg",
  bow: "/class/ranger.svg",
  hat: "/class/mage.svg",
  wand: "/class/priest.svg",
};

const glyphRole = (label: string | undefined) => (label ? "img" : undefined);

const glyphHidden = (label: string | undefined) => (label ? undefined : true);

const glyphStroke = (glyph: Glyph) =>
  FILLED_GLYPHS.has(glyph) ? "none" : "currentColor";

const glyphStrokeWidth = (glyph: Glyph) => (FILLED_GLYPHS.has(glyph) ? 0 : 6);

/** Shared icon art, with a flat glyph fallback. Decorative unless labelled. */
export const GlyphIcon = ({
  glyph,
  className,
  label,
  style,
}: {
  readonly glyph: Glyph;
  readonly className?: string;
  readonly label?: string;
  readonly style?: CSSProperties;
}) => {
  const art = GLYPH_ART[glyph];
  if (art) {
    return (
      <img
        src={art}
        alt={label ?? ""}
        aria-hidden={glyphHidden(label)}
        className={className}
        style={style}
        width={128}
        height={128}
        draggable={false}
      />
    );
  }
  return (
    <svg
      viewBox="-54 -54 108 108"
      className={className}
      style={style}
      role={glyphRole(label)}
      aria-label={label}
      aria-hidden={glyphHidden(label)}
    >
      <path
        d={GLYPHS[glyph]}
        fill="currentColor"
        fillRule="evenodd"
        stroke={glyphStroke(glyph)}
        strokeWidth={glyphStrokeWidth(glyph)}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
};
