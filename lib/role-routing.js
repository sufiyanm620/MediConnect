export const roles = /** @type {const} */ (["patient", "doctor", "admin"]);

export const rolePages = {
  patient: { login: "/login", home: "/appointments" },
  doctor: { login: "/doctor/login", home: "/doctor/dashboard" },
  admin: { login: "/admin/login", home: "/admin/dashboard" },
};

function under(path, prefix) {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** @returns {typeof roles[number] | null} */
export function getPageRole(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (Object.values(rolePages).some(({ login }) => path === login) ||
      path === "/doctor/signup") return null;

  // The public /doctors tree contains both booking pages and doctor dashboard aliases.
  if (/^\/doctors\/[^/]+\/book$/.test(path)) return "patient";
  if (under(path, "/admin")) return "admin";
  if (["/doctor", "/doctors/dashboard", "/doctors/appointments", "/doctors/profile"]
    .some((prefix) => under(path, prefix))) return "doctor";
  if (["/appointments", "/my-appointments", "/profile", "/dashboard"]
    .some((prefix) => under(path, prefix))) return "patient";
  return null;
}

export function getLoginDestination(candidate, role, origin) {
  const fallback = rolePages[role].home;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//") ||
      candidate.includes("\\") ||
      [...candidate].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return fallback;

  try {
    const target = new URL(candidate, origin);
    if (target.origin !== origin) return fallback;
    const path = target.pathname;
    // Canonical path separators must be visible before classifying the destination.
    if (/%(?:2f|5c|25|00)/i.test(path)) return fallback;
    const targetRole = getPageRole(decodeURIComponent(path));
    const publicPage = ["/", "/doctors", "/about", "/contact"].includes(path) ||
      /^\/doctors\/[^/]+$/.test(path);
    if (targetRole !== role && (targetRole || !publicPage)) return fallback;
    return `${path}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}
