import type { DocumentView } from "@refrata/client";
import type { Document } from "@refrata/core";
import type { ComponentType } from "react";

import type { RowParent } from "@/navigator/ancestor-rows";

import { controllerEntity } from "./controller/controller-entity";
import { elementEntity, fixtureEntity } from "./fixture/fixture-entity";
import {
  fixtureTypeEntity,
  typeActionEntity,
  typeChannelEntity,
  typeElementEntity,
  typeModeEntity,
  typeParameterEntity,
} from "./fixture-type/fixture-type-entity";
import { layerEntity } from "./layer/layer-entity";
import { macroEntity } from "./macro/macro-entity";
import { presetEntity } from "./preset/preset-entity";
import { repeatEntity } from "./repeat/repeat-entity";
import { sceneEntity } from "./scene/scene-entity";
import { setEntity } from "./set/set-entity";
import { outputEntity, universeEntity } from "./universe/universe-entity";

/**
 * How Remove (the Delete key, Edit ▸ Remove) takes one entity of a kind away:
 * the same command its row's context menu runs.
 */
export interface Removal {
  /** Singular, as in "Removed Scene “Intro”". */
  readonly noun: string;
  readonly command: string;
  readonly payload: (id: string) => unknown;
  /** The entity, or `undefined` once it is gone. */
  readonly find: (
    document: Document,
    id: string,
  ) => { readonly name: string } | undefined;
  /** Why this one may not go now, worded as its context menu words it. */
  readonly refusal?: (document: Document, id: string) => string | undefined;
}

/**
 * What one entity kind contributes to Studio: its navigator section, its
 * inspector, the row its rows nest under and, when its rows have a Remove,
 * how it is removed. Each kind lives in its own folder under `entities/`;
 * adding a kind is one folder plus one line in `entities` below.
 */
export interface EntityModule {
  /** The kind's name, plural: its section label in the navigator, and how a selection counts it. */
  readonly label: string;
  /** Top-level kinds have a section; child kinds render rows under their parent, and the Fixture Editor's kinds are listed there instead. */
  readonly Section?: ComponentType<{ readonly view: DocumentView }>;
  readonly Inspector: ComponentType<{
    readonly view: DocumentView;
    readonly id: string;
  }>;
  /** The row this kind's row is nested under; absent for a kind whose rows never nest. */
  readonly parent?: RowParent;
  /** Absent for a kind with no Remove of its own, such as an Element. */
  readonly removal?: Removal;
}

export const entities = {
  universe: universeEntity,
  output: outputEntity,
  fixture: fixtureEntity,
  element: elementEntity,
  set: setEntity,
  preset: presetEntity,
  scene: sceneEntity,
  layer: layerEntity,
  controller: controllerEntity,
  macro: macroEntity,
  repeat: repeatEntity,
  fixtureType: fixtureTypeEntity,
  typeMode: typeModeEntity,
  typeChannel: typeChannelEntity,
  typeElement: typeElementEntity,
  typeParameter: typeParameterEntity,
  typeAction: typeActionEntity,
} as const satisfies Record<string, EntityModule>;

export type EntityKind = keyof typeof entities;

export const entityKinds = Object.keys(entities) as readonly EntityKind[];
