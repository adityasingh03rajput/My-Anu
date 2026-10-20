/**
 * Convert all JPG images in instagram_chat_images → WebP
 * Uses sharp for fast, high-quality conversion with minimal quality loss.
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const INPUT_DIR  = path.join(__dirname, '..', 'instagram_chat_images');
const OUTPUT_DIR = path.join(__dirname, '..', 'instagram_chat_images'); // overwrite in-place (new .webp files)
const QUALITY    = 88; // WebP quality 88 = visually lossless, ~60–70% smaller file

const files = fs.readdirSync(INPUT_DIR)
  .filter(f => f.match(/\.(jpg|jpeg|png)$/i))
  .sort();

console.log(`\n🔄 Converting ${files.length} images to WebP (quality ${QUALITY})...\n`);

const startTime = Date.now();
let done = 0;
let failed = 0;

// Process in batches of 10 for speed
const BATCH = 10;

async function convertBatch(batch) {
  await Promise.all(batch.map(async (file) => {
    const inputPath  = path.join(INPUT_DIR, file);
    const outputName = file.replace(/\.(jpg|jpeg|png)$/i, '.webp');
    const outputPath = path.join(OUTPUT_DIR, outputName);

    // Skip if already converted
    if (fs.existsSync(outputPath)) {
      done++;
      return;
    }

    try {
      const info = await sharp(inputPath)
        .webp({ quality: QUALITY, effort: 4 }) // effort 4 = good compression speed balance
        .toFile(outputPath);

      done++;
      if (done % 20 === 0 || done === files.length) {
        const pct = Math.round((done / files.length) * 100);
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`  ✅ ${done}/${files.length} (${pct}%) — ${elapsed}s elapsed`);
      }
    } catch (err) {
      failed++;
      console.error(`  ❌ Failed: ${file} →`, err.message);
    }
  }));
}

async function run() {
  for (let i = 0; i < files.length; i += BATCH) {
    await convertBatch(files.slice(i, i + BATCH));
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n🎉 Done! ${done - failed} converted, ${failed} failed — ${elapsed}s total`);

  // Print size savings
  let jpgTotal = 0, webpTotal = 0;
  files.forEach(file => {
    const jpgPath  = path.join(INPUT_DIR, file);
    const webpName = file.replace(/\.(jpg|jpeg|png)$/i, '.webp');
    const webpPath = path.join(OUTPUT_DIR, webpName);
    try { jpgTotal  += fs.statSync(jpgPath).size; } catch {}
    try { webpTotal += fs.statSync(webpPath).size; } catch {}
  });

  const savedMB  = ((jpgTotal - webpTotal) / 1024 / 1024).toFixed(1);
  const savedPct = Math.round((1 - webpTotal / jpgTotal) * 100);
  console.log(`\n📦 Size: ${(jpgTotal/1024/1024).toFixed(1)}MB → ${(webpTotal/1024/1024).toFixed(1)}MB  (saved ${savedMB}MB / ${savedPct}% smaller)\n`);
}

run();
