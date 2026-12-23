import type { ComponentProps, ReactNode } from "react";
import { TOGGLE_ON_CLASS } from "@/components/common/button-styles";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** `children`, a control, with a tooltip. The span around it keeps the
 * tooltip while the control is disabled, and the tooltip's data-state off a
 * toggle, whose own data-state="on" colours it. */
function WithTooltip({
  tooltip,
  children,
}: {
  tooltip: ReactNode;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="flex">{children}</span>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

/** A button with a tooltip, disabled or not. */
export function TooltipButton({
  tooltip,
  ...props
}: ComponentProps<typeof Button> & { tooltip: ReactNode }) {
  return (
    <WithTooltip tooltip={tooltip}>
      <Button {...props} />
    </WithTooltip>
  );
}

/** An outline icon button, named by its tooltip unless `label` is given. */
export function IconButton({
  tooltip,
  label = tooltip,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "aria-label"> & {
  tooltip: string;
  label?: string;
}) {
  return (
    <TooltipButton
      tooltip={tooltip}
      variant="outline"
      size="icon"
      aria-label={label}
      {...props}
    />
  );
}

/** An outline icon toggle, named by its tooltip unless `label` is given. */
export function IconToggle({
  tooltip,
  label = tooltip,
  className,
  ...props
}: Omit<ComponentProps<typeof Toggle>, "variant" | "aria-label"> & {
  tooltip: string;
  label?: string;
}) {
  return (
    <WithTooltip tooltip={tooltip}>
      <Toggle
        variant="outline"
        aria-label={label}
        className={cn(TOGGLE_ON_CLASS, className)}
        {...props}
      />
    </WithTooltip>
  );
}
