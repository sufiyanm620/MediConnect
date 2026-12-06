export const profileImageLimit = 3 * 1024 * 1024;
export const profileImageTypes = ["image/jpeg", "image/png", "image/webp"];

function parseImageURL(value) {
  try {
    const url = new URL(value);
    if (!url.username && !url.password && (url.protocol === "https:" || url.protocol === "http:")) return url;
  } catch { /* Invalid URL. */ }
}

function localImage(value) {
  return /^\/(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(value);
}

export function isNewProfileImage(value) {
  if (!value || localImage(value)) return true;
  const url = parseImageURL(value);
  // External images remain browser requests. Never proxy arbitrary hosts.
  return Boolean(url && url.protocol === "https:" && !url.port && /\.[a-z]{2,}$/i.test(url.hostname) &&
    !/\.(?:local|localhost|internal)$/i.test(url.hostname));
}

export function profileImageSource(value, allowPreview = false) {
  if (typeof value !== "string") return undefined;
  if (localImage(value) || (allowPreview && value.startsWith("blob:"))) return value;
  return parseImageURL(value)?.href;
}

export function cloudinaryDelivery(value) {
  const url = parseImageURL(value);
  if (!url || url.origin !== "https://res.cloudinary.com" || url.search || url.hash) return null;
  return url.pathname.match(/^\/[\w-]+\/image\/upload\/v\d+\/.+/) ? url : null;
}
