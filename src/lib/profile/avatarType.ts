/**
 * The image type from its magic bytes — WebP is "RIFF" .... "WEBP", JPEG starts with FF D8 FF — or null
 * for anything else. The upload path never trusts the declared mime type.
 */
export function avatarType(bytes: Uint8Array): "image/webp" | "image/jpeg" | null {
  const ascii = (start: number, end: number) => new TextDecoder("latin1").decode(bytes.slice(start, end));
  if (bytes.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
