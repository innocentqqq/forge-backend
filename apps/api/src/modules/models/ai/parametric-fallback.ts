import type { AiDesignPart, AiDesignSpec } from '@forge/types';

function scalePart(part: AiDesignPart, sx: number, sy: number, sz: number): AiDesignPart {
  const pos: [number, number, number] = [
    part.position[0] * sx,
    part.position[1] * sy,
    part.position[2] * sz,
  ];
  const avgXY = (sx + sy) / 2;
  const avgAll = (sx + sy + sz) / 3;

  switch (part.type) {
    case 'box':
      return {
        ...part,
        width: part.width * sx,
        depth: part.depth * sy,
        height: part.height * sz,
        position: pos,
      };
    case 'wedge':
      return {
        ...part,
        width: part.width * sx,
        depth: part.depth * sy,
        height: part.height * sz,
        position: pos,
      };
    case 'cylinder':
      return {
        ...part,
        radiusBottom: part.radiusBottom * avgXY,
        radiusTop:
          part.radiusTop !== undefined ? part.radiusTop * avgXY : part.radiusBottom * avgXY,
        height: part.height * sz,
        position: pos,
      };
    case 'tube':
      return {
        ...part,
        outerRadius: part.outerRadius * avgXY,
        innerRadius: part.innerRadius * avgXY,
        height: part.height * sz,
        position: pos,
      };
    case 'sphere':
      return {
        ...part,
        radius: part.radius * avgAll,
        position: pos,
      };
    case 'torus':
      return {
        ...part,
        majorRadius: part.majorRadius * avgXY,
        minorRadius: part.minorRadius * avgAll,
        position: pos,
      };
  }
}

function parseExplicitDimensions(prompt: string): [number, number, number] | null {
  const match = /(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:mm)?/i.exec(
    prompt,
  );
  if (!match) return null;
  const w = Number(match[1]);
  const d = Number(match[2]);
  const h = Number(match[3]);
  if (w > 0 && d > 0 && h > 0) return [w, d, h];
  return null;
}

function refinePreviousSpec(prompt: string, previousSpec: AiDesignSpec): AiDesignSpec {
  const lower = prompt.toLowerCase();
  let sx = 1;
  let sy = 1;
  let sz = 1;
  const notes: string[] = [];

  if (/\b(taller|higher|elongate|longer height)\b/.test(lower)) {
    sz *= 1.3;
    notes.push('increased height by 30%');
  }
  if (/\b(shorter|lower|flatter)\b/.test(lower)) {
    sz *= 0.75;
    notes.push('reduced height by 25%');
  }
  if (/\b(wider|broader)\b/.test(lower)) {
    sx *= 1.25;
    notes.push('increased width by 25%');
  }
  if (/\b(narrower|slimmer|thinner)\b/.test(lower)) {
    sx *= 0.8;
    notes.push('reduced width by 20%');
  }
  if (/\b(deeper|longer)\b/.test(lower)) {
    sy *= 1.25;
    notes.push('increased depth by 25%');
  }
  if (/\b(bigger|larger|scale up)\b/.test(lower)) {
    sx *= 1.25;
    sy *= 1.25;
    sz *= 1.25;
    notes.push('scaled up by 25%');
  }
  if (/\b(smaller|compact|mini|scale down)\b/.test(lower)) {
    sx *= 0.8;
    sy *= 0.8;
    sz *= 0.8;
    notes.push('scaled down by 20%');
  }

  const nextParts = previousSpec.parts.map((part) => scalePart(part, sx, sy, sz));

  if (/\b(loop|keychain|ring|hook)\b/.test(lower)) {
    nextParts.push({
      type: 'torus',
      majorRadius: 8,
      minorRadius: 2.2,
      position: [0, 0, 42],
      rotation: [90, 0, 0],
    });
    notes.push('added a hanging loop');
  }
  if (/\b(base|pedestal|stand|foot)\b/.test(lower)) {
    nextParts.push({
      type: 'cylinder',
      radiusBottom: 32,
      radiusTop: 30,
      height: 6,
      segments: 32,
      position: [0, 0, 3],
    });
    notes.push('added a wider base');
  }

  return {
    name: previousSpec.name,
    summary:
      notes.length > 0
        ? `Updated ${previousSpec.name}: ${notes.join(', ')}.`
        : `Refined ${previousSpec.name} based on your request.`,
    parts: nextParts,
  };
}

