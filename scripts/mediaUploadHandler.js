const fs = require('fs');
const path = require('path');

const ALLOWED_FOLDERS = new Set([
  'battery-reports',
  'inverters',
  'plants',
  'companies',
  'departments',
  'vehicles',
  'vehicle-docs',
  'manuals',
  'general',
]);

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
};

const MAX_BODY_BYTES = 15 * 1024 * 1024; // 15 MB JSON payload limit

function getUploadRoot() {
  const envDir = (process.env.UPLOAD_DIR || '').trim();
  return envDir
    ? path.resolve(envDir)
    : path.resolve(__dirname, '..', 'uploads');
}

function ensureUploadRootExists() {
  const root = getUploadRoot();
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

function sanitizeFolder(rawFolder) {
  const clean = String(rawFolder || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '');
  return ALLOWED_FOLDERS.has(clean) ? clean : 'general';
}

function getDateFolder() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseImageData(dataBase64, fallbackMime) {
  let mime = String(fallbackMime || '').toLowerCase().trim();
  let base64Body = String(dataBase64 || '').trim();

  const dataUrlMatch = base64Body.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1].toLowerCase().trim();
    base64Body = dataUrlMatch[2].trim();
  }

  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    return { error: `Formato de imagen no permitido (${mime || 'desconocido'}). Usa JPG, PNG, WEBP o GIF.` };
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (!buffer || buffer.length === 0) {
    return { error: 'Archivo de imagen vacío o inválido.' };
  }

  return { buffer, mime, ext };
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('La imagen supera el límite máximo permitido (15 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON inválido en la solicitud de subida.'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

/**
 * Handles /api/uploads and /uploads/* requests.
 * Returns true if the request was handled, false otherwise.
 */
async function handleMediaRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS' && (urlPath.startsWith('/api/uploads') || urlPath.startsWith('/uploads/'))) {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/uploads/health') {
    const root = ensureUploadRootExists();
    sendJson(res, 200, {
      ok: true,
      service: 'edv-local-media-storage',
      uploadRoot: root,
      publicPrefix: '/uploads',
    });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/uploads') {
    try {
      const body = await readJsonBody(req);
      const parsed = parseImageData(body.dataBase64, body.mimeType);
      if (parsed.error) {
        sendJson(res, 400, { ok: false, error: parsed.error });
        return true;
      }

      const uploadRoot = ensureUploadRootExists();
      const folder = sanitizeFolder(body.folder);
      const dateSegment = getDateFolder();
      const targetDir = path.join(uploadRoot, folder, dateSegment);
      fs.mkdirSync(targetDir, { recursive: true });

      const rand = Math.random().toString(36).slice(2, 7);
      const safeStem = String(body.fileName || folder)
        .replace(/\.[^/.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || folder;

      const finalFileName = `${safeStem}-${Date.now()}-${rand}${parsed.ext}`;
      const targetPath = path.join(targetDir, finalFileName);

      // Guard against directory traversal
      if (!targetPath.startsWith(uploadRoot + path.sep)) {
        sendJson(res, 403, { ok: false, error: 'Ruta de destino inválida.' });
        return true;
      }

      fs.writeFileSync(targetPath, parsed.buffer);

      const relativePath = `/uploads/${folder}/${dateSegment}/${finalFileName}`;
      sendJson(res, 201, {
        ok: true,
        relativePath,
        diskPath: path.relative(path.resolve(__dirname, '..'), targetPath).replace(/\\/g, '/'),
        sizeBytes: parsed.buffer.length,
        mimeType: parsed.mime,
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Error guardando la imagen en disco.' });
    }
    return true;
  }

  if (req.method === 'GET' && urlPath.startsWith('/uploads/')) {
    const uploadRoot = ensureUploadRootExists();
    const relFromUploads = decodeURIComponent(urlPath.slice('/uploads/'.length));
    let filePath = path.resolve(uploadRoot, relFromUploads);

    if (!filePath.startsWith(uploadRoot + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return true;
    }

    // Fallback to committed bundled manuals under assets/documentation/MUST/
    const docsMustRoot = path.resolve(__dirname, '..', 'assets', 'documentation', 'MUST');
    if (relFromUploads.startsWith('manuals/') && !fs.existsSync(filePath)) {
      const candidate = path.resolve(docsMustRoot, path.basename(filePath));
      if (candidate.startsWith(docsMustRoot + path.sep) && fs.existsSync(candidate)) {
        filePath = candidate;
      }
    }

    const queryStr = (req.url || '').split('?')[1] || '';
    const forceDownload = /(?:^|&)download=1(?:&|$)/.test(queryStr);

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        res.end('404 Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
      };
      if (forceDownload) {
        headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
      }
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
    });
    return true;
  }

  return false;
}

module.exports = {
  handleMediaRequest,
  ensureUploadRootExists,
  getUploadRoot,
};
