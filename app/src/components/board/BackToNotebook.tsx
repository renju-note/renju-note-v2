import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

/** In portrait, where the tab bar is hidden, the way from another tab back
 * to the Notebook tab, whose buttons lead to the others. */
export function BackToNotebook({ onBack }: { onBack: () => void }) {
  return (
    <Button
      variant="secondary"
      aria-label="Back to Notebook"
      className="gap-1.5 rounded-full has-[>svg]:pr-3 has-[>svg]:pl-2.5"
      onClick={onBack}
    >
      <ArrowLeft />
      Back
    </Button>
  );
}
