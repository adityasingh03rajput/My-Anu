const sharp = require('sharp');
const potrace = require('potrace');
const opentype = require('opentype.js');
const fs = require('fs');
const path = require('path');

const IMG_PATH = 'C:/Users/Victus/.gemini/antigravity-ide/brain/cf2135ef-9ea0-4437-972f-3c2b6f6f896f/.user_uploaded/media_1791437049647.jpg';
const OUTPUT_DIR = path.join(__dirname, 'public', 'fonts');

function traceBuffer(buf) {
  return new Promise((resolve, reject) => {
    potrace.trace(buf, { optCurve: true, threshold: 128 }, (err, svg) => {
      if (err) return reject(err);
      resolve(svg);
    });
  });
}

async function getBoundingBoxOfLetter(raw, imgWidth, imgHeight, searchBox) {
  let minX = searchBox.x2, maxX = searchBox.x1;
  let minY = searchBox.y2, maxY = searchBox.y1;
  let count = 0;

  for (let y = searchBox.y1; y <= searchBox.y2; y++) {
    for (let x = searchBox.x1; x <= searchBox.x2; x++) {
      const idx = (y * imgWidth + x) * 3;
      const r = raw[idx], g = raw[idx + 1], b = raw[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 115) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }

  if (count < 3) return null;
  return { minX, maxX, minY, maxY, count };
}

async function main() {
  console.log('🌸 Reading font chart image...');
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const { data: raw, info } = await sharp(IMG_PATH).raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;

  const glyphSpecs = [];

  // Uppercase Rows
  const upperRow1 = 'ABCDEFGHI';
  const u1Boxes = [
    [40, 62], [93, 118], [150, 171], [201, 226], [258, 277], [310, 329], [361, 385], [419, 443], [479, 497]
  ];
  for (let i = 0; i < upperRow1.length; i++) {
    glyphSpecs.push({
      char: upperRow1[i],
      box: { x1: u1Boxes[i][0] - 2, x2: u1Boxes[i][1] + 2, y1: 118, y2: 152 },
      type: 'upper'
    });
  }

  const upperRow2 = 'JKLMNOPQR';
  const u2Boxes = [
    [42, 61], [97, 117], [152, 172], [207, 230], [262, 281], [317, 337], [373, 392], [423, 450], [480, 508]
  ];
  for (let i = 0; i < upperRow2.length; i++) {
    glyphSpecs.push({
      char: upperRow2[i],
      box: { x1: u2Boxes[i][0] - 2, x2: u2Boxes[i][1] + 2, y1: 160, y2: 192 },
      type: 'upper'
    });
  }

  const upperRow3 = 'STUVWXYZ';
  const u3Boxes = [
    [40, 58], [91, 114], [152, 170], [210, 230], [272, 298], [334, 354], [393, 415], [446, 470]
  ];
  for (let i = 0; i < upperRow3.length; i++) {
    glyphSpecs.push({
      char: upperRow3[i],
      box: { x1: u3Boxes[i][0] - 2, x2: u3Boxes[i][1] + 2, y1: 202, y2: 235 },
      type: 'upper'
    });
  }

  // Lowercase Rows
  const lowerRow1 = 'abcdefghijklm';
  const l1Boxes = [
    [35, 51], [73, 87], [110, 125], [149, 164], [190, 205], [230, 244],
    [268, 283], [303, 319], [346, 353], [383, 395], [420, 435], [457, 469], [492, 512]
  ];
  for (let i = 0; i < lowerRow1.length; i++) {
    const ch = lowerRow1[i];
    const isDescender = ch === 'g' || ch === 'j';
    glyphSpecs.push({
      char: ch,
      box: { x1: l1Boxes[i][0] - 2, x2: l1Boxes[i][1] + 2, y1: 275, y2: isDescender ? 322 : 312 },
      type: isDescender ? 'descender' : (ch === 'b' || ch === 'd' || ch === 'h' || ch === 'k' || ch === 'l' || ch === 'f' ? 'ascender' : 'lower')
    });
  }

  const lowerRow2 = 'nopqrstuvwxyz';
  const l2Boxes = [
    [34, 49], [72, 85], [113, 125], [151, 168], [192, 208], [235, 247],
    [266, 279], [304, 317], [342, 356], [381, 400], [426, 441], [466, 481], [500, 517]
  ];
  for (let i = 0; i < lowerRow2.length; i++) {
    const ch = lowerRow2[i];
    const isDescender = ch === 'p' || ch === 'q' || ch === 'y';
    glyphSpecs.push({
      char: ch,
      box: { x1: l2Boxes[i][0] - 2, x2: l2Boxes[i][1] + 2, y1: 320, y2: isDescender ? 362 : 352 },
      type: isDescender ? 'descender' : (ch === 't' ? 'ascender' : 'lower')
    });
  }

  // Numbers
  const numRow = '0123456789';
  const numBoxes = [
    [45, 63], [98, 115], [150, 170], [200, 221], [251, 268],
    [300, 318], [348, 363], [394, 412], [442, 458], [488, 503]
  ];
  for (let i = 0; i < numRow.length; i++) {
    glyphSpecs.push({
      char: numRow[i],
      box: { x1: numBoxes[i][0] - 2, x2: numBoxes[i][1] + 2, y1: 395, y2: 425 },
      type: 'number'
    });
  }

  // Punctuation and symbols
  glyphSpecs.push(
    { char: '.', box: { x1: 32, x2: 40, y1: 490, y2: 500 }, type: 'punc_bottom' },
    { char: ',', box: { x1: 61, x2: 70, y1: 490, y2: 505 }, type: 'punc_bottom' },
    { char: '!', box: { x1: 97, x2: 104, y1: 468, y2: 498 }, type: 'upper' },
    { char: '?', box: { x1: 127, x2: 139, y1: 468, y2: 498 }, type: 'upper' },
    { char: "'", box: { x1: 160, x2: 168, y1: 472, y2: 483 }, type: 'punc_top' },
    { char: '"', box: { x1: 212, x2: 226, y1: 465, y2: 480 }, type: 'punc_top' },
    { char: '-', box: { x1: 250, x2: 270, y1: 484, y2: 494 }, type: 'mid' },
    { char: '_', box: { x1: 294, x2: 314, y1: 490, y2: 502 }, type: 'punc_bottom' },
    { char: '(', box: { x1: 336, x2: 347, y1: 465, y2: 498 }, type: 'upper' },
    { char: ')', box: { x1: 370, x2: 380, y1: 465, y2: 498 }, type: 'upper' },
    { char: '[', box: { x1: 404, x2: 417, y1: 465, y2: 498 }, type: 'upper' },
    { char: ']', box: { x1: 436, x2: 447, y1: 465, y2: 498 }, type: 'upper' },
    { char: '{', box: { x1: 466, x2: 479, y1: 465, y2: 498 }, type: 'upper' },
    { char: '}', box: { x1: 495, x2: 508, y1: 465, y2: 498 }, type: 'upper' },
    // Row 2
    { char: '@', box: { x1: 30, x2: 53, y1: 512, y2: 540 }, type: 'upper' },
    { char: '#', box: { x1: 73, x2: 89, y1: 512, y2: 540 }, type: 'upper' },
    { char: '$', box: { x1: 108, x2: 123, y1: 510, y2: 542 }, type: 'upper' },
    { char: '%', box: { x1: 141, x2: 156, y1: 512, y2: 540 }, type: 'upper' },
    { char: '^', box: { x1: 178, x2: 190, y1: 512, y2: 526 }, type: 'punc_top' },
    { char: '&', box: { x1: 209, x2: 227, y1: 512, y2: 540 }, type: 'upper' },
    { char: '*', box: { x1: 244, x2: 258, y1: 512, y2: 528 }, type: 'punc_top' },
    { char: '+', box: { x1: 277, x2: 291, y1: 516, y2: 536 }, type: 'mid' },
    { char: '=', box: { x1: 309, x2: 325, y1: 518, y2: 534 }, type: 'mid' },
    { char: '<', box: { x1: 342, x2: 353, y1: 516, y2: 536 }, type: 'mid' },
    { char: '>', box: { x1: 369, x2: 380, y1: 516, y2: 536 }, type: 'mid' },
    { char: '/', box: { x1: 395, x2: 409, y1: 512, y2: 540 }, type: 'upper' },
    { char: '\\', box: { x1: 421, x2: 434, y1: 512, y2: 540 }, type: 'upper' },
    { char: ':', box: { x1: 452, x2: 460, y1: 516, y2: 532 }, type: 'mid' },
    { char: ';', box: { x1: 478, x2: 486, y1: 516, y2: 540 }, type: 'mid' },
    // Hearts
    { char: '♡', box: { x1: 953, x2: 978, y1: 504, y2: 535 }, type: 'upper', unicode: 0x2661 },
    { char: '♥', box: { x1: 965, x2: 995, y1: 501, y2: 544 }, type: 'upper', unicode: 0x2665 }
  );

  console.log(`Extracting and vectorizing ${glyphSpecs.length} glyphs...`);

  const glyphs = [];

  // 1. .notdef glyph
  const notdefPath = new opentype.Path();
  notdefPath.moveTo(100, 0);
  notdefPath.lineTo(100, 700);
  notdefPath.lineTo(500, 700);
  notdefPath.lineTo(500, 0);
  notdefPath.close();
  notdefPath.moveTo(150, 50);
  notdefPath.lineTo(450, 50);
  notdefPath.lineTo(450, 650);
  notdefPath.lineTo(150, 650);
  notdefPath.close();

  glyphs.push(new opentype.Glyph({
    name: '.notdef',
    unicode: 0,
    advanceWidth: 600,
    path: notdefPath
  }));

  // 2. Space glyph
  glyphs.push(new opentype.Glyph({
    name: 'space',
    unicode: 32,
    advanceWidth: 320,
    path: new opentype.Path()
  }));

  for (const spec of glyphSpecs) {
    try {
      const tight = await getBoundingBoxOfLetter(raw, w, h, spec.box);
      if (!tight) {
        console.warn(`Could not locate ink for '${spec.char}' in box`, spec.box);
        continue;
      }

      const pad = 3;
      const cropW = Math.max(1, (tight.maxX - tight.minX + 1) + pad * 2);
      const cropH = Math.max(1, (tight.maxY - tight.minY + 1) + pad * 2);
      const cropL = Math.max(0, tight.minX - pad);
      const cropT = Math.max(0, tight.minY - pad);

      const bwBuffer = await sharp(IMG_PATH)
        .extract({ left: cropL, top: cropT, width: cropW, height: cropH })
        .resize(cropW * 4, cropH * 4, { kernel: 'lanczos3' })
        .greyscale()
        .threshold(120)
        .negate()
        .toBuffer();

      const svg = await traceBuffer(bwBuffer);
      const match = svg.match(/d="([^"]+)"/);
      if (!match) {
        console.warn(`No SVG path traced for '${spec.char}'`);
        continue;
      }

      const svgPath = opentype.Path.fromSVG(match[1]);
      const bbox = svgPath.getBoundingBox();
      const rawW = bbox.x2 - bbox.x1;
      const rawH = bbox.y2 - bbox.y1;

      if (rawW <= 0 || rawH <= 0) continue;

      let targetH = 650;
      let targetBaselineY = 0;

      if (spec.type === 'upper' || spec.type === 'number') {
        targetH = 670;
        targetBaselineY = 0;
      } else if (spec.type === 'ascender') {
        targetH = 670;
        targetBaselineY = 0;
      } else if (spec.type === 'descender') {
        targetH = 680;
        targetBaselineY = -210;
      } else if (spec.type === 'lower') {
        targetH = 440;
        targetBaselineY = 0;
      } else if (spec.type === 'punc_bottom') {
        targetH = 150;
        targetBaselineY = 0;
      } else if (spec.type === 'punc_top') {
        targetH = 220;
        targetBaselineY = 460;
      } else if (spec.type === 'mid') {
        targetH = 280;
        targetBaselineY = 150;
      }

      const scale = targetH / rawH;
      const leftBearing = 60;

      const finalPath = new opentype.Path();
      for (const cmd of svgPath.commands) {
        const c = { ...cmd };
        if (c.x !== undefined) c.x = (c.x - bbox.x1) * scale + leftBearing;
        if (c.y !== undefined) c.y = (c.y - bbox.y1) * scale + targetBaselineY;
        if (c.x1 !== undefined) c.x1 = (c.x1 - bbox.x1) * scale + leftBearing;
        if (c.y1 !== undefined) c.y1 = (c.y1 - bbox.y1) * scale + targetBaselineY;
        if (c.x2 !== undefined) c.x2 = (c.x2 - bbox.x1) * scale + leftBearing;
        if (c.y2 !== undefined) c.y2 = (c.y2 - bbox.y1) * scale + targetBaselineY;
        finalPath.commands.push(c);
      }

      const glyphWidth = Math.round(rawW * scale + leftBearing * 2);
      const code = spec.unicode || spec.char.charCodeAt(0);

      glyphs.push(new opentype.Glyph({
        name: spec.char === '♡' ? 'heart_white' : (spec.char === '♥' ? 'heart_black' : spec.char),
        unicode: code,
        advanceWidth: Math.max(250, glyphWidth),
        path: finalPath
      }));

      // Extra mappings for hearts:
      if (spec.char === '♡') {
        glyphs.push(new opentype.Glyph({
          name: 'heart_alt',
          unicode: 0x2764,
          advanceWidth: Math.max(250, glyphWidth),
          path: finalPath
        }));
      }

      process.stdout.write(`✓ ${spec.char} `);
    } catch (e) {
      console.error(`Error processing '${spec.char}':`, e.message);
    }
  }

  console.log(`\nAssembling font with ${glyphs.length} glyphs...`);

  const font = new opentype.Font({
    familyName: 'PahiHandwritten',
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 750,
    descender: -250,
    glyphs: glyphs
  });

  const fontBuffer = Buffer.from(font.toArrayBuffer());
  const ttfPath = path.join(OUTPUT_DIR, 'PahiHandwritten.ttf');
  const woffPath = path.join(OUTPUT_DIR, 'PahiHandwritten.woff');
  fs.writeFileSync(ttfPath, fontBuffer);
  fs.writeFileSync(woffPath, fontBuffer);

  const base64Font = fontBuffer.toString('base64');
  const cssContent = `/* PahiHandwritten Font - Custom handwritten font extracted from note chart */
@font-face {
  font-family: 'PahiHandwritten';
  src: url('data:font/truetype;charset=utf-8;base64,${base64Font}') format('truetype'),
       url('/fonts/PahiHandwritten.ttf') format('truetype');
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}

.handwritten,
.font-pahi {
  font-family: 'PahiHandwritten', 'Caveat', 'Reenie Beanie', cursive !important;
}
`;

  const cssPath = path.join(OUTPUT_DIR, 'font.css');
  fs.writeFileSync(cssPath, cssContent);

  console.log(`\n🎉 Success!`);
  console.log(`  - TTF: ${ttfPath} (${fontBuffer.length} bytes)`);
  console.log(`  - CSS: ${cssPath}`);
}

main().catch(console.error);
