"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

export async function requestJson<T>(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(typeof data?.error === "string" ? data.error : "Request failed. Try again.");
  return { data: data as T, response };
}

export function useJsonResource<T>(url: string) {
  const [version, setVersion] = useState(0);
  const key = `${url}:${version}`;
  const [result, setResult] = useState<{ key: string; data?: T; response?: Response; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    requestJson<T>(url, { signal: controller.signal })
      .then((value) => { if (!controller.signal.aborted) setResult({ key, ...value }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, error: error.message || "Unable to load records." }); });
    return () => controller.abort();
  }, [url, key]);
  const current = result?.key === key ? result : undefined;
  return { ...current, loading: !current, refresh: () => setVersion((value) => value + 1) };
}

export function useListPage<T>(url: string) {
  const [navigation, setNavigation] = useState<{ url: string; history: string[] }>({ url, history: [] });
  if (navigation.url !== url) setNavigation({ url, history: [] });
  const history = navigation.url === url ? navigation.history : [];
  const after = history.at(-1);
  const resource = useJsonResource<T[] | { items: T[]; specialties?: string[] }>(after
    ? `${url}${url.includes("?") ? "&" : "?"}after=${encodeURIComponent(after)}` : url);
  const data = resource.data;
  const cursor = resource.response?.headers.get("X-Next-Cursor");
  return {
    ...resource,
    items: Array.isArray(data) ? data : data?.items || [],
    specialties: Array.isArray(data) ? undefined : data?.specialties,
    number: history.length + 1,
    previous: history.length ? () => setNavigation({ url, history: history.slice(0, -1) }) : undefined,
    next: cursor ? () => setNavigation({ url, history: [...history, cursor] }) : undefined,
  };
}

export function PageControls({ loading, number, next, previous }: {
  loading: boolean; number: number; next?: () => void; previous?: () => void;
}) {
  if (!next && !previous) return null;
  return <nav className="mt-4 flex items-center gap-3" aria-label="List pagination">
    <button type="button" className="outline-button compact-button" aria-label="Previous page" title="Previous page" disabled={loading || !previous} onClick={previous}><ChevronLeft size={18} /></button>
    <span>Page {number}</span>
    <button type="button" className="outline-button compact-button" aria-label="Next page" title="Next page" disabled={loading || !next} onClick={next}><ChevronRight size={18} /></button>
  </nav>;
}

export function LoadError({ error, refresh }: { error?: string; refresh: () => void }) {
  if (!error) return null;
  return <p className="form-status error" role="alert">{error}{" "}<button type="button" onClick={refresh} className="outline-button compact-button">Retry</button></p>;
}
