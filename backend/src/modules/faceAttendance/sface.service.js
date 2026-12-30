/**
 * Client helper for the local YuNet (detection) + SFace (recognition) Python microservice.
 * Zero extra npm packages required (uses built-in fetch).
 *
 * Env vars:
 *   FACE_SERVICE_URL=http://127.0.0.1:8001
 *   FACE_SERVICE_THRESHOLD=0.363
 *   FACE_SERVICE_TIMEOUT_MS=8000
 */

function getConfig() {
  const url = String(process.env.FACE_SERVICE_URL ?? 'http://127.0.0.1:8001').trim().replace(/\/+$/, '');
  const threshold = Number(process.env.FACE_SERVICE_THRESHOLD || 0.363);
  const timeoutMs = Number(process.env.FACE_SERVICE_TIMEOUT_MS || 8000);
  if (!(threshold > 0 && threshold < 1) || !(timeoutMs > 0 && timeoutMs <= 30000)) throw new Error('Invalid face service configuration');
  return { url, threshold, timeoutMs };
}

function isConfigured() {
  return Boolean(getConfig().url);
}

async function request(path, options = {}) {
  const { url, timeoutMs } = getConfig();
  if (!url) {
    throw new Error('FACE_SERVICE_URL is not configured.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${url}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: controller.signal
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(json?.detail || `Face service HTTP ${res.status}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function health() {
  return request('/health', { method: 'GET' });
}

async function detectFace(imageBase64) {
  return request('/detect', {
    method: 'POST',
    body: JSON.stringify({ image: imageBase64 })
  });
}

async function compareFaces(referenceImageBase64, liveSelfieBase64, thresholdOverride) {
  const { threshold: defaultThreshold } = getConfig();
  const threshold = Number.isFinite(thresholdOverride) ? thresholdOverride : defaultThreshold;

  return request('/compare', {
    method: 'POST',
    body: JSON.stringify({
      image1: referenceImageBase64,
      image2: liveSelfieBase64,
      threshold
    })
  });
}

async function getEmployeeReferencePhoto(db, employeeId) {
  if (!db || !employeeId) return null;
  const { rows } = await db.query(
    `SELECT COALESCE(captures->0->>'photoData', captures->0->>'photoDataUrl', captures->0->>'photo') AS photo
     FROM face_enrollment_requests WHERE employee_id=$1 AND status='approved'
     ORDER BY reviewed_at DESC NULLS LAST, created_at DESC LIMIT 1`, [employeeId]);
  // Never replace a missing field reference with an unrelated self-service enrollment.
  return rows[0]?.photo || null;
}

function checkLive(data) {
  return request('/live', { method: 'POST', body: JSON.stringify(data) });
}

module.exports = {
  isConfigured,
  getConfig,
  health,
  detectFace,
  compareFaces,
  getEmployeeReferencePhoto,
  checkLive
};
