// Original minimalist paper-strip music box icon generator for music-strip.
// Draws a warm walnut ground, cream perforated paper strip, brass comb bar, and 5 punched melody holes.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function blend(bg, fg, a) {
  const inv = 1 - a;
  return [
    Math.round(bg[0] * inv + fg[0] * a),
    Math.round(bg[1] * inv + fg[1] * a),
    Math.round(bg[2] * inv + fg[2] * a)
  ];
}

function roundedRectDist(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

const WALNUT = [0x3b, 0x32, 0x28];
const PAPER = [0xf5, 0xf0, 0xe5];
const PAPER_LINE = [0xe0, 0xd8, 0xc7];
const BRASS = [0xc2, 0x99, 0x51];
const BRASS_HI = [0xdc, 0xb9, 0x74];
const HOLE = [0x35, 0x2c, 0x22];

// 5 clean ascending music-box melody punches (u, v relative to icon [0..1])
const HOLES = [
  [0.37, 0.58],
  [0.49, 0.49],
  [0.61, 0.41],
  [0.73, 0.46],
  [0.84, 0.36]
];
const SPROCKETS = [0.33, 0.45, 0.57, 0.69, 0.81];

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const aa = 1 / n;
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const v = (y + 0.5) / n;
      let col = WALNUT;

      // Subtle warm vignette inside outer frame
      const rad = Math.hypot(u - 0.5, v - 0.5);
      col = blend(col, [0x2a, 0x23, 0x1b], Math.min(0.32, Math.max(0, (rad - 0.3) * 0.8)));

      // Horizontal cream paper strip spanning cleanly across the middle
      const stripD = roundedRectDist(u, v, 0.5, 0.5, 0.44, 0.25, 0.035);
      if (stripD < aa) {
        const a = Math.max(0, Math.min(1, 0.5 - stripD / aa));
        col = blend(col, PAPER, a);
      }

      // Subtle staff lines across paper strip
      if (stripD < -0.01 && u > 0.26) {
        for (const lv of [0.36, 0.43, 0.50, 0.57, 0.64]) {
          const ld = Math.abs(v - lv);
          if (ld < 0.004) {
            col = blend(col, PAPER_LINE, 0.65);
          }
        }
      }

      // Top & bottom sprocket holes
      for (const su of SPROCKETS) {
        for (const sv of [0.295, 0.705]) {
          const d = Math.hypot(u - su, v - sv) - 0.016;
          if (d < aa) col = blend(col, WALNUT, Math.max(0, Math.min(1, 0.5 - d / aa)));
        }
      }

      // Left brass reading comb bar
      const combD = roundedRectDist(u, v, 0.23, 0.5, 0.022, 0.28, 0.012);
      if (combD < aa) {
        const a = Math.max(0, Math.min(1, 0.5 - combD / aa));
        const combCol = u < 0.228 ? BRASS_HI : BRASS;
        col = blend(col, combCol, a);
      }

      // Punched melody holes
      for (const [hu, hv] of HOLES) {
        const d = Math.hypot(u - hu, v - hv) - 0.036;
        if (d < aa) {
          col = blend(col, HOLE, Math.max(0, Math.min(1, 0.5 - d / aa)));
        } else if (d < 0.01) {
          col = blend(col, BRASS, 0.35 * (1 - d / 0.01));
        }
      }

      const off = y * (n * 3 + 1) + 1 + x * 3;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
