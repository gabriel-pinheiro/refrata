import type { DocumentView } from "@refrata/client";
import type { Repeat } from "@refrata/core";
import { Trash2 } from "lucide-react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useCommand } from "@/lib/client";
import { NavigatorRow } from "@/navigator/navigator-row";
import { SortableItem, SortableList } from "@/navigator/sortable";
import { useRemoveEntities } from "@/selection/remove-selection";
import {
  isSelected,
  pickModeOf,
  soleId,
  useSelection,
} from "@/selection/selection";

import { RepeatIcon } from "./repeat-icon";
import { RepeatSwitch } from "./repeat-switch";

export function RepeatRows({
  view,
  macroId,
  repeats,
  depth,
}: {
  readonly view: DocumentView;
  readonly macroId: string;
  readonly repeats: readonly Repeat[];
  readonly depth: number;
}) {
  const { selected, select } = useSelection();
  const command = useCommand(view);
  const remove = useRemoveEntities();
  return (
    <SortableList
      kind={`repeat:${macroId}`}
      ids={repeats.map(({ id }) => id)}
      selectedId={soleId(selected, "repeat")}
      onMove={(id, after) => void command("repeat.move", { id, after })}
    >
      {repeats.map((repeat) => (
        <SortableItem key={repeat.id} id={repeat.id}>
          <ContextMenu>
            <ContextMenuTrigger>
              <NavigatorRow
                id={repeat.id}
                depth={depth}
                icon={<RepeatIcon view={view} repeat={repeat} />}
                label={repeat.name}
                selected={isSelected(selected, "repeat", repeat.id)}
                onSelect={(event) =>
                  select({ kind: "repeat", id: repeat.id }, pickModeOf(event))
                }
                actions={
                  <RepeatSwitch
                    view={view}
                    id={repeat.id}
                    rowLabel={`Enable ${repeat.name}`}
                  />
                }
              />
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem
                variant="destructive"
                onClick={() => remove([{ kind: "repeat", id: repeat.id }])}
              >
                <Trash2 /> Remove
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        </SortableItem>
      ))}
    </SortableList>
  );
}
