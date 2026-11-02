import type { ReactNode } from "react";
import type { ImportOutcome } from "@/import/importer";

/**
 * The contract every tool (Planets, Battles, …) implements. The shell owns the
 * playthrough, the import buttons and the URL; a tool owns its sidebar section,
 * its main view and the part of the URL hash after `#<id>/`.
 */
export interface FeatureProps {
  playthroughId: string;
  /** This tool's part of the URL hash, e.g. `battle=…` in `#battles/battle=…`. */
  path: string;
  go: (path: string) => void;
}

export interface Feature {
  id: string;
  label: string;
  /** Sidebar content under the tool tabs: a tree, filters, … */
  Nav?: (props: FeatureProps) => ReactNode;
  Main: (props: FeatureProps) => ReactNode;
  /** Where to land after an import while this tool is open, or null to stay put. */
  afterImport?: (outcomes: ImportOutcome[]) => Promise<string | null>;
}
