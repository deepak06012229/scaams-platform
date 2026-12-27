import crypto from 'node:crypto';
import * as argon2 from '@node-rs/argon2';

const ARGON2_OPTIONS: argon2.Options = {
  algorithm: argon2.Algorithm.Argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

export async function hashPasswordArgon2id(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPasswordArgon2id(
  hash: string,
  candidate: string,
): Promise<boolean> {
  try {
    return await argon2.verify(hash, candidate, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hmacSha256Hex(
  secretKey: string | Buffer,
  value: string | Buffer,
): string {
  return crypto.createHmac('sha256', secretKey).update(value).digest('hex');
}

export function randomTokenHex(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) {
    return false;
  }
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Normalizes a MAC/BSSID string and derives a keyed HMAC-SHA256 digest without
 * storing or logging raw hardware BSSID identifiers (Security Control G5).
 */
export function computeWifiBssidHmac(
  rawBssid: string,
  hexKey: string,
): string {
  const normalized = rawBssid.trim().toLowerCase().replace(/-/g, ':');
  return hmacSha256Hex(Buffer.from(hexKey, 'hex'), normalized);
}

export function encryptAes256Gcm(
  plaintext: string,
  keyHex: string,
): string {
  const key = Buffer.from(keyHex, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${authTag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptAes256Gcm(
  ciphertext: string,
  keyHex: string,
): string {
  const parts = ciphertext.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    Buffer.from(keyHex, 'hex'),
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
