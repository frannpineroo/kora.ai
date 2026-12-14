import { createHash } from "node:crypto";

/** SHA-256 en hex, para no resumir dos veces el mismo archivo. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
