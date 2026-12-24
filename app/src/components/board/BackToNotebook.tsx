import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TABS, type TabId } from "@/lib/tabs";

/** In portrait, where the tab bar is hidden, the way from another tab back
 * to the Notebook tab, whose buttons lead to the others; beside it, the icon
 * of the tab shown. */
export function BackToNotebook({
  tab,
  onBack,
}: {
  tab: Exclude<TabId, "notebook">;
  onBack: () => void;
}) {
  const { label, icon: Icon } = TABS.find((t) => t.id === tab)!;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Button
        variant="secondary"
        aria-label="Back to Notebook"
        className="gap-1.5 rounded-full has-[>svg]:pr-3 has-[>svg]:pl-2.5"
        onClick={onBack}
      >
        <ArrowLeft />
        Back
      </Button>
      <Icon role="img" aria-label={`${label} tab`} className="size-4 shrink-0" />
    </div>
  );
}
