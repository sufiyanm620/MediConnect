export class BodyTooLarge extends Error {}

export async function readBoundedBody(req, maxBytes) {
  if (Number(req.headers.get("content-length")) > maxBytes) throw new BodyTooLarge();
  const reader = req.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const buffers = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(buffers, size);
      size += value.byteLength;
      if (size > maxBytes) {
        // Do not wait for an oversized producer to finish sending data.
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      buffers.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function readJsonObject(req) {
  try {
    const value = JSON.parse((await readBoundedBody(req, 64 * 1024)).toString("utf8"));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
