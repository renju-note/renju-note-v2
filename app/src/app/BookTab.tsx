import type { BookTabState } from "@/app/useBookTab";
import { BookPanel } from "@/components/book/BookPanel";
import type { PointDto } from "@/engine/types";

export function BookTab({
  book,
  onPlayMove,
  onHoverMove,
}: {
  book: BookTabState;
  onPlayMove: (p: PointDto) => void;
  onHoverMove: (p: PointDto | null) => void;
}) {
  if (book.error !== null) {
    return (
      <p className="text-sm text-muted-foreground">
        Could not read the playbook: {book.error}
      </p>
    );
  }
  if (book.openings === null) return null;
  return (
    <BookPanel
      openings={book.openings}
      position={book.position}
      onPlay={onPlayMove}
      onHover={onHoverMove}
    />
  );
}
