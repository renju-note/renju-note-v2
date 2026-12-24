import type { RefObject } from "react";

/** The browser's file picker, opened by a click on `inputRef`. */
export function FileInput({
  inputRef,
  accept,
  onPick,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  accept: string;
  onPick: (file: File) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      className="hidden"
      accept={accept}
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onPick(file);
        // So that picking the same file again is a change too.
        e.target.value = "";
      }}
    />
  );
}
