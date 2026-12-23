import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** A menu of the toolbar under the board: it opens above its button, an
 * outline one with a tooltip. */
export function ToolbarMenu({
  button,
  tooltip,
  align,
  children,
}: {
  /** The button's props, its children included. */
  button: ComponentProps<typeof Button>;
  tooltip: ReactNode;
  align: "start" | "end";
  /** The menu's items. */
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" {...button} />
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align={align} side="top">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A labelled group of a menu in which one item is chosen. */
export function MenuChoice<T extends string>({
  label,
  items,
  value,
  onSelect,
}: {
  label: string;
  items: readonly { id: T; label: string; icon?: ReactNode }[];
  value: T;
  onSelect: (id: T) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(id) => onSelect(id as T)}
      >
        {items.map((item) => (
          <DropdownMenuRadioItem key={item.id} value={item.id}>
            {item.icon}
            {item.label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

/** Options and Actions: square with the icon alone, the label beside it
 * where the toolbar is wide enough. */
export const LABELLED_ICON_BUTTON =
  "w-9 has-[>svg]:px-0 @md:w-auto @md:has-[>svg]:px-3";
export const BUTTON_LABEL = "hidden @md:inline";
