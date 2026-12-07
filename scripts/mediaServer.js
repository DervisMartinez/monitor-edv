/**
 * EDV MONITOR - SERVIDOR LOCAL DE ARCHIVOS E IMÁGENES (DESARROLLO)
 * Guarda y sirve imágenes en la ruta predefinida ./uploads (o UPLOAD_DIR)
 * para que el modo desarrollo (expo start --web :8081) no guarde base64 en Supabase.
 */

const path = require('path');
const http = require('http');

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(path.join(__dirname, '../.env'));
  } catch {}
} else {
  try {
    require('dotenv').config({ path: path.join(__dirname, '../.env') });
  } catch {}
}

const {
  handleMediaRequest,
  ensureUploadRootExists,
} = require('./mediaUploadHandler');
const { handleDbApiRequest } = require('./dbApiHandler');

const MEDIA_PORT = parseInt(process.env.MEDIA_PORT || '8085', 10);
const uploadRoot = ensureUploadRootExists();

const server = http.createServer(async (req, res) => {
  if (await handleDbApiRequest(req, res)) {
    return;
  }
  const handled = await handleMediaRequest(req, res);
  if (!handled) {
    res.writeHead(404, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ ok: false, error: 'Ruta no encontrada en mediaServer' }));
  }
});

server.listen(MEDIA_PORT, '0.0.0.0', () => {
  console.log('=====================================================');
  console.log('EDV MONITOR - SERVIDOR DE ARCHIVOS EN RUTA PREDEFINIDA');
  console.log(`Puerto activo: http://localhost:${MEDIA_PORT}`);
  console.log(`Carpeta destino: ${uploadRoot}`);
  console.log('=====================================================');
});
