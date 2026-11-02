import { useCallback, useEffect, useState } from "react";

/**
 * What the main pane shows, kept in the URL hash so a reload lands on the same view:
 * `#<feature>/<path>`, where the feature owns the path, or `#setup`.
 */
export interface Route {
  feature: string;
  path: string;
}

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, "");
  // Links from before the app had several tools.
  if (h.startsWith("battle=") || h.startsWith("group=")) return { feature: "battles", path: h };
  const slash = h.indexOf("/");
  return slash < 0
    ? { feature: h, path: "" }
    : { feature: h.slice(0, slash), path: h.slice(slash + 1) };
}

export function toHash(r: Route): string {
  return r.path ? `#${r.feature}/${r.path}` : `#${r.feature}`;
}

export function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = useCallback((r: Route) => {
    window.location.hash = toHash(r);
    setRoute(r);
  }, []);
  return [route, go];
}
