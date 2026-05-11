const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
// Toolbar / manifest icons (circular red-on-black mark). Popup/options may use orb-locker-brand.png separately.
const src = path.join(root, "assets", "orb-locker-icon-source.png");
const outDir = path.join(root, "icons");
const sizes = [16, 32, 48, 128];

if (!fs.existsSync(src)) {
  console.error("Source icon not found:", src);
  process.exit(1);
}

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

function createCircleMaskBuffer(size) {
  const center = size / 2;
  const radius = center - 0.5;
  const feather = Math.max(1, size / 16);
  const inner = radius - feather * 0.5;
  const outer = radius + feather * 0.5;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - center + 0.5;
      const dy = y - center + 0.5;
      const d = Math.sqrt(dx * dx + dy * dy);
      let t = (d - inner) / (outer - inner);
      t = Math.max(0, Math.min(1, t));
      const alpha = Math.round(255 * (1 - t * t * (3 - 2 * t)));
      const i = (y * size + x) * 4;
      buf[i] = 255;
      buf[i + 1] = 255;
      buf[i + 2] = 255;
      buf[i + 3] = alpha;
    }
  }
  return buf;
}

async function main() {
  for (const size of sizes) {
    const outPath = path.join(outDir, `icon${size}.png`);
    const resized = await sharp(src)
      .resize(size, size)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const mask = createCircleMaskBuffer(size);
    const { data, info } = resized;
    const out = Buffer.alloc(size * size * 4);
    for (let i = 0; i < size * size * 4; i += 4) {
      const alpha = mask[i + 3];
      out[i] = data[i];
      out[i + 1] = data[i + 1];
      out[i + 2] = data[i + 2];
      out[i + 3] = Math.round((data[i + 3] !== undefined ? data[i + 3] : 255) * (alpha / 255));
    }

    await sharp(out, {
      raw: {
        width: info.width,
        height: info.height,
        channels: 4,
      },
    })
      .png()
      .toFile(outPath);
    console.log("Wrote", outPath);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
