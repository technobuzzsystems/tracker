/**
 * CompreFace (Self-Hosted) Face Recognition Service
 * Uses Node.js built-in fetch, FormData, and Blob (no extra npm packages required).
 *
 * Required env vars:
 *   COMPREFACE_URL=http://127.0.0.1:8000
 *   COMPREFACE_API_KEY=<your-recognition-service-api-key>
 * Optional:
 *   COMPREFACE_MIN_SIMILARITY=0.85
 *   COMPREFACE_TIMEOUT_MS=8000
 */

function getConfig() {
  const url = String(process.env.COMPREFACE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = String(process.env.COMPREFACE_API_KEY || '').trim();
  const minSimilarity = Number(process.env.COMPREFACE_MIN_SIMILARITY || 0.85);
  const timeoutMs = Number(process.env.COMPREFACE_TIMEOUT_MS || 8000);
  return { url, apiKey, minSimilarity, timeoutMs };
}

function isConfigured() {
  const { url, apiKey } = getConfig();
  return Boolean(url && apiKey);
}

/**
 * Convert a base64 data URL (e.g. data:image/jpeg;base64,...) or Buffer into a Blob.
 */
function toImageBlob(imageInput) {
  if (!imageInput) {
    throw new Error('Image data is required for CompreFace.');
  }

  if (Buffer.isBuffer(imageInput)) {
    return new Blob([imageInput], { type: 'image/jpeg' });
  }

  const str = String(imageInput).trim();
  const match = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    return new Blob([buffer], { type: mimeType });
  }

  // Raw base64 string without data URL prefix
  const buffer = Buffer.from(str, 'base64');
  return new Blob([buffer], { type: 'image/jpeg' });
}

async function comprefaceRequest(path, options = {}) {
  const { url, apiKey, timeoutMs } = getConfig();
  if (!url || !apiKey) {
    throw new Error('CompreFace is not configured. Set COMPREFACE_URL and COMPREFACE_API_KEY.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${url}${path}`, {
      ...options,
      headers: {
        'x-api-key': apiKey,
        ...(options.headers || {})
      },
      signal: controller.signal
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }

    if (!res.ok) {
      const msg = json?.message || `CompreFace HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = json;
      throw err;
    }

    return json;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Enroll an employee's reference face image under their employee ID (subject).
 */
async function enrollFace(subject, imageInput) {
  const form = new FormData();
  form.append('file', toImageBlob(imageInput), 'face.jpg');

  const qs = new URLSearchParams({ subject: String(subject) }).toString();
  return comprefaceRequest(`/api/v1/recognition/faces?${qs}`, {
    method: 'POST',
    body: form
  });
}

/**
 * Verify a punch-in selfie against the expected employee ID (subject).
 * Returns { matched, similarity, detectedSubject, minSimilarity, raw }.
 */
async function verifyFace(expectedSubject, imageInput, minSimilarityOverride) {
  const { minSimilarity: defaultMin } = getConfig();
  const minSimilarity = Number.isFinite(minSimilarityOverride) ? minSimilarityOverride : defaultMin;

  const form = new FormData();
  form.append('file', toImageBlob(imageInput), 'selfie.jpg');

  const qs = new URLSearchParams({ limit: '1', prediction_count: '1' }).toString();
  const raw = await comprefaceRequest(`/api/v1/recognition/recognize?${qs}`, {
    method: 'POST',
    body: form
  });

  const best = raw?.result?.[0]?.subjects?.[0] || null;
  const detectedSubject = best ? String(best.subject) : null;
  const similarity = best ? Number(best.similarity || 0) : 0;
  const matched = Boolean(
    detectedSubject &&
    detectedSubject === String(expectedSubject) &&
    similarity >= minSimilarity
  );

  return {
    matched,
    similarity,
    detectedSubject,
    minSimilarity,
    raw
  };
}

/**
 * Delete all enrolled face images for an employee (for re-enrollment or privacy deletion).
 */
async function deleteFace(subject) {
  const qs = new URLSearchParams({ subject: String(subject) }).toString();
  return comprefaceRequest(`/api/v1/recognition/faces?${qs}`, {
    method: 'DELETE'
  });
}

module.exports = {
  isConfigured,
  getConfig,
  enrollFace,
  verifyFace,
  deleteFace
};
