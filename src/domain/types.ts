/** Records every tool shares: playthroughs and the saves imported into them. */

export interface Playthrough {
  id: string; // save-games subfolder, e.g. commonwealthofman_1251622081
  name: string; // empire name from the save's meta
  lastImportAt: number;
  /** Built from opened/dropped files, so the save-games folder name was unknown. */
  loose?: boolean;
}

export interface SaveRecord {
  id: string; // `${playthroughId}/${fileName}`
  playthroughId: string;
  fileName: string;
  lastModified: number;
  size: number;
  gameDate: string;
  importedAt: number;
  battleIds: string[];
  /** EXTRACT_VERSION of the import; older saves are re-read by "All new". */
  extractVersion?: number;
}
