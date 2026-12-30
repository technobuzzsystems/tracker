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
  const url = String(process.env.FACE_SERVICE_URL || '').trim().replace(/\/+$/, '');
  const threshold = Number(process.env.FACE_SERVICE_THRESHOLD || 0.363);
  const timeoutMs = Number(process.env.FACE_SERVICE_TIMEOUT_MS || 8000);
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
  try {
    const r = await db.query(
      `SELECT COALESCE(captures->0->>'photoData', captures->0->>'photoDataUrl', captures->0->>'photo') AS photo
       FROM face_enrollment_requests
       WHERE employee_id = $1 AND status = 'approved'
         AND COALESCE(captures->0->>'photoData', captures->0->>'photoDataUrl', captures->0->>'photo') IS NOT NULL
       ORDER BY reviewed_at DESC NULLS LAST, created_at DESC
       LIMIT 1`,
      [employeeId]
    );
    if (r.rows[0]?.photo && String(r.rows[0].photo).startsWith('data:image/')) {
      return r.rows[0].photo;
    }
  } catch (_) {}
  try {
    const t = await db.query(
      `SELECT photo_url FROM employee_face_templates WHERE employee_id = $1 AND status = 'approved' AND photo_url IS NOT NULL LIMIT 1`,
      [employeeId]
    );
    if (t.rows[0]?.photo_url && String(t.rows[0].photo_url).startsWith('data:image/')) {
      return t.rows[0].photo_url;
    }
  } catch (_) {}
  return null;
}

async function verifyEmployeeSelfie(db, employeeId, selfieDataUrl, thresholdOverride) {
  if (!isConfigured()) {
    return { used: false, reason: 'not_configured' };
  }
  if (!selfieDataUrl || typeof selfieDataUrl !== 'string' || !selfieDataUrl.startsWith('data:image/')) {
    return { used: false, reason: 'no_selfie_photo' };
  }
  const refPhoto = await getEmployeeReferencePhoto(db, employeeId);
  if (!refPhoto) {
    return { used: false, reason: 'no_reference_photo' };
  }
  const cmp = await compareFaces(refPhoto, selfieDataUrl, thresholdOverride);
  const score = Number(cmp?.score ?? 0);
  const threshold = Number(cmp?.threshold ?? getConfig().threshold);
  const confidence = Math.max(0, Math.min(100, Number((score * 100).toFixed(1))));
  const distance = Number(Math.max(0, 1 - score).toFixed(4));
  return {
    used: true,
    matched: Boolean(cmp?.matched),
    score,
    threshold,
    confidence,
    distance,
    metric: cmp?.metric || 'cosine',
    referenceFaceCount: cmp?.referenceFaceCount ?? 1,
    selfieFaceCount: cmp?.selfieFaceCount ?? 1
  };
}

module.exports = {
  isConfigured,
  getConfig,
  health,
  detectFace,
  compareFaces,
  getEmployeeReferencePhoto,
  verifyEmployeeSelfie
};
