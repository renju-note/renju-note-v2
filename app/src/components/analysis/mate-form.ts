import type { MateQueryDto, PlayerDto, SolveModeDto } from "@/engine/types";
import { solveModeLabel } from "@/lib/mate";

/** Who attacks: the side to move of the position shown, or a colour. */
export type MateAttacker = "auto" | PlayerDto;

export const MATE_ATTACKERS: readonly { id: MateAttacker; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "black", label: "Black" },
  { id: "white", label: "White" },
];

/** The Mate tab's form, kept by the caller so that it survives tab switches. */
export interface MateForm {
  mode: SolveModeDto;
  attacker: MateAttacker;
  vcfLimit: string;
  vctLimit: string;
  threatLimit: string;
  maxNodes: string;
  timeSec: string;
  shortest: boolean;
  dropRedundantFour: boolean;
}

export const DEFAULT_MATE_FORM: MateForm = {
  mode: "vctDfpns",
  attacker: "auto",
  vcfLimit: "100",
  vctLimit: "20",
  threatLimit: "5",
  maxNodes: "",
  timeSec: "10",
  shortest: false,
  dropRedundantFour: false,
};

/** The query `form` asks on a position with `turn` to move, or an error. */
export function mateQueryOf(
  form: MateForm,
  turn: PlayerDto,
): MateQueryDto | string {
  const depth = (label: string, text: string): number | string => {
    const n = Number(text);
    return Number.isInteger(n) && n >= 0 && n <= 255
      ? n
      : `${label} must be an integer from 0 to 255`;
  };
  const optional = (label: string, text: string, scale: number) => {
    if (text.trim() === "") return null;
    const n = Number(text);
    return Number.isFinite(n) && n > 0
      ? Math.round(n * scale)
      : `${label} must be positive, or empty for none`;
  };
  const vcf = form.mode === "vcf";
  const limit = depth("Limit", vcf ? form.vcfLimit : form.vctLimit);
  const threatLimit = depth("Threat limit", form.threatLimit);
  const maxNodes = optional("Max nodes", form.maxNodes, 1);
  const timeMs = optional("Time", form.timeSec, 1000);
  for (const v of [limit, threatLimit, maxNodes, timeMs]) {
    if (typeof v === "string") return v;
  }
  return {
    mode: form.mode,
    attacker: form.attacker === "auto" ? turn : form.attacker,
    limit: limit as number,
    threatLimit: threatLimit as number,
    maxNodes: maxNodes as number | null,
    timeMs: timeMs as number | null,
    shortest: form.shortest,
    dropRedundantFour: form.dropRedundantFour,
  };
}

/** One row of the parameters: a text field, or `shortest`'s checkbox. */
export type MateParamRow = {
  name: string;
  summary: string;
  disabled?: boolean;
} & (
  | {
      kind: "text";
      value: string;
      defaultValue: string;
      placeholder?: string;
      set: (v: string) => void;
    }
  | {
      kind: "check";
      value: boolean;
      defaultValue: boolean;
      set: (v: boolean) => void;
    }
);

/** The solver's parameters as rows, those `form`'s mode does not use
 * disabled. */
export function mateParamRows(
  form: MateForm,
  onChangeForm: (form: MateForm) => void,
): MateParamRow[] {
  const set = (patch: Partial<MateForm>) => onChangeForm({ ...form, ...patch });
  const vcf = form.mode === "vcf";
  const d = DEFAULT_MATE_FORM;
  return [
    {
      kind: "check",
      name: "shortest",
      summary: "The mate at the smallest limit; costs further searches",
      value: form.shortest,
      defaultValue: d.shortest,
      set: (shortest) => set({ shortest }),
    },
    {
      kind: "check",
      name: "drop_redundant_four",
      summary:
        "Drop the attacker's fours the mate does not need from its moves",
      value: form.dropRedundantFour,
      defaultValue: d.dropRedundantFour,
      set: (dropRedundantFour) => set({ dropRedundantFour }),
    },
    {
      kind: "text",
      name: "limit",
      summary: `Attacker moves in the main line, for ${solveModeLabel(form.mode)}`,
      value: vcf ? form.vcfLimit : form.vctLimit,
      defaultValue: vcf ? d.vcfLimit : d.vctLimit,
      set: (v) => set(vcf ? { vcfLimit: v } : { vctLimit: v }),
    },
    {
      kind: "text",
      name: "threat",
      summary: vcf
        ? "Not used by VCF"
        : "Attacker moves in the VCF that tells a threat from an ordinary move",
      value: form.threatLimit,
      defaultValue: d.threatLimit,
      disabled: vcf,
      set: (threatLimit) => set({ threatLimit }),
    },
    {
      kind: "text",
      name: "seconds",
      summary: "Time limit; empty for none",
      value: form.timeSec,
      defaultValue: d.timeSec,
      placeholder: "none",
      set: (timeSec) => set({ timeSec }),
    },
    {
      kind: "text",
      name: "nodes",
      summary: "Node limit; empty for none",
      value: form.maxNodes,
      defaultValue: d.maxNodes,
      placeholder: "none",
      set: (maxNodes) => set({ maxNodes }),
    },
  ];
}

/** Whether a row in use is off its default. */
export function rowIsChanged(r: MateParamRow): boolean {
  return !r.disabled && r.value !== r.defaultValue;
}

/** Some parameter that `form`'s mode uses is off its default. */
export function mateParamsChanged(form: MateForm): boolean {
  return mateParamRows(form, () => {}).some(rowIsChanged);
}

/** `form` with the parameters back to their defaults, its mode and
 * attacker kept. */
export function resetMateParams(form: MateForm): MateForm {
  return { ...DEFAULT_MATE_FORM, mode: form.mode, attacker: form.attacker };
}
