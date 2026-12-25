import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const COST: ScryptOptions = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 };
const LENGTH = 32;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((done, fail) =>
    scrypt(password.normalize("NFKC"), salt, LENGTH, COST, (error, key) => (error ? fail(error) : done(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await derive(password, salt)).toString("base64url")}`;
}

/** Does the same work when there is no account, so the answer takes as long either way. */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split("$");
  const known = scheme === "scrypt" && !!salt && !!key;
  const actual = await derive(password, known ? Buffer.from(salt, "base64url") : randomBytes(16));
  const expected = known ? Buffer.from(key, "base64url") : randomBytes(LENGTH);
  return timingSafeEqual(actual, expected) && known;
}
