const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const MESSAGES_FILE = path.join(__dirname, 'data', 'messages.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'photo_settings.json');
const SCRATCH_FILE = path.join(__dirname, 'data', 'scratch_page.json');
const PAGE_NOTES_FILE = path.join(__dirname, 'data', 'page_notes.json');
const IMAGES_DIR = path.join(__dirname, '..', 'instagram_chat_images');

function getPageNotes() {
  try {
    if (!fs.existsSync(PAGE_NOTES_FILE)) {
      fs.writeFileSync(PAGE_NOTES_FILE, '{}');
      return {};
    }
    return JSON.parse(fs.readFileSync(PAGE_NOTES_FILE, 'utf8'));
  } catch (e) {
    return {};
  }
}

const DEFAULT_SCRATCH = {
  leftQuestion: "Ohh... nothing here? 🤔\n\nOkay, answer me: who loves you the most? 💕",
  rightHeading: "✨ Scratch to reveal your secret answer! ✨",
  hiddenImage: "WhatsApp Image 2026-10-11 at 5.43.21 PM.webp",
  scratchMessage: "Of course she loves you the most, and I am on my way to reach to be such an absolute lover of yours. 💖",
  foilTheme: "gold_heart",
  imageStyle: {
    zoom: 1.0,
    panX: 0,
    panY: 0,
    fit: "cover"
  }
};

function getScratchSettings() {
  try {
    if (!fs.existsSync(SCRATCH_FILE)) {
      fs.writeFileSync(SCRATCH_FILE, JSON.stringify(DEFAULT_SCRATCH, null, 2));
      return DEFAULT_SCRATCH;
    }
    return JSON.parse(fs.readFileSync(SCRATCH_FILE, 'utf8'));
  } catch {
    return DEFAULT_SCRATCH;
  }
}

let sharp;
try {
  sharp = require('sharp');
} catch (e) {}

function autoConvertMissingWebp() {
  if (!sharp) return;
  try {
    const allFiles = fs.readdirSync(IMAGES_DIR);
    const jpegs = allFiles.filter(f => f.match(/\.(jpe?g|png)$/i));
    for (const file of jpegs) {
      const webpName = file.replace(/\.(jpe?g|png)$/i, '.webp');
      const webpPath = path.join(IMAGES_DIR, webpName);
      if (!fs.existsSync(webpPath)) {
        const inputPath = path.join(IMAGES_DIR, file);
        sharp(inputPath)
          .webp({ quality: 88, effort: 4 })
          .toFile(webpPath)
          .then(() => {
            console.log(`[Auto-Convert] Converted ${file} -> ${webpName}`);
          })
          .catch(err => {
            console.error(`[Auto-Convert] Failed ${file}:`, err.message);
          });
      }
    }
  } catch (e) {}
}

function getPhotoSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) fs.writeFileSync(SETTINGS_FILE, '{}');
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Suppress favicon 404
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Dedicated route for /My-Anu
app.get(['/My-Anu', '/my-anu', '/My-Anu/', '/my-anu/'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'diary', 'index.html'));
});

// Redirect root to /My-Anu
app.get('/', (req, res) => res.redirect('/My-Anu'));

// Serve images from instagram_chat_images folder
app.use('/images', express.static(IMAGES_DIR));

// ─── REST API ───────────────────────────────────────────────

// GET all messages
app.get('/api/messages', (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: 'Failed to read messages' });
  }
});

// GET all photo settings (zoom, pan, stretch, fit)
app.get('/api/settings', (req, res) => {
  res.json(getPhotoSettings());
});

// GET scratch page settings
app.get('/api/scratch-page', (req, res) => {
  res.json(getScratchSettings());
});

// POST scratch page settings
app.post('/api/scratch-page', (req, res) => {
  try {
    const current = getScratchSettings();
    const updated = {
      ...current,
      ...req.body,
      imageStyle: {
        ...(current.imageStyle || {}),
        ...(req.body.imageStyle || {})
      }
    };
    fs.writeFileSync(SCRATCH_FILE, JSON.stringify(updated, null, 2));

    // Broadcast to WebSocket clients
    const payload = JSON.stringify({ type: 'SCRATCH_UPDATE', scratch: updated });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, scratch: updated });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save scratch settings: ' + e.message });
  }
});

