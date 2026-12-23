import { TOGGLE_ON_CLASS } from "@/components/common/button-styles";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import type { DatabaseInfoDto } from "@/engine/types";
import { cn } from "@/lib/utils";
import { Stone } from "@/components/common/Stone";
import {
  DEFAULT_DATABASE_FILTERS,
  RULE_CATEGORIES,
  type DatabaseFilters,
  type DecidedResult,
  type RuleFilter,
} from "./useDatabase";

const RESULTS: { value: DecidedResult; label: string; short: string }[] = [
  { value: "black", label: "Black wins", short: "Black" },
  { value: "draw", label: "Draw", short: "Draw" },
  { value: "white", label: "White wins", short: "White" },
];

/** A toggle of a group, joined to its neighbours. */
const GROUPED =
  "rounded-none first:rounded-l-md last:rounded-r-md not-first:-ml-px";

/** Whether the detailed conditions (rule, years, results) are set apart
 * from the defaults. */
export function detailedConditionsSet(f: DatabaseFilters): boolean {
  const d = DEFAULT_DATABASE_FILTERS;
  return (
    f.rule !== d.rule ||
    f.yearFrom.trim() !== d.yearFrom ||
    f.yearTo.trim() !== d.yearTo ||
    f.results.length > 0
  );
}

/** The Database tab's detailed conditions, one a line: the rule, the
 * years and the results. */
export function DatabaseConditions({
  info,
  filters: f,
  onChangeFilters,
}: {
  info: DatabaseInfoDto;
  filters: DatabaseFilters;
  onChangeFilters: (f: DatabaseFilters) => void;
}) {
  const set = (patch: Partial<DatabaseFilters>) =>
    onChangeFilters({ ...f, ...patch });
  const rules = info.rules.filter((r) => r.games > 0);
  /** RenjuNet's categories of rules, offered where some game has one. */
  const categories = RULE_CATEGORIES.filter((c) =>
    rules.some((r) => r.category === c.category),
  );
  const from = Number.parseInt(f.yearFrom, 10);
  const to = Number.parseInt(f.yearTo, 10);
  return (
    <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-2 rounded-md border p-3 text-sm">
      <span className="text-muted-foreground">Rule</span>
      <Select
        value={f.rule}
        onValueChange={(rule) => set({ rule: rule as RuleFilter })}
      >
        <SelectTrigger size="sm" className="w-full min-w-0" aria-label="Rule">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          <SelectGroup>
            <SelectItem value="all">All rules</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            {rules.map((r) => (
              <SelectItem key={r.id} value={String(r.id)}>
                {r.name} ({r.games.toLocaleString()})
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      <span className="text-muted-foreground">Years</span>
      <div className="flex min-w-0 items-center gap-2">
        <YearSelect
          label="From the year"
          none="From"
          years={info.years.filter((y) => !(y > to))}
          value={f.yearFrom}
          onChange={(yearFrom) => set({ yearFrom })}
        />
        –
        <YearSelect
          label="To the year"
          none="To"
          years={info.years.filter((y) => !(y < from))}
          value={f.yearTo}
          onChange={(yearTo) => set({ yearTo })}
        />
      </div>

      <span className="text-muted-foreground">Result</span>
      <div role="group" aria-label="Result" className="flex min-w-0">
        {RESULTS.map((r) => (
          <Toggle
            key={r.value}
            variant="outline"
            size="sm"
            className={cn("min-w-0 flex-1 px-2", GROUPED, TOGGLE_ON_CLASS)}
            aria-label={r.label}
            pressed={f.results.includes(r.value)}
            onPressedChange={(on) =>
              set({
                results: on
                  ? RESULTS.map((x) => x.value).filter(
                      (v) => v === r.value || f.results.includes(v),
                    )
                  : f.results.filter((v) => v !== r.value),
              })
            }
          >
            <Stone color={r.value} />
            {/* Where it is narrow, without "wins". */}
            <span className="truncate max-sm:hidden">{r.label}</span>
            <span className="truncate sm:hidden">{r.short}</span>
          </Toggle>
        ))}
      </div>
    </div>
  );
}

/** The value of the item for no year: an item's cannot be empty. */
const NO_YEAR = "none";

/** One end of the years; `none` is what it shows without one. */
function YearSelect({
  label,
  none,
  years,
  value,
  onChange,
}: {
  label: string;
  none: string;
  years: number[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      value={value || NO_YEAR}
      onValueChange={(v) => onChange(v === NO_YEAR ? "" : v)}
    >
      <SelectTrigger size="sm" className="min-w-0 flex-1" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={NO_YEAR}>{none}</SelectItem>
        {years.map((y) => (
          <SelectItem key={y} value={String(y)}>
            {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
