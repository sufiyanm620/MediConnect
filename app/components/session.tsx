"use client";

import { useEffect, useState } from "react";
import { clearLegacyAuthStorage } from "@/lib/browser-session";
import { roles } from "@/lib/role-routing";

type Role = (typeof roles)[number];

export function LegacyAuthCleanup() {
  useEffect(clearLegacyAuthStorage, []);
  return null;
}

export function useVerifiedRole(expected: Role | null) {
  const [session, setSession] = useState<{ expected: Role | null; role: Role | null } | null>(null);

  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const query = expected ? `?role=${expected}` : "";
      fetch(`/api/auth/session${query}`, { cache: "no-store", signal })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => {
          if (!signal.aborted) setSession({ expected, role: roles.includes(data?.role) ? data.role : null });
        })
        .catch(() => {
          if (!signal.aborted) setSession({ expected, role: null });
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      controller?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [expected]);

  return session?.expected === expected ? session.role : null;
}
