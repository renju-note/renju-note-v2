import type { DatabaseTabState } from "@/app/useDatabaseTab";
import { DatabaseMenu } from "@/components/database/DatabaseMenu";
import { DatabasePanel } from "@/components/database/DatabasePanel";
import type { PointDto } from "@/engine/types";

export function DatabaseTab({
  database,
  onPlayMove,
  onHoverMove,
}: {
  database: DatabaseTabState;
  onPlayMove: (p: PointDto) => void;
  onHoverMove: (p: PointDto | null) => void;
}) {
  const { info } = database;
  return (
    <DatabasePanel
      menu={
        info !== null && (
          <DatabaseMenu
            file={{ name: database.name, games: info.games, date: info.date }}
            opening={database.opening}
            onOpen={database.open}
            onClose={() => {
              database.closePreview();
              onHoverMove(null);
              database.close();
            }}
          />
        )
      }
      info={info}
      opening={database.opening}
      filters={database.filters}
      onChangeFilters={database.setFilters}
      onSuggest={database.suggest}
      showConditions={database.showConditions}
      onToggleConditions={database.setShowConditions}
      result={database.result}
      searching={database.searching}
      onOpen={database.open}
      view={database.view}
      onChangeView={database.setView}
      onPlayMove={onPlayMove}
      onHoverMove={onHoverMove}
      onLoadGame={(row) => void database.showPreview(row)}
      previewIndex={database.preview?.row.index ?? null}
      onLoadMore={database.loadMore}
      onLoadMorePlayers={database.loadMorePlayers}
    />
  );
}
