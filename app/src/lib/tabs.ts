import {
  BookOpen,
  Database,
  Goal,
  type LucideIcon,
  NotebookPen,
  Rocket,
} from "lucide-react";

/** The tabs beside the board (below it in portrait), each with the icon
 * that stands for it in the tab bar and on the toolbar. */
export const TABS = [
  { id: "notebook", label: "Notebook", icon: NotebookPen },
  { id: "playbook", label: "Playbook", icon: BookOpen },
  { id: "engine", label: "Engine", icon: Rocket },
  { id: "mate", label: "Mate", icon: Goal },
  { id: "database", label: "Database", icon: Database },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[];

export type TabId = (typeof TABS)[number]["id"];
