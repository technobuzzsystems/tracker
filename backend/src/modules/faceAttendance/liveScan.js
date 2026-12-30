const { randomInt, randomUUID, createHash } = require('node:crypto');
const AppError = require('../../utils/AppError');
const sface = require('./sface.service');

const MAX_DISTANCE = 0.50;
const purposes = new Set(['login', 'in', 'out', 'supervisor', 'enroll', 'ess-in', 'ess-out', 'kiosk', 'bulk']);
const pending = new Map();
const used = new Map();

function descriptor(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(d) && d.length === 128 && d.every(Number.isFinite) ? d : null;
  } catch { return null; }
}

function prune(map, now) {
  for (const [key, item] of map) {
    if (item.expires > now) break;
    map.delete(key);
  }
}

// The API runs in one process. Keep no biometric images in the challenge store.
function issue(purpose) {
  if (!purposes.has(purpose)) throw new AppError('Choose a valid scan.', 400);
  if (!sface.isConfigured()) throw new AppError('Face scanner unavailable. Contact your supervisor.', 503);
  const now = Date.now();
  prune(pending, now);
  if (pending.size >= 4096) throw new AppError('Scanner busy. Try again.', 429);
  const id = randomUUID();
  const moves = ['blink', randomInt(2) ? 'left' : 'right'];
  if (randomInt(2)) moves.reverse();
  const steps = ['front', moves[0], 'front', moves[1], 'front'];
  pending.set(id, { purpose, steps, expires: now + 90000 });
  return { id, steps };
}

function consume(proof, purpose, photo) {
  const item = pending.get(proof?.id);
  const now = Date.now();
  if (!item || item.expires <= now || item.purpose !== purpose) {
    throw new AppError('Scan expired. Please scan again.', 400);
  }
  pending.delete(proof.id);
  const frames = proof.frames;
  if (!Array.isArray(frames) || frames.length !== 5 || photo !== frames[0] ||
      frames.some(f => typeof f !== 'string' || f.length > 600000 || !f.startsWith('data:image/jpeg;base64,'))) {
    throw new AppError('Follow the camera instructions and scan again.', 400);
  }
  prune(used, now);
  const hashes = frames.map(f => createHash('sha256').update(f).digest('hex'));
  if (hashes.some(h => used.has(h)) || new Set(hashes).size !== frames.length) {
    throw new AppError('Take a fresh live scan.', 400);
  }
  if (used.size >= 50000) throw new AppError('Scanner busy. Try again.', 429);
  hashes.forEach(h => used.set(h, { expires: now + 600000 }));
  return { steps: item.steps, frames };
}

async function verify(purpose, proof, photo, reference) {
  const challenge = consume(proof, purpose, photo);
  if (purpose !== 'enroll' && !reference) throw new AppError('Ask your supervisor to register your face.', 403);
  const { threshold } = sface.getConfig();
  let result;
  try {
    result = await sface.checkLive({ ...challenge, reference, threshold });
  } catch (err) {
    if (err.status === 422) throw new AppError('Show one face in good light and follow the arrows. Scan again.', 422);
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

async function field(db, employeeId, purpose, proof, photo) {
  const reference = await sface.getEmployeeReferencePhoto(db, employeeId);
  return verify(purpose, proof, photo, reference);
}

module.exports = { descriptor, MAX_DISTANCE, issue, verify, field };
