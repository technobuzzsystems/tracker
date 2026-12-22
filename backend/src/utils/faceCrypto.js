const crypto = require('crypto');

function getKey() {
  const secret = process.env.FACE_ENCRYPTION_KEY || process.env.JWT_SECRET || 'siddhivinayak-face-ref-key-change-in-prod';
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function encryptDescriptor(descriptor) {
  if (!descriptor) return null;
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(descriptor);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    alg: 'AES-256-GCM',
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptDescriptor(payload) {
  if (!payload) return null;
  if (Array.isArray(payload)) return payload; // Backward compatibility for legacy plaintext descriptors
  if (!payload.ciphertext || !payload.iv || !payload.tag) return null;
  try {
    const key = getKey();
    const iv = Buffer.from(payload.iv, 'base64');
    const tag = Buffer.from(payload.tag, 'base64');
    const ciphertext = Buffer.from(payload.ciphertext, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  } catch (_) {
    return null;
  }
}

function euclideanDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Number(a[i]) - Number(b[i]);
    sum += d * d;
  }
  return Math.sqrt(sum);
}

module.exports = { encryptDescriptor, decryptDescriptor, euclideanDistance };
