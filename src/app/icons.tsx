// The game's icons, decoded from the install in Setup and kept in IndexedDB. Every tool reads
// them through this context: sprite names (GFX_text_crime), `res:<resource>`, `district:<type>`
// and `job:<job type>`.
// Their colours (`res:minerals` → red) come the same way, for charts in the game's colours.
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { db } from "@/db/schema";

export const IconsContext = createContext<ReadonlyMap<string, string>>(new Map());

const ColoursContext = createContext<ReadonlyMap<string, string>>(new Map());

const NO_COLOURS: ReadonlyMap<string, string> = new Map();

export function IconsProvider({ children }: { children: ReactNode }) {
  const rows = useLiveQuery(() => db.icons.toArray(), [], []);
  const icons = useMemo(() => new Map(rows.map((r) => [r.sprite, r.dataUrl])), [rows]);
  const colourRow = useLiveQuery(() => db.gamedata.get("colours"), []);
  const colours = colourRow?.id === "colours" ? colourRow.entries : NO_COLOURS;
  return (
    <IconsContext.Provider value={icons}>
      <ColoursContext.Provider value={colours}>{children}</ColoursContext.Provider>
    </IconsContext.Provider>
  );
}

/** Icon id → its colour (`res:minerals` → `#e04a48`); empty until the game data has them. */
export const useIconColours = () => useContext(ColoursContext);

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
