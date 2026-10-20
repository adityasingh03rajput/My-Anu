const sharp = require('sharp');
const path = require('path');

async function buildBookCover() {
  const bgPath = 'C:/Users/Victus/.gemini/antigravity-ide/brain/cf2135ef-9ea0-4437-972f-3c2b6f6f896f/flat_book_cover_1791441681119.jpg';
  const photoPath = path.join(__dirname, 'public', 'pahi_cover_photo.jpg');
  const outputPath = path.join(__dirname, 'public', 'diary_book_cover.jpg');

  // Exact coordinates of the polaroid white window inside the 896x1200 book cover
  const targetW = 322;
  const targetH = 328;
  const topY = 331;
  const leftX = 295;

  // Extract from her original photo: preserve her face, floating hearts, hand on cheek, and smile
  const photoBuf = await sharp(photoPath)
    .extract({ left: 0, top: 20, width: 540, height: 600 })
    .resize(targetW, targetH, { fit: 'cover' })
    .toBuffer();

  // Subtle inner vignette/stroke to look like a real printed photo inserted in polaroid mount
  const svgOverlay = Buffer.from(`
    <svg width="${targetW}" height="${targetH}">
      <rect x="0" y="0" width="${targetW}" height="${targetH}" fill="none" stroke="rgba(40,30,20,0.18)" stroke-width="2" />
      <rect x="0" y="0" width="${targetW}" height="3" fill="rgba(0,0,0,0.08)" />
      <rect x="0" y="0" width="3" height="${targetH}" fill="rgba(0,0,0,0.08)" />
    </svg>
  `);

  const finishedPhoto = await sharp(photoBuf)
    .composite([{ input: svgOverlay, top: 0, left: 0 }])
    .toBuffer();

  await sharp(bgPath)
    .composite([{ input: finishedPhoto, top: topY, left: leftX }])
    .jpeg({ quality: 96 })
    .toFile(outputPath);

  console.log('Book cover generated successfully at', outputPath);
}

buildBookCover().catch(err => {
  console.error(err);
  process.exit(1);
});
