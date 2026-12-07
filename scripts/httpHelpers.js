const MAX_DEFAULT_BODY_BYTES = 15 * 1024 * 1024;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, apikey, Prefer, Accept, Accept-Profile, Content-Profile, X-Client-Info, x-supabase-api-version',
};

/**
 * Sends a JSON HTTP response with standard CORS headers.
 */
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...CORS_HEADERS,
  });
  res.end(JSON.stringify(payload));
}

/**
 * Sends an empty HTTP status response (e.g. 201, 204) with CORS headers.
 */
function sendEmpty(res, statusCode) {
  res.writeHead(statusCode, { ...CORS_HEADERS });
  res.end();
}

/**
 * Reads and parses a JSON request body up to maxBytes.
 */
function readJsonBody(req, maxBytes = MAX_DEFAULT_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error(`El payload supera el límite máximo permitido (${Math.round(maxBytes / 1024 / 1024)} MB).`));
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
        reject(new Error('JSON inválido en la solicitud.'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

module.exports = {
  CORS_HEADERS,
  sendJson,
  sendEmpty,
  readJsonBody,
};