// POST upload custom scratch reveal image
app.post('/api/scratch-image/upload', async (req, res) => {
  try {
    const { imageBase64, filename } = req.body;
    if (!imageBase64) return res.status(400).json({ error: 'No image data provided' });

    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    const cleanBase = 'scratch_secret_' + Date.now();
    const webpFilename = `${cleanBase}.webp`;
    const webpPath = path.join(IMAGES_DIR, webpFilename);

    if (sharp) {
      await sharp(buffer)
        .webp({ quality: 90 })
        .toFile(webpPath);
    } else {
      const jpgFilename = `${cleanBase}.jpg`;
      fs.writeFileSync(path.join(IMAGES_DIR, jpgFilename), buffer);
    }

    const savedFile = fs.existsSync(webpPath) ? webpFilename : `${cleanBase}.jpg`;

    const current = getScratchSettings();
    current.hiddenImage = savedFile;
    fs.writeFileSync(SCRATCH_FILE, JSON.stringify(current, null, 2));

    const payload = JSON.stringify({ type: 'SCRATCH_UPDATE', scratch: current });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, filename: savedFile, scratch: current });
  } catch (e) {
    res.status(500).json({ error: 'Failed to upload scratch image: ' + e.message });
  }
});

// GET image list
app.get('/api/images', (req, res) => {
  try {
    const allFiles = fs.readdirSync(IMAGES_DIR);
    // Combine WebP and original JPG/PNG images.
    // If a WebP version exists for a photo, prefer it; otherwise include the original file so no photo is missed.
    const imageMap = new Map();

    for (const f of allFiles) {
      if (f.match(/\.(jpe?g|png)$/i)) {
        const base = f.replace(/\.(jpe?g|png)$/i, '');
        imageMap.set(base, f);
      }
    }

    for (const f of allFiles) {
      if (f.toLowerCase().endsWith('.webp')) {
        const base = f.replace(/\.webp$/i, '');
        imageMap.set(base, f);
      }
    }

    const files = Array.from(imageMap.values()).sort();
    res.json(files);
    // Background auto-convert any remaining non-webp images
    setImmediate(autoConvertMissingWebp);
  } catch (e) {
    res.status(500).json({ error: 'Failed to read images' });
  }
});

// DELETE remove a photo from the collection (safely moved to deleted_images)
const DELETED_DIR = path.join(__dirname, '..', 'deleted_images');
if (!fs.existsSync(DELETED_DIR)) {
  try { fs.mkdirSync(DELETED_DIR, { recursive: true }); } catch (e) {}
}

app.delete('/api/images/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const safeName = path.basename(filename);
    const targetFile = path.join(IMAGES_DIR, safeName);

    if (fs.existsSync(targetFile)) {
      fs.renameSync(targetFile, path.join(DELETED_DIR, safeName));
    }

    // Also move any alternate extension matches (e.g. .jpg if .webp or vice versa)
    const dotIdx = safeName.lastIndexOf('.');
    if (dotIdx > 0) {
      const baseName = safeName.substring(0, dotIdx);
      const allFiles = fs.readdirSync(IMAGES_DIR);
      for (const f of allFiles) {
        if (f.startsWith(baseName + '.')) {
          try {
            fs.renameSync(path.join(IMAGES_DIR, f), path.join(DELETED_DIR, f));
          } catch (err) {}
        }
      }
    }

    // Clean up metadata
    try {
      const msgData = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
      delete msgData[safeName];
      const altExt = safeName.endsWith('.webp')
        ? safeName.replace(/\.webp$/i, '.jpg')
        : safeName.replace(/\.(jpg|jpeg|png)$/i, '.webp');
      delete msgData[altExt];
      fs.writeFileSync(MESSAGES_FILE, JSON.stringify(msgData, null, 2));
    } catch (e) {}

    try {
      const setts = getPhotoSettings();
      delete setts[safeName];
      const altExt = safeName.endsWith('.webp')
        ? safeName.replace(/\.webp$/i, '.jpg')
        : safeName.replace(/\.(jpg|jpeg|png)$/i, '.webp');
      delete setts[altExt];
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(setts, null, 2));
    } catch (e) {}

    // Broadcast deletion to all connected viewers
    const payload = JSON.stringify({ type: 'IMAGE_DELETED', filename: safeName });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, filename: safeName });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete photo: ' + e.message });
  }
});

// POST save message for a single image
app.post('/api/messages/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const { message } = req.body;
    const data = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    data[filename] = message || '';
    const altExt = filename.endsWith('.webp')
      ? filename.replace(/\.webp$/i, '.jpg')
      : filename.replace(/\.(jpg|jpeg|png)$/i, '.webp');
    data[altExt] = message || '';
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(data, null, 2));

    // Broadcast update to all diary viewers via WebSocket
    const payload = JSON.stringify({ type: 'MESSAGE_UPDATE', filename, altFilename: altExt, message });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, filename, message });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save message' });
  }
});

// POST save photo settings (zoom, panX, panY, stretch, fit)
app.post('/api/settings/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const { settings } = req.body;
    const setts = getPhotoSettings();
    setts[filename] = settings;
    const altExt = filename.endsWith('.webp')
      ? filename.replace(/\.webp$/i, '.jpg')
      : filename.replace(/\.(jpg|jpeg|png)$/i, '.webp');
    setts[altExt] = settings;
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(setts, null, 2));

    const payload = JSON.stringify({ type: 'SETTINGS_UPDATE', filename, altFilename: altExt, settings });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, filename, settings });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// POST combined save: message + framing settings
