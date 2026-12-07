import crypto from "crypto";

const ALGO = "aes-256-gcm";

function getEncryptionKey(): Buffer {
  const hexKey = process.env.MOBILE_ENCRYPTION_KEY;
  if (!hexKey || hexKey.length !== 64) {
    throw new Error("MOBILE_ENCRYPTION_KEY must be a 64-character hex string (32 bytes).");
  }
  return Buffer.from(hexKey, "hex");
}

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length !== 10) {
    throw new Error("Mobile number must be a valid 10-digit Indian number.");
  }
  return digits;
}

export function hashMobile(normalizedMobile: string): string {
  const secret = process.env.MOBILE_HMAC_SECRET;
  if (!secret) {
    throw new Error("MOBILE_HMAC_SECRET is not configured.");
  }
  return crypto.createHmac("sha256", secret).update(normalizedMobile).digest("hex");
}

export function encryptMobile(normalizedMobile: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(normalizedMobile, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptMobile(payload: string): string {
  const key = getEncryptionKey();
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted mobile payload format.");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskMobile(normalizedMobile: string): string {
  if (normalizedMobile.length !== 10) return "******";
  return `${normalizedMobile.slice(0, 2)}XXXXXX${normalizedMobile.slice(8)}`;
}