/**
 * Deterministic zero-key parametric 3D designer used in mock mode or when no
 * external LLM API key is configured. Produces guaranteed watertight, grounded
 * multi-part printable solids.
 */
export function generateParametricSpec(prompt: string, previousSpec?: AiDesignSpec): AiDesignSpec {
  const lower = prompt.toLowerCase();

  if (
    previousSpec &&
    /\b(taller|shorter|wider|narrower|deeper|bigger|larger|smaller|thicker|scale|add a|make it|more)\b/.test(
      lower,
    )
  ) {
    return refinePreviousSpec(prompt, previousSpec);
  }

  const explicit = parseExplicitDimensions(prompt);
  if (explicit && !/(stand|cup|mug|vase|holder|planter|coaster|keychain|ring)/.test(lower)) {
    const [w, d, h] = explicit;
    return {
      name: `Custom Block ${Math.round(w)}x${Math.round(d)}x${Math.round(h)}mm`,
      summary: `Solid printable rectangular block sized to ${w} × ${d} × ${h} mm.`,
      parts: [{ type: 'box', width: w, depth: d, height: h, position: [0, 0, h / 2] }],
    };
  }

  if (/(phone|tablet|mobile|ipad).*(stand|holder|dock)|desk stand/.test(lower)) {
    return {
      name: 'Angled Phone Stand',
      summary:
        'Ergonomic 76 mm wide desk phone stand with a weighted flat base, angled backrest, and front lip to hold a phone securely.',
      parts: [
        // Base plate
        { type: 'box', width: 76, depth: 82, height: 6, position: [0, 0, 3] },
        // Front retaining lip
        { type: 'box', width: 76, depth: 8, height: 15, position: [0, -37, 12.5] },
        // Angled backrest wedge
        { type: 'wedge', width: 76, depth: 46, height: 84, position: [0, 16, 47] },
        // Back stability buttress
        { type: 'box', width: 28, depth: 20, height: 32, position: [0, 29, 21] },
      ],
    };
  }

  if (/(pen|pencil|brush|desk).*(holder|cup|organizer)|cup|mug|tumbler/.test(lower)) {
    const isHex = /hex|hexagon|geometric|polygon/.test(lower);
    const segments = isHex ? 6 : 32;
    const isMug = /mug/.test(lower);
    const parts: AiDesignPart[] = [
      // Solid floor
      {
        type: 'cylinder',
        radiusBottom: 38,
        radiusTop: 38,
        height: 5,
        segments,
        position: [0, 0, 2.5],
      },
      // Hollow body wall
      {
        type: 'tube',
        outerRadius: 38,
        innerRadius: 33,
        height: 92,
        segments,
        position: [0, 0, 50],
      },
    ];
    if (isMug) {
      parts.push({
        type: 'torus',
        majorRadius: 20,
        minorRadius: 5,
        position: [38, 0, 50],
        rotation: [90, 0, 0],
      });
    }
    return {
      name: isMug ? 'Printable Mug' : isHex ? 'Hexagonal Pen Holder' : 'Desk Pen Cup',
      summary: isMug
        ? 'Thick-walled mug with a rounded side handle (76 mm diameter × 96 mm tall).'
        : `${isHex ? 'Hexagonal' : 'Cylindrical'} hollow desk organizer cup with 5 mm walls and a solid base.`,
      parts,
    };
  }

  if (/(vase|planter|pot|succulent)/.test(lower)) {
    const isHex = /hex|facet|geometric|low.?poly/.test(lower);
    const segments = isHex ? 8 : 32;
    return {
      name: /planter|pot|succulent/.test(lower) ? 'Succulent Planter' : 'Modern Ribbed Vase',
      summary:
        'Tapered hollow vessel with a sturdy flat base, 4 mm printable walls, and flared collar.',
      parts: [
        {
          type: 'cylinder',
          radiusBottom: 36,
          radiusTop: 42,
          height: 8,
          segments,
          position: [0, 0, 4],
        },
        {
          type: 'tube',
          outerRadius: 42,
          innerRadius: 37,
          height: 68,
          segments,
          position: [0, 0, 41],
        },
        {
          type: 'tube',
          outerRadius: 45,
          innerRadius: 37,
          height: 10,
          segments,
          position: [0, 0, 79],
        },
      ],
    };
  }

  if (/(cable|cord|wire).*(clip|holder|organizer|comb)/.test(lower)) {
    const parts: AiDesignPart[] = [
      // Base bar
      { type: 'box', width: 88, depth: 24, height: 6, position: [0, 0, 3] },
    ];
    // 5 vertical posts creating 4 cable slots
    const xs = [-36, -18, 0, 18, 36];
    for (const x of xs) {
      parts.push({ type: 'box', width: 8, depth: 22, height: 18, position: [x, 0, 14] });
      parts.push({
        type: 'cylinder',
        radiusBottom: 5,
        radiusTop: 5,
        height: 22,
        segments: 16,
        position: [x, 0, 23],
        rotation: [90, 0, 0],
      });
    }
    return {
      name: '4-Slot Cable Organizer',
      summary:
        'Desktop 4-channel cable comb (88 × 24 × 28 mm) with rounded retaining posts to keep USB cables in place.',
      parts,
    };
  }

  if (/(coaster|trivet|saucer)/.test(lower)) {
    const isHex = /hex|hexagon/.test(lower);
    const segments = isHex ? 6 : 36;
    return {
      name: isHex ? 'Hexagonal Drink Coaster' : 'Rimmed Drink Coaster',
      summary: '94 mm wide printable drink coaster with a raised drip rim.',
      parts: [
        {
          type: 'cylinder',
          radiusBottom: 47,
          radiusTop: 47,
          height: 4,
          segments,
          position: [0, 0, 2],
        },
        {
          type: 'tube',
          outerRadius: 47,
          innerRadius: 42,
          height: 4,
          segments,
          position: [0, 0, 5.5],
        },
      ],
    };
  }

  if (/(keychain|tag|fob|charm|badge)/.test(lower)) {
    return {
      name: 'Custom Keychain Tag',
      summary:
        'Compact 64 × 28 × 5 mm keychain fob with a reinforced keyring loop and raised border.',
      parts: [
        { type: 'box', width: 52, depth: 28, height: 4.5, position: [4, 0, 2.25] },
        { type: 'box', width: 44, depth: 20, height: 1.8, position: [4, 0, 5.2] },
        { type: 'torus', majorRadius: 7.5, minorRadius: 2.2, position: [-26, 0, 2.25] },
      ],
    };
  }

  if (/(box|tray|case|container|bin|organizer|dish)/.test(lower)) {
    return {
      name: 'Desk Storage Tray',
      summary: 'Open-top 100 × 72 × 36 mm storage tray with 4 mm side walls and a flat bottom.',
      parts: [
        { type: 'box', width: 100, depth: 72, height: 4, position: [0, 0, 2] },
        { type: 'box', width: 100, depth: 4, height: 34, position: [0, -34, 20] },
        { type: 'box', width: 100, depth: 4, height: 34, position: [0, 34, 20] },
        { type: 'box', width: 4, depth: 66, height: 34, position: [-48, 0, 20] },
        { type: 'box', width: 4, depth: 66, height: 34, position: [48, 0, 20] },
      ],
    };
  }

  if (/(hook|bracket|hanger|wall mount|shelf)/.test(lower)) {
    return {
      name: 'Heavy-Duty Wall Hook',
      summary: 'Reinforced L-bracket hook with angled support rib and upturned catch.',
      parts: [
        { type: 'box', width: 26, depth: 8, height: 70, position: [0, 20, 35] },
        { type: 'box', width: 26, depth: 46, height: 8, position: [0, 0, 4] },
        { type: 'box', width: 26, depth: 8, height: 22, position: [0, -19, 14] },
        { type: 'wedge', width: 10, depth: 28, height: 32, position: [0, 3, 23] },
      ],
    };
  }

  if (/(gear|cog|wheel|pulley)/.test(lower)) {
    const parts: AiDesignPart[] = [
      {
        type: 'tube',
        outerRadius: 34,
        innerRadius: 10,
        height: 12,
        segments: 32,
        position: [0, 0, 6],
      },
    ];
    const teeth = 12;
    for (let i = 0; i < teeth; i += 1) {
      const deg = (360 * i) / teeth;
      const rad = (deg * Math.PI) / 180;
      parts.push({
        type: 'box',
        width: 10,
        depth: 8,
        height: 12,
        position: [36 * Math.cos(rad), 36 * Math.sin(rad), 6],
        rotation: [0, 0, deg],
      });
    }
    return {
      name: '12-Tooth Mechanical Gear',
      summary:
        '12-tooth spur gear (82 mm outer diameter, 20 mm bore, 12 mm thick) ready for prototyping.',
      parts,
    };
  }

  if (/(chess|pawn|trophy|figurine|statue|totem)/.test(lower)) {
    return {
      name: 'Classic Chess Pawn',
      summary:
        'Turned chess pawn figurine (40 mm base × 78 mm tall) with tiered collar and spherical finial.',
      parts: [
        {
          type: 'cylinder',
          radiusBottom: 20,
          radiusTop: 18,
          height: 8,
          segments: 28,
          position: [0, 0, 4],
        },
        {
          type: 'cylinder',
          radiusBottom: 15,
          radiusTop: 7,
          height: 40,
          segments: 28,
          position: [0, 0, 27],
        },
        {
          type: 'cylinder',
          radiusBottom: 12,
          radiusTop: 12,
          height: 5,
          segments: 28,
          position: [0, 0, 49],
        },
        { type: 'sphere', radius: 13, segments: 20, position: [0, 0, 63] },
      ],
    };
  }

  if (/(pyramid|cone|obelisk)/.test(lower)) {
    const sides = /cone/.test(lower) ? 32 : 4;
    return {
      name: sides === 4 ? 'Geometric Pyramid' : 'Solid Cone',
      summary: `Printable ${sides === 4 ? 'square-base pyramid' : 'smooth cone'} (70 mm wide × 65 mm tall).`,
      parts: [
        {
          type: 'cylinder',
          radiusBottom: 35,
          radiusTop: 0,
          height: 65,
          segments: sides,
          position: [0, 0, 32.5],
          rotation: sides === 4 ? [0, 0, 45] : undefined,
        },
      ],
    };
  }

  if (/(ring|washer|donut|torus)/.test(lower)) {
    return {
      name: 'Custom Ring',
      summary: 'Smooth torus ring (46 mm outer diameter, 10 mm cross-section).',
      parts: [{ type: 'torus', majorRadius: 18, minorRadius: 5, position: [0, 0, 5] }],
    };
  }

  // General-purpose sculptural desk display / pedestal for unrecognized prompts
  return {
    name: 'Geometric Desk Sculpture',
    summary:
      'Multi-part printable geometric model with a tiered hexagonal pedestal and crowned centerpiece. Add a free GEMINI_API_KEY on the backend to unlock full open-ended AI designs.',
    parts: [
      {
        type: 'cylinder',
        radiusBottom: 34,
        radiusTop: 30,
        height: 10,
        segments: 6,
        position: [0, 0, 5],
      },
      {
        type: 'cylinder',
        radiusBottom: 22,
        radiusTop: 14,
        height: 42,
        segments: 6,
        position: [0, 0, 30],
      },
      {
        type: 'torus',
        majorRadius: 18,
        minorRadius: 4,
        position: [0, 0, 54],
        rotation: [90, 0, 0],
      },
      { type: 'sphere', radius: 11, segments: 18, position: [0, 0, 54] },
    ],
  };
}
