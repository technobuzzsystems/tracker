const { randomInt, randomUUID, createHash } = require('node:crypto');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const sface = require('./sface.service');

const MAX_DISTANCE = 0.50;
const purposes = new Set(['in', 'out', 'supervisor', 'enroll', 'ess-in', 'ess-out', 'kiosk', 'bulk']);
const fieldAttendance = new Set(['in', 'out', 'supervisor']);

// PostgreSQL-backed challenge & replay store (safe across PM2 restarts & multi-worker cluster mode for 3k+ users).
let schemaReadyPromise = null;
let lastPruneMs = 0;

function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = db.query(`
      CREATE TABLE IF NOT EXISTS face_live_challenges (
        id UUID PRIMARY KEY,
        purpose VARCHAR(32) NOT NULL,
        steps JSONB NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_flc_expires ON face_live_challenges(expires_at);
      CREATE TABLE IF NOT EXISTS face_live_used_frames (
        sha256 CHAR(64) PRIMARY KEY,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_fluf_expires ON face_live_used_frames(expires_at);
    `).catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

async function pruneExpired() {
  const now = Date.now();
  if (now - lastPruneMs < 30000) return;
  lastPruneMs = now;
  try {
    await Promise.all([
      db.query('DELETE FROM face_live_challenges WHERE expires_at <= NOW()'),
      db.query('DELETE FROM face_live_used_frames WHERE expires_at <= NOW()')
    ]);
  } catch (err) {
    console.warn('[liveScan] prune warning:', err.message);
  }
}

function descriptor(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(d) && d.length === 128 && d.every(Number.isFinite) ? d : null;
  } catch { return null; }
}

function challengeSteps(purpose, supportsBlinkOnly) {
  if (supportsBlinkOnly && fieldAttendance.has(purpose)) return ['front', 'blink', 'front'];
  const moves = ['blink', randomInt(2) ? 'left' : 'right'];
  if (randomInt(2)) moves.reverse();
  return ['front', moves[0], 'front', moves[1], 'front'];
}

async function issue(purpose, supportsBlinkOnly = false) {
  if (purpose === 'login') throw new AppError('Use Password Login or OTP Login to sign in.', 410);
  if (!purposes.has(purpose)) throw new AppError('Choose a valid scan.', 400);
  if (!sface.isConfigured()) throw new AppError('Face scanner unavailable. Contact your supervisor.', 503);
  await ensureSchema();
  void pruneExpired();
  const id = randomUUID();
  const steps = challengeSteps(purpose, supportsBlinkOnly);
  await db.query(
    `INSERT INTO face_live_challenges (id, purpose, steps, expires_at)
     VALUES ($1::uuid, $2, $3::jsonb, NOW() + INTERVAL '90 seconds')`,
    [id, purpose, JSON.stringify(steps)]
  );
  return { id, steps };
}

async function consume(proof, purpose, photo) {
  await ensureSchema();
  const rawId = typeof proof?.id === 'string' ? proof.id.trim() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId)) {
    throw new AppError('Scan expired. Please scan again.', 400);
  }
  // Atomic single-use delete: works safely across all cluster workers & prevents race reuse.
  const delRes = await db.query(
    `DELETE FROM face_live_challenges
     WHERE id = $1::uuid AND purpose = $2 AND expires_at > NOW()
     RETURNING steps`,
    [rawId, purpose]
  );
  const item = delRes.rows[0];
  if (!item) {
    throw new AppError('Scan expired. Please scan again.', 400);
  }
  const steps = Array.isArray(item.steps) ? item.steps : JSON.parse(item.steps || '[]');
  const frames = proof.frames;
  if (!Array.isArray(frames) || frames.length !== steps.length || photo !== frames[0] ||
      frames.some(f => typeof f !== 'string' || f.length > 600000 || !f.startsWith('data:image/jpeg;base64,'))) {
    throw new AppError('Follow the camera instructions and scan again.', 400);
  }
  const hashes = frames.map(f => createHash('sha256').update(f).digest('hex'));
  if (new Set(hashes).size !== frames.length) {
    throw new AppError('Take a fresh live scan.', 400);
  }
  const insRes = await db.query(
    `INSERT INTO face_live_used_frames (sha256, expires_at)
     SELECT h, NOW() + INTERVAL '10 minutes'
     FROM UNNEST($1::char(64)[]) AS h
     ON CONFLICT (sha256) DO NOTHING
     RETURNING sha256`,
    [hashes]
  );
  if (insRes.rowCount !== hashes.length) {
    throw new AppError('Take a fresh live scan.', 400);
  }
  void pruneExpired();
  return { steps, frames };
}

async function verify(purpose, proof, photo, reference) {
  const challenge = await consume(proof, purpose, photo);
  if (purpose !== 'enroll' && !reference) throw new AppError('Ask your supervisor to register your face.', 403);
  const { threshold } = sface.getConfig();
  let result;
  try {
    result = await sface.checkLive({ ...challenge, reference, threshold });
  } catch (err) {
    if (err.status === 422) throw new AppError(challenge.steps.length === 3
      ? 'Show one face in good light and blink slowly once.'
      : 'Show one face in good light and follow the arrows. Scan again.', 422);
    throw new AppError('Face scanner unavailable. Try again or ask your supervisor.', 503);
  }
  if (result?.live !== true) throw new AppError('Live scan failed. Please try again.', 422);
  if (purpose === 'enroll') return;
  const score = result.score;
  if (result.matched !== true || !Number.isFinite(score) || score < threshold || score > 1.00001) {
    throw new AppError('Face did not match. Try again in good light.', 403);
  }
  return { score, confidence: Number((score * 100).toFixed(1)), distance: Number((1 - score).toFixed(4)) };
}

async function field(dbClient, employeeId, purpose, proof, photo) {
  const reference = await sface.getEmployeeReferencePhoto(dbClient, employeeId);
  return verify(purpose, proof, photo, reference);
}

module.exports = { descriptor, MAX_DISTANCE, issue, verify, field, ensureSchema };
