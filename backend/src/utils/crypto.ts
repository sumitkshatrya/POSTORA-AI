import crypto from "crypto";
import { env } from "../config/env.js";

const ALGO = "aes-256-gcm";

function deriveKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret).digest();
}

function getPrimaryKey(): Buffer {
  return deriveKey(env.TOKEN_ENCRYPTION_KEY || env.JWT_SECRET);
}

export function encryptSecret(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getPrimaryKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptWithKey(cipherText: string, key: Buffer): string {
  const [ivHex, tagHex, dataHex] = cipherText.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Malformed encrypted token");
  }
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function decryptSecret(cipherText: string): string {
  try {
    return decryptWithKey(cipherText, getPrimaryKey());
  } catch (err) {
    // Allow seamless fallback decryption if TOKEN_ENCRYPTION_KEY was added after legacy JWT_SECRET encryption
    if (env.TOKEN_ENCRYPTION_KEY && env.TOKEN_ENCRYPTION_KEY !== env.JWT_SECRET) {
      return decryptWithKey(cipherText, deriveKey(env.JWT_SECRET));
    }
    throw err;
  }
}

export function signHmacState(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", env.JWT_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyHmacState<T extends Record<string, unknown>>(state: string): T {
  const [encoded, sig] = state.split(".");
  if (!encoded || !sig) {
    throw new Error("Invalid state format");
  }
  const expected = crypto.createHmac("sha256", env.JWT_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error("Invalid state signature");
  }
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
}
