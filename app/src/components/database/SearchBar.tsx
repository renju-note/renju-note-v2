import type { ReactNode } from "react";
import { Grid3x3, SearchX, SlidersHorizontal } from "lucide-react";
import { PURPLE_BUTTON_CLASS } from "@/components/common/button-styles";
import { IconButton, IconToggle } from "@/components/common/TooltipButton";
import type { DatabaseSuggestionDto } from "@/engine/types";
import { cn } from "@/lib/utils";
import { detailedConditionsSet } from "./DatabaseConditions";
import { DatabaseTagsInput } from "./DatabaseTagsInput";
import {
  DEFAULT_DATABASE_FILTERS,
  filtersAreDefault,
  type DatabaseFilters,
} from "./useDatabase";

/** The search box, between the position's toggle and the buttons of the
 * detailed conditions and of Reset. */
export function SearchBar({
  menu,
  filters,
  onChangeFilters,
  onSuggest,
  showConditions,
  onToggleConditions,
}: {
  /** The file's menu, at the start of the row. */
  menu: ReactNode;
  filters: DatabaseFilters;
  onChangeFilters: (f: DatabaseFilters) => void;
  /** Up to `limit` players and tournaments whose names hold `text`. */
  onSuggest: (text: string, limit: number) => Promise<DatabaseSuggestionDto[]>;
  /** Whether the detailed conditions are shown under the search box. */
  showConditions: boolean;
  onToggleConditions: (show: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-1.5">
      {menu}
      <IconToggle
        tooltip={
          filters.usePosition
            ? "Position: the games that reach the board's position"
            : "Position: off, the games in any position"
        }
        pressed={filters.usePosition}
        onPressedChange={(usePosition) =>
          onChangeFilters({ ...filters, usePosition })
        }
      >
        <Grid3x3 />
      </IconToggle>
      <div className="min-w-0 flex-1">
        <DatabaseTagsInput
          tags={filters.tags}
          onChangeTags={(tags) => onChangeFilters({ ...filters, tags })}
          onSuggest={onSuggest}
        />
      </div>
      <IconButton
        tooltip={
          showConditions
            ? "Hide the rule, years and result"
            : "Rule, years and result"
        }
        aria-expanded={showConditions}
        // Purple while some condition is set, shown or not.
        className={cn(detailedConditionsSet(filters) && PURPLE_BUTTON_CLASS)}
        onClick={() => onToggleConditions(!showConditions)}
      >
        <SlidersHorizontal />
      </IconButton>
      <IconButton
        tooltip="Reset the search conditions"
        disabled={filtersAreDefault(filters)}
        onClick={() => onChangeFilters(DEFAULT_DATABASE_FILTERS)}
      >
        <SearchX />
      </IconButton>
    </div>
  );
}
