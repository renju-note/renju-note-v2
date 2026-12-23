import {
  mateParamRows,
  rowIsChanged,
  type MateForm,
} from "@/components/analysis/mate-form";
import { ParamName } from "@/components/settings/ParamName";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** The solver's parameters, in a frame under the Mate tab's top row, laid
 * out like the Settings' Parameters. */
export function MateParams({
  form,
  onChangeForm,
}: {
  form: MateForm;
  onChangeForm: (form: MateForm) => void;
}) {
  const rows = mateParamRows(form, onChangeForm);
  return (
    <section
      className="rounded-md border p-3"
      aria-label="Mate solver parameters"
    >
      {/* Three rows of two, each cell a label at the left and its field at
        the right: the switches, the limits, then the budgets. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map((r) => (
          <div key={r.name} className="flex min-w-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    "min-w-0 flex-1 font-mono text-xs leading-tight wrap-anywhere",
                    rowIsChanged(r) &&
                      "font-semibold text-blue-700 dark:text-blue-300",
                    r.disabled && "text-muted-foreground",
                  )}
                >
                  <ParamName name={r.name} />
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{r.summary}</TooltipContent>
            </Tooltip>
            {r.kind === "text" ? (
              <Input
                inputMode="numeric"
                className="h-7 w-16 shrink-0 pointer-coarse:px-1.5 text-right font-mono text-xs md:text-xs"
                value={r.value}
                placeholder={r.placeholder}
                disabled={r.disabled}
                onChange={(e) => r.set(e.target.value)}
              />
            ) : (
              <span className="flex h-7 shrink-0 items-center">
                <Switch
                  aria-label={r.name}
                  checked={r.value}
                  onCheckedChange={r.set}
                />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
