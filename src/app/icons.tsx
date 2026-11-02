// The game's icons, decoded from the install in Setup and kept in IndexedDB. Every tool reads
// them through this context: sprite names (GFX_text_crime), `res:<resource>` and `district:<type>`.
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { db } from "@/db/schema";

export const IconsContext = createContext<ReadonlyMap<string, string>>(new Map());

export function IconsProvider({ children }: { children: ReactNode }) {
  const rows = useLiveQuery(() => db.icons.toArray(), [], []);
  const icons = useMemo(() => new Map(rows.map((r) => [r.sprite, r.dataUrl])), [rows]);
  return <IconsContext.Provider value={icons}>{children}</IconsContext.Provider>;
}

/** An icon by id, or `fallback` (default: nothing) when it isn't loaded. */
export function GameIcon({
  id,
  title,
  className = "gicon",
  fallback = null,
}: {
  id: string;
  title?: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const src = useContext(IconsContext).get(id);
  if (!src) return <>{fallback}</>;
  return <img className={className} src={src} alt={title ?? ""} title={title} />;
}
