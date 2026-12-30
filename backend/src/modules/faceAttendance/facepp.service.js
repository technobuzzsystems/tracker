/**
 * Face++ (Megvii) Face Recognition Service
 * Uses Node.js built-in fetch, FormData, and Blob (zero extra npm dependencies).
 *
 * Required env vars:
 *   FACEPP_API_KEY=<your-facepp-api-key>
 *   FACEPP_API_SECRET=<your-facepp-api-secret>
 * Optional env vars:
 *   FACEPP_BASE_URL=https://api-us.faceplusplus.com   (or https://api-cn.faceplusplus.com)
 *   FACEPP_MIN_CONFIDENCE=80                          (0–100; 75–85 recommended for attendance)
 *   FACEPP_TIMEOUT_MS=10000
 */

function getConfig() {
  const apiKey = String(process.env.FACEPP_API_KEY || '').trim();
  const apiSecret = String(process.env.FACEPP_API_SECRET || '').trim();
  const baseUrl = String(process.env.FACEPP_BASE_URL || 'https://api-us.faceplusplus.com')
    .trim()
    .replace(/\/+$/, '');
  const minConfidence = Number(process.env.FACEPP_MIN_CONFIDENCE || 80);
  const timeoutMs = Number(process.env.FACEPP_TIMEOUT_MS || 10000);
  return { apiKey, apiSecret, baseUrl, minConfidence, timeoutMs };
}

function isConfigured() {
  const { apiKey, apiSecret } = getConfig();
  return Boolean(apiKey && apiSecret);
}

/**
 * Strip data URL prefix if present and return pure base64 string.
 */
function toBase64(imageInput) {
  if (!imageInput) {
    throw new Error('Image data is required for Face++.');
  }
  if (Buffer.isBuffer(imageInput)) {
    return imageInput.toString('base64');
  }
  const str = String(imageInput).trim();
  const match = str.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/);
  return match ? match[1] : str;
}

async function faceppRequest(path, formFields = {}) {
  const { apiKey, apiSecret, baseUrl, timeoutMs } = getConfig();
  if (!apiKey || !apiSecret) {
    throw new Error('Face++ is not configured. Set FACEPP_API_KEY and FACEPP_API_SECRET.');
  }

  const body = new URLSearchParams({
    api_key: apiKey,
    api_secret: apiSecret,
    ...formFields
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString(),
      signal: controller.signal
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }

    if (!res.ok || json?.error_message) {
      const msg = json?.error_message || `Face++ HTTP ${res.status}`;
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
 * Compare two face images (1:1 verification) — ideal for employee punch-in.
 * Returns { matched, confidence, thresholds, minConfidence, raw }.
 */
async function compareFaces(referenceImage, liveSelfie, minConfidenceOverride) {
  const { minConfidence: defaultMin } = getConfig();
  const minConfidence = Number.isFinite(minConfidenceOverride) ? minConfidenceOverride : defaultMin;

  const raw = await faceppRequest('/facepp/v3/compare', {
    image_base64_1: toBase64(referenceImage),
    image_base64_2: toBase64(liveSelfie)
  });

  const confidence = Number(raw?.confidence || 0);
  const matched = confidence >= minConfidence;

  return {
    matched,
    confidence,
    thresholds: raw?.thresholds || null,
    minConfidence,
    raw
  };
}

/**
 * Quick detect call to check if an image contains a clear face.
 * Returns { faceCount, faces, raw }.
 */
async function detectFace(imageInput) {
  const raw = await faceppRequest('/facepp/v3/detect', {
    image_base64: toBase64(imageInput)
  });

  const faces = Array.isArray(raw?.faces) ? raw.faces : [];
  return {
    faceCount: faces.length,
    faces,
    raw
  };
}

module.exports = {
  isConfigured,
  getConfig,
  compareFaces,
  detectFace
};
