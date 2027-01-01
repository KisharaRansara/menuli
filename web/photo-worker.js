// Makes the chat-sized version of a photo away from the page, so scrolling and animations don't wait for it.
onmessage = async ({ data: { id, blob, px } }) => {
  try {
    const full = await createImageBitmap(blob), k = px / Math.max(full.width, full.height);
    if (k > .8) { full.close(); return postMessage({ id, blob: null }); } // small enough as it is
    const w = Math.round(full.width * k), h = Math.round(full.height * k), c = new OffscreenCanvas(w, h), g = c.getContext("2d");
    g.imageSmoothingQuality = "high"; g.drawImage(full, 0, 0, w, h); full.close();
    const small = await c.convertToBlob({ type: blob.type === "image/jpeg" ? "image/jpeg" : "image/webp", quality: .86 }); c.width = c.height = 0;
    postMessage({ id, blob: small.size < blob.size ? small : null });
  } catch { postMessage({ id, blob: null }); }
};
