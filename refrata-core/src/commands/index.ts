import type { CommandDefinition } from "../command/command.ts";
import { CommandRegistry } from "../command/registry.ts";
import { addressEdit } from "./address.edit.ts";
import { addressSet, addressToggle } from "./address.set.ts";
import { addressTrigger } from "./address.trigger.ts";
import { aimEdit } from "./aim.edit.ts";
import { aimUnlink } from "./aim.unlink.ts";
import { controllerCreate } from "./controller.create.ts";
import { controllerDuplicate } from "./controller.duplicate.ts";
import { controllerMove } from "./controller.move.ts";
import { controllerRemove } from "./controller.remove.ts";
import { controllerRename } from "./controller.rename.ts";
import { controllerUngroup } from "./controller.ungroup.ts";
import { entityMove } from "./entity.move.ts";
import { fixtureReload } from "./fixture.reload.ts";
import { fixtureCreate } from "./fixture.create.ts";
import { fixtureMove } from "./fixture.move.ts";
import { fixturePatch } from "./fixture.patch.ts";
import { fixturePlace } from "./fixture.place.ts";
import { fixtureRemove } from "./fixture.remove.ts";
import { fixtureRename } from "./fixture.rename.ts";
import { fixtureTagsAdd } from "./fixture.tags.add.ts";
import { fixtureTagsRemove } from "./fixture.tags.remove.ts";
import { fixtureUngroup } from "./fixture.ungroup.ts";
import { fixtureUpdate } from "./fixture.update.ts";
import { installationTempoCompensation } from "./installation.tempo.compensation.ts";
import { installationDelay } from "./installation.delay.ts";
import { installationRename } from "./installation.rename.ts";
import { layerBindingSet } from "./layer.binding.set.ts";
import { layerCreate } from "./layer.create.ts";
import { layerDuplicate } from "./layer.duplicate.ts";
import { layerFrameSet } from "./layer.frame.set.ts";
import { layerMove } from "./layer.move.ts";
import { layerRegionRemove } from "./layer.region.remove.ts";
import { layerRegionSet } from "./layer.region.set.ts";
import { layerRemove } from "./layer.remove.ts";
import { layerRename } from "./layer.rename.ts";
import { layerAimRelease } from "./layer.aim.release.ts";
import { layerAimSet } from "./layer.aim.set.ts";
import { layerRowRelease } from "./layer.row.release.ts";
import { layerRowSet } from "./layer.row.set.ts";
import { layerTargetsAdd } from "./layer.targets.add.ts";
import { layerTargetsMove } from "./layer.targets.move.ts";
import { layerTargetsRemove } from "./layer.targets.remove.ts";
import { layerTargetsSpread } from "./layer.targets.spread.ts";
import { layerUngroup } from "./layer.ungroup.ts";
import { layerUpdate } from "./layer.update.ts";
import { layerVisualSet } from "./layer.visual.set.ts";
import { linkCreate } from "./link.create.ts";
import { linkPreset } from "./link.preset.ts";
import { linkRemove } from "./link.remove.ts";
import { linkUpdate } from "./link.update.ts";
import { macroActionMove } from "./macro.action.move.ts";
import { macroActionRemove } from "./macro.action.remove.ts";
import { macroActionUpdate } from "./macro.action.update.ts";
import { macroActionsAdd } from "./macro.actions.add.ts";
import { macroCreate } from "./macro.create.ts";
import { macroDuplicate } from "./macro.duplicate.ts";
import { macroModeSet } from "./macro.mode.set.ts";
import { macroMove } from "./macro.move.ts";
import { repeatCreate } from "./repeat.create.ts";
import { repeatUpdate } from "./repeat.update.ts";
import { repeatRename } from "./repeat.rename.ts";
import { repeatMove } from "./repeat.move.ts";
import { repeatRemove } from "./repeat.remove.ts";
import { macroRemove } from "./macro.remove.ts";
import { macroRename } from "./macro.rename.ts";
import { macroUngroup } from "./macro.ungroup.ts";
import { outputCreate } from "./output.create.ts";
import { outputRemove } from "./output.remove.ts";
import { outputUpdate } from "./output.update.ts";
import { presetAimRelease } from "./preset.aim.release.ts";
import { presetAimSet } from "./preset.aim.set.ts";
import { presetCreate } from "./preset.create.ts";
import { presetDuplicate } from "./preset.duplicate.ts";
import { presetElementsAdd } from "./preset.elements.add.ts";
import { presetElementsRemove } from "./preset.elements.remove.ts";
import { presetMove } from "./preset.move.ts";
import { presetRemove } from "./preset.remove.ts";
import { presetRename } from "./preset.rename.ts";
import { presetRowRelease } from "./preset.row.release.ts";
import { presetRowSet } from "./preset.row.set.ts";
import { presetUngroup } from "./preset.ungroup.ts";
import { sceneCreate } from "./scene.create.ts";
import { sceneDuplicate } from "./scene.duplicate.ts";
import { sceneMove } from "./scene.move.ts";
import { sceneRemove } from "./scene.remove.ts";
import { sceneRename } from "./scene.rename.ts";
import { setConvert } from "./set.convert.ts";
import { setCreate } from "./set.create.ts";
import { setMembersAdd } from "./set.members.add.ts";
import { setMembersMove } from "./set.members.move.ts";
import { setMembersRemove } from "./set.members.remove.ts";
import { setMove } from "./set.move.ts";
import { setRemove } from "./set.remove.ts";
import { setRename } from "./set.rename.ts";
import { setRulesAdd } from "./set.rules.add.ts";
import { setRulesMove } from "./set.rules.move.ts";
import { setRulesRemove } from "./set.rules.remove.ts";
import { setRulesUpdate } from "./set.rules.update.ts";
import { setUngroup } from "./set.ungroup.ts";
import { tagRename } from "./tag.rename.ts";
import { fixtureActionEnd } from "./fixture.action.end.ts";
import { testerHold } from "./tester.hold.ts";
import { testerRelease, testerSet, testerZero } from "./tester.set.ts";
import { typeCreate } from "./type.create.ts";
import { typeImport } from "./type.import.ts";
import { typeDuplicate } from "./type.duplicate.ts";
import { typeUpdate } from "./type.update.ts";
import { typeRemove } from "./type.remove.ts";
import { typeModeAdd } from "./type.mode.add.ts";
import { typeModeUpdate } from "./type.mode.update.ts";
import { typeModeRemove } from "./type.mode.remove.ts";
import { typeChannelAdd } from "./type.channel.add.ts";
import { typeChannelUpdate } from "./type.channel.update.ts";
import { typeChannelMove } from "./type.channel.move.ts";
import { typeChannelRemove } from "./type.channel.remove.ts";
import { typeElementAdd } from "./type.element.add.ts";
import { typeElementUpdate } from "./type.element.update.ts";
import { typeElementMove } from "./type.element.move.ts";
import { typeElementRemove } from "./type.element.remove.ts";
import { typeParameterAdd } from "./type.parameter.add.ts";
import { typeParameterUpdate } from "./type.parameter.update.ts";
import { typeParameterRemove } from "./type.parameter.remove.ts";
import { typeEncodingSet } from "./type.encoding.set.ts";
import { typeOptionAdd } from "./type.option.add.ts";
import { typeOptionUpdate } from "./type.option.update.ts";
import { typeOptionRemove } from "./type.option.remove.ts";
import { typeSwatchAdd } from "./type.swatch.add.ts";
import { typeSwatchUpdate } from "./type.swatch.update.ts";
import { typeSwatchRemove } from "./type.swatch.remove.ts";
import { typeActionAdd } from "./type.action.add.ts";
import { typeActionUpdate } from "./type.action.update.ts";
import { typeActionRemove } from "./type.action.remove.ts";
import { universeCreate } from "./universe.create.ts";
import { universeRemove } from "./universe.remove.ts";
import { universeRename } from "./universe.rename.ts";

