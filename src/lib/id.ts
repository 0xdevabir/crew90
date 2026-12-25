import { createHash, randomBytes } from "node:crypto";

/** 128 random bits. */
export const newId = () => randomBytes(16).toString("hex");
/** 256 random bits, for sessions and personal links. Only the hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
