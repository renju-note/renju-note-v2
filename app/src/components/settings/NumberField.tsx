import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/** A whole-number input that applies its value on Enter or blur, clamped to
 * `[min, max]`, and goes back to `value` when the text is not a number. */
export function NumberField({
  value,
  min,
  max,
  disabled,
  className,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  className?: string;
  onCommit: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const n = Number(text.replace(/[,_\s]/g, ""));
    if (text.trim() === "" || !Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(n)));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <Input
      inputMode="numeric"
      className={className}
      value={text}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setText(String(value));
      }}
    />
  );
}