app.post('/api/save/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const { message, settings } = req.body;
    const altExt = filename.endsWith('.webp')
      ? filename.replace(/\.webp$/i, '.jpg')
      : filename.replace(/\.(jpg|jpeg|png)$/i, '.webp');

    if (message !== undefined) {
      const msgData = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
      msgData[filename] = message || '';
      msgData[altExt] = message || '';
      fs.writeFileSync(MESSAGES_FILE, JSON.stringify(msgData, null, 2));
    }

    if (settings !== undefined) {
      const setts = getPhotoSettings();
      setts[filename] = settings;
      setts[altExt] = settings;
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(setts, null, 2));
    }

    // Broadcast both individual and combined for any listening client
    const payload = JSON.stringify({
      type: 'COMBINED_UPDATE',
      filename,
      altFilename: altExt,
      message,
      settings
    });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
        if (message !== undefined) {
          client.send(JSON.stringify({ type: 'MESSAGE_UPDATE', filename, altFilename: altExt, message }));
        }
        if (settings !== undefined) {
          client.send(JSON.stringify({ type: 'SETTINGS_UPDATE', filename, altFilename: altExt, settings }));
        }
      }
    });

    res.json({ success: true, filename, message, settings });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save' });
  }
});

// ─── PAGE NOTES API (Ruled Notebook Lines) ───────────────────

// GET all page notes
app.get('/api/page-notes', (req, res) => {
  res.json(getPageNotes());
});

// GET specific page note
app.get('/api/page-notes/:pageIndex', (req, res) => {
  const notes = getPageNotes();
  const note = notes[req.params.pageIndex] || { date: '', text: '' };
  res.json(note);
});

// POST save single page note (date, text, formatting options)
app.post('/api/page-notes/:pageIndex', (req, res) => {
  try {
    const { pageIndex } = req.params;
    const { date, text, font, fontSize, color, baselineOffset, customStyle } = req.body;
    const notes = getPageNotes();
    const existing = notes[pageIndex] || {};
    const updated = {
      ...existing,
      date: date !== undefined ? date : (existing.date || ''),
      text: text !== undefined ? text : (existing.text || ''),
      font: font !== undefined ? font : existing.font,
      fontSize: fontSize !== undefined ? fontSize : existing.fontSize,
      color: color !== undefined ? color : existing.color,
      baselineOffset: baselineOffset !== undefined ? baselineOffset : existing.baselineOffset,
      customStyle: customStyle !== undefined ? customStyle : existing.customStyle,
      updatedAt: Date.now()
    };
    notes[pageIndex] = updated;
    fs.writeFileSync(PAGE_NOTES_FILE, JSON.stringify(notes, null, 2));

    const payload = JSON.stringify({
      type: 'PAGE_NOTE_UPDATE',
      pageIndex,
      note: updated
    });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, pageIndex, note: updated });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save page note: ' + e.message });
  }
});

// POST bulk save/update page notes
app.post('/api/page-notes', (req, res) => {
  try {
    const incoming = req.body;
    if (typeof incoming !== 'object' || incoming === null) {
      return res.status(400).json({ error: 'Invalid payload' });
    }
    const notes = getPageNotes();
    Object.assign(notes, incoming);
    fs.writeFileSync(PAGE_NOTES_FILE, JSON.stringify(notes, null, 2));

    const payload = JSON.stringify({
      type: 'ALL_PAGE_NOTES_UPDATE',
      pageNotes: notes
    });
    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    res.json({ success: true, count: Object.keys(notes).length });
  } catch (e) {
    res.status(500).json({ error: 'Failed to save page notes: ' + e.message });
  }
});

// ─── WebSocket ───────────────────────────────────────────────
wss.on('connection', (ws) => {
  console.log('[WS] Client connected');
  // Send current messages, settings, scratch & page notes on connect
  try {
    const messages = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    const settings = getPhotoSettings();
    const scratch = getScratchSettings();
    const pageNotes = getPageNotes();
    ws.send(JSON.stringify({ type: 'INIT', messages, settings, scratch, pageNotes }));
  } catch (e) {}

  ws.on('close', () => console.log('[WS] Client disconnected'));
});

// ─── Start ───────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🌸 Diary Server running on port ${PORT}!`);
  console.log(`   📖 Flipbook Diary:  http://localhost:${PORT}/diary/`);
  console.log(`   ✏️  Message Editor:  http://localhost:${PORT}/admin/\n`);
  autoConvertMissingWebp();
});
