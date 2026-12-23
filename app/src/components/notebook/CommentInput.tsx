import type { ComponentProps } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** A text field of one line that grows with what is typed in it. */
export function CommentInput({
  className,
  value,
  ...props
}: Omit<ComponentProps<typeof Textarea>, "value" | "rows"> & {
  value: string;
}) {
  return (
    // An unseen copy of the text in the same grid cell sets the height, as
    // not every webview has `field-sizing: content`.
    <div className="grid min-w-0 flex-1 *:[grid-area:1/1]">
      <div
        aria-hidden="true"
        data-slot="textarea-copy"
        className="invisible min-w-0 border px-3 py-2 text-base wrap-break-word whitespace-pre-wrap md:text-sm"
      >
        {/* The space gives a last, empty line its height. */}
        {`${value} `}
      </div>
      <Textarea
        rows={1}
        value={value}
        className={cn(
          "field-sizing-fixed min-h-0 min-w-0 resize-none overflow-hidden text-foreground",
          className,
        )}
        {...props}
      />
    </div>
  );
}
