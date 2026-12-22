// Client-side avatar compression for the profile page (canvas + toBlob), so the server only ever
// receives a small, already-cropped image.

/**
 * Center-crop to a 256px square and encode it in the browser (quality 0.85): WebP where the browser can
 * encode it, JPEG otherwise — WebKit (every Safari) cannot encode WebP and hands back PNG instead.
 */
export async function encodeAvatar(file: File): Promise<{ blob: Blob; filename: string }> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bmp.close();
    throw new Error("canvas");
  }

  // toBlob answers PNG when it cannot encode the requested type, so the blob's own type is the proof.
  // WHY new Promise, not Promise.withResolvers: that needs Safari 17.4 / Firefox 121, above the app's floor.
  let blob: Blob | null = null;
  for (const type of ["image/webp", "image/jpeg"]) {
    if (type === "image/jpeg") {
      // JPEG has no alpha: paint white first so a transparent PNG does not turn black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 256, 256);
    }
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    if (blob?.type === type) break;
  }
  bmp.close();
  if (!blob || (blob.type !== "image/webp" && blob.type !== "image/jpeg")) throw new Error("image-encode");
  return { blob, filename: blob.type === "image/webp" ? "avatar.webp" : "avatar.jpg" };
}