/** Every built-in command. Add one import line per new command file. */
export const builtInCommands: readonly CommandDefinition<never>[] = [
  installationRename,
  installationDelay,
  installationTempoCompensation,
  universeCreate,
  universeRename,
  universeRemove,
  outputCreate,
  outputUpdate,
  outputRemove,
  fixtureCreate,
  fixtureRename,
  fixtureMove,
  fixtureUngroup,
  fixtureTagsAdd,
  fixtureTagsRemove,
  tagRename,
  fixtureUpdate,
  fixturePatch,
  fixturePlace,
  fixtureRemove,
  fixtureReload,
  typeCreate,
  typeImport,
  typeDuplicate,
  typeUpdate,
  typeRemove,
  typeModeAdd,
  typeModeUpdate,
  typeModeRemove,
  typeChannelAdd,
  typeChannelUpdate,
  typeChannelMove,
  typeChannelRemove,
  typeElementAdd,
  typeElementUpdate,
  typeElementMove,
  typeElementRemove,
  typeParameterAdd,
  typeParameterUpdate,
  typeParameterRemove,
  typeEncodingSet,
  typeOptionAdd,
  typeOptionUpdate,
  typeOptionRemove,
  typeSwatchAdd,
  typeSwatchUpdate,
  typeSwatchRemove,
  typeActionAdd,
  typeActionUpdate,
  typeActionRemove,
  setCreate,
  setRename,
  setMove,
  setUngroup,
  setRemove,
  setMembersAdd,
  setMembersRemove,
  setMembersMove,
  setRulesAdd,
  setRulesUpdate,
  setRulesRemove,
  setRulesMove,
  setConvert,
  sceneCreate,
  sceneRename,
  sceneMove,
  sceneDuplicate,
  sceneRemove,
  layerCreate,
  layerRename,
  layerMove,
  layerUngroup,
  layerDuplicate,
  layerUpdate,
  layerFrameSet,
  layerTargetsAdd,
  layerTargetsRemove,
  layerTargetsSpread,
  layerTargetsMove,
  layerRowSet,
  layerAimSet,
  layerAimRelease,
  layerRowRelease,
  layerVisualSet,
  layerBindingSet,
  layerRegionRemove,
  layerRegionSet,
  layerRemove,
  controllerCreate,
  controllerRename,
  controllerMove,
  controllerDuplicate,
  controllerUngroup,
  controllerRemove,
  presetCreate,
  presetRename,
  presetMove,
  presetDuplicate,
  presetUngroup,
  presetElementsAdd,
  presetElementsRemove,
  presetRowSet,
  presetRowRelease,
  presetAimSet,
  presetAimRelease,
  presetRemove,
  linkCreate,
  linkPreset,
  linkUpdate,
  linkRemove,
  fixtureActionEnd,
  testerHold,
  testerSet,
  testerZero,
  testerRelease,
  macroCreate,
  macroRename,
  macroMove,
  macroUngroup,
  macroDuplicate,
  macroModeSet,
  repeatCreate,
  repeatUpdate,
  repeatRename,
  repeatMove,
  repeatRemove,
  macroRemove,

  macroActionsAdd,
  macroActionUpdate,
  macroActionRemove,
  macroActionMove,
  addressEdit,
  aimEdit,
  aimUnlink,
  addressSet,
  addressToggle,
  addressTrigger,
  entityMove,
] as unknown as readonly CommandDefinition<never>[];

/** Every built-in command in one registry, the one the runtime and the tests use. */
export function createBuiltInRegistry(): CommandRegistry {
  return new CommandRegistry(builtInCommands);
}
