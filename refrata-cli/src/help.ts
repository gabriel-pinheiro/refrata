import { settings } from "@refrata/core";

/**
 * The guide printed after the command list: enough for an agent at a shell
 * to connect, read the Installation, change it and know what came back.
 */
export const SHELL_GUIDE = `
Working from a shell

  Connect    The runtime serves its live socket at ws://<host>:${String(settings.runtime.port)}${settings.runtime.livePath}.
             --url takes that, http://<host>:${String(settings.runtime.port)} or <host>:${String(settings.runtime.port)};
             REFRATA_URL sets the default. "runtimes" lists the ones
             announcing themselves on the local network, each with the
             address:port to pass. REFRATA_ACTOR names the owner of this
             shell's undo history (default: user@host).

  Read       health, library, types, fixtures, tags, sets, scenes,
             layers <scene>,
             visuals [id] (the Catalog, or one Visual of it),
             presets, presets show <preset>,
             controllers, macros, repeat <id|name> [on|off|toggle], osc, get [path|Address], addresses,
             commands, describe <command> (its payload fields; --json for
             the schema), dmx <universe> (the 512 bytes going out, runs
             grouped as <Nx value>; --map lists what each Fixture is
             patched over and the free gaps between), master, delay, tempo.

  Rig        fixtures add <typeKey> <modeKey> [--name] [--universe]
             [--address] [--unpatched]  adds a Fixture of a type the
             Installation holds, or of one from the library, which comes
             in with it, and patches at the next free address.
             patch <fixture> <universe> <address>.
             highlight <fixture>[/<element>] [--on|--off]  lights it at its
             Highlight values (${String(settings.cli.highlightHoldMs / 1000)} s unless held). Elements are
             <fixtureId>/<key>, listed by "fixtures".
             trace <fixture>[/<element>] <attribute...>  why those
             Parameters have their value: each Layer that gave one, with
             its Weight, what it gave and the result, then Settle, Swatch,
             Highlight, Master and Range, up to the final value.
             action <fixture> <action> [--stop]  runs an Action the Mode
             declares (reset); the runtime holds its byte for the declared
             seconds. "fixtures" lists them per Fixture.
             tester <universe> <address> <byte...>  holds raw channels at
             those bytes for ${String(settings.cli.testerHoldMs / 1000)} s (--hold <s>; 0 keeps them until the
             runtime's ${String(settings.tester.timeoutMs / 1000)} s timeout) to learn what a device does before
             it has a Fixture Type; tester release lets go. Never saved;
             Blackout kills it with the rest.

  Types      A Fixture Type belongs to the Installation: made in it, or
             imported from the library or from a .refrata-fixture file,
             and kept until removed. Every type can be edited.
             types  lists them: where each came from, how one from the
             library stands (matches, edited here, library is newer, both,
             no longer in the library) and how many Fixtures use it.
             "library" lists the library and marks what is held.
             types show <type> [mode]  prints a Mode as a chart: each
             Channel's place in the Footprint (a two-byte one reads 1–2),
             name, Element, the Parameters that write it and their byte
             ranges, then the Actions.
             types import <file|library key> [--replace|--copy]  brings a
             type in; a key already held needs one of the two flags.
             types export <type> [path]  writes a .refrata-fixture file.
             types duplicate <type> [--model <m>], types remove <type>
             (refused while a Fixture uses it).
             fixtures reload [type|fixture]  takes the library's definition
             of a held type, edited here or not, as one undo step; with no
             type, of every type where only the library changed.
             Edits are type.* commands for "run" ("commands" lists them,
             "describe <command>" its fields): type.create, type.update,
             type.mode.add|update|remove, type.channel.add|update|move|
             remove, type.element.add|update|move|remove, type.parameter.
             add|update|remove, type.encoding.set, type.option.add|update|
             remove, type.swatch.add|update|remove, type.action.add|update|
             remove. A type is always valid: a change that would break it
             is refused and says why, and one to a type Fixtures use
             reaches them at once (refused when a Footprint would grow
             into a neighbour). Keys the rest of the Installation points
             at (an Element's, a Mode's, an option's value, an Action's)
             come from the name given at creation and never change; a
             Channel's key follows its name.

  Tags       tag <fixture>[/<key>] <tag...>  adds a person's Tags to a
             Fixture (its root Element) or to one Element; untag removes
             them; tags lists every Tag with its count; tags rename <old>
             <new> rewrites Fixtures, Elements and Rules in one undo step.
             Tags are lowercase with dashes ("Truss Left" is written
             truss-left). Declared Tags are locked: an Element's key, its
             Mode's Tags (panel, odd, bottom) and, on a root, the Fixture
             Type key. "fixtures" prints them per Element, a person's
             after a +.

  Compose    scenes add <name>  a Scene; the first one starts playing.
             layers add <scene> <name> [--target <t>]...  a Look Layer at
             the top of the Scene's stack. A Target <t> is a Fixture (its
             root), <fixture>/<key> (one Element) or set:<set>.
             look <layer> set <target> <attribute> <value>  sets a row
             (dimmer 0.4, color '[0,1,0,1]', shutter closed); <target> "all"
             is the All Targets row every Target takes unless it has its
             own. look <layer> release <target> <attribute> lets it go.
             run layer.row.set without a value ticks a row on lit: at the
             Element's Highlight when its Mode declares one (for "all",
             the first Target's), else the Parameter's Default.
             aim <layer> <target> [--pan <deg>] [--tilt <deg>] [--by]  reads
             or sets an Aim, the pan and tilt rows of a Target or of "all",
             in degrees and as one undo step; --by nudges. A value is
             clamped to the widest range the Elements the row reaches have
             ("all" counts every Target's), saying so; one that only some
             of them can reach is kept and warned about, naming the others.
             aim <layer> <target> --link <preset> links both axes to a
             Preset; --unlink lets them go.
             sets add <name> <ref>...  a Fixture Set of Elements, in order.
             sets add <name> --rule panel,odd --rule wall  a Set by rule,
             resolved live: a Rule is all of its Tags, and its member is
             the first Element down each Fixture's tree where every Tag
             has been met on it or above it (truss-left alone gives tagged
             roots; panel,truss-left their Panels; --rule "" every
             Fixture). The Set is its Rules' union, Rule by Rule, in
             navigator order within a Rule; a member under another member
             is dropped. sets rules <set> add|set|move|remove edits Rules
             by number; sets convert <set> freezes it into a list.
             layers spread <layer> <target> on|off  spreads a Target (a Set
             into its members, an Element into its children); "layers"
             prints the expansion. A Look Layer ignores it.
             layers fade <layer> in|out <seconds> [--curve <c>]  a Layer
             Fade: enabling eases the Layer in over that time, disabling
             out, from wherever it is (Groups too, over everything inside);
             0 cuts. Curves: linear, ease-in, ease-out, ease-in-out, bounce.
             The times are Addresses a Controller can ride.
             play <scene> cuts the Outputs to it; master <0..1> scales every
             dimmer, positions kept; blackout on|off sends 0 on every address
             of every Universe, whatever the patch, the kill switch. play and
             blackout are show control (never undone); the rest is authoring.
             delay <ms>  the Output Delay: the Outputs send every DMX Frame
             that late, Blackout included, so lights land with a projector
             or screen that lags. 0 sends at once. "dmx" and Studio show
             frames before the delay.

  Presets    A Preset is a named bundle of values that Look Layer rows link
             to: rows per Element, and All Elements rows every Element takes
             unless it has its own. One Link on a Layer's All Targets Aim
             sends every mover to its own entry.
             presets add [name] [element...]  lists Elements: a Fixture (its
             root), <fixture>/<key>, or set:<set> for the members the Set
             has now; with no name it is Preset 1, the next free number. presets elements <preset> add|remove <element...>.
             presets aim <preset> <element|all> [--pan <deg>] [--tilt <deg>]
             [--by]  reads, sets or nudges the Aim held for one Element, as
             "aim" does for a Layer.
             presets set <preset> <element|all> <attribute> <value> and
             presets release ...  any other row (color, dimmer, gobo1).
             presets link <preset> <address...>  links Look Layer rows (and
             the Aims of a Region, layer/<layer>/region/<from|to|center>/
             <pan|tilt>, which "layers region --link" writes for you); each
             Element the row reaches takes the Preset's row for it, else
             its All Elements row, else is released. A linked row refuses
             hand edits. presets add <name> --from <address...> grows a
             Preset out of rows holding what they show now, and links them.
             presets show <preset>  its rows and the rows linked to it;
             "layers" and "aim" print what each Element takes and name the
             ones with no entry. unlink <address...> lets a row go back to
             the value authored under the Link, or to released.
             presets remove <preset>  releases the rows linked to it and
             names their Layers; undo brings all of it back.

  Visuals    layers add <scene> <name> --visual <id> [--target <t>]...  a
             Visual Layer running one Visual of the Catalog (lfo, shimmer,
             chase, strobe, shutter, pump, rainbow, static-number,
             static-color, figure, sweep, ballyhoo, fan, flyout, meter,
             counter, timer, reveal, roulette, wipe, radar, spectrum,
             ripple) over its Targets, with the
             Visual's default Parameters, bindings and Blend Mode (shutter
             and pump start on multiply; figure and fan on add, so they
             run around the position below).
             layers region <layer>  reads or sets the Region of a Layer
             running figure, flyout, sweep or ballyhoo: the box in pan and
             tilt the Visual draws inside, in degrees. --from <pan>,<tilt> --to
             <pan>,<tilt> writes it by corners (the Visual's 0 at from, its
             1 at to; a Flyout flies from one to the other), --center
             <pan>,<tilt> --width <deg> --height <deg> by center and size,
             --form corners|center the same box the other way. --link
             from="Crowd Low" --link to="Crowd High" takes each corner from
             a Preset, so one Layer over a Set flies every mover inside its
             own box; a mover the Preset has nothing for is released.
             --unlink <aim> goes back to the degrees typed under the Link.
             On Blend Mode add a Region is center and size only, its center
             an offset from the position below, and takes no Preset: link
             the Look Layer below instead. A Region is set once and is not
             an Address; what a hub rides is a Parameter, such as a
             Figure's size. --remove sends the two Slots back to bindings.
             A Visual sees its Targets in order, a Set in the Set's order;
             a Target arrives not spread, and "layers" warns when a Chase
             or a Rainbow has one Target: spread it to step through it.
             layers param <layer> <name> <value>  sets a Visual Parameter
             (rate 2, order bounce, color '[1,1,1,1]'); rates are in Hz.
             layers bind <layer> <slot> <attribute|none> [--from x --to y]
             binds a Slot to an Attribute; --from and --to are what a
             number Slot's 0 and 1 become in the Attribute's units (they
             calibrate to the fixtures and are not Addresses). Shimmer and
             Chase have a color and a level Slot, either or both bound.
             layers visual <layer> <id>  changes the Visual; Parameters
             and bindings start over.
             layers frame <layer> --x 0 --y 1 --width 6 --height 2
             [--rotation 15] | --fit  sets the Frame of a Layer running a
             Geometry Visual (wipe, radar, spectrum, ripple): the stage
             rectangle, in metres, the Visual measures its Targets against;
             a new such Layer starts with it fitted to its Targets, and
             "layers" prints it. Not an Address; the Rig View drags it.
             cue <layer> <key>  fires a Cue (chase: step, restart; shimmer:
             fire; counter: add, remove, reset; reveal: reveal, hide;
             "visuals <id>" lists the rest). Show control, never undone;
             a Layer outside the playing Scene has no running Visual and
             drops it. Playing the playing Scene again restarts every
             Visual in it.

  Tempo      tempo  reads BPM, Delay Compensation and beat count.
             tempo <bpm>  sets the rate (20–300), saved on the next save.
             tempo tap  marks a beat; tempo resync marks beat 1.
             tempo compensation <ms>  sets Delay Compensation (−1000..1000).
             Positive fires tempo events early, negative fires them late.

  Hub        osc  lists what a hub such as Chataigne sees: one leaf per
             Controller, one per Macro, and the fixed /tempo leaves. A fader is a
             Controller linked to a value (link); a button is a Macro.
             macros add <name> --trigger scene/Chorus/play  makes the Macro
             a pad needs; --trigger layer/Chase/cue/step fires a Cue. A held
             pad is two Macros, one at press and one at release.

  Write      run <command> [json]  any command; "created" names what it made.
             edit <Address> <value>  authoring change, undoable.
             set <Address> <value>   show control, not undoable.
             trigger <Address...>    Cues, a Scene's play, a Macro's run.
             link, unlink, undo, redo.

  Save       Authoring (run, edit, link, undo) changes the open Installation
             in memory; "documents save" writes it, and "health" says
             "unsaved changes" until then. set and trigger are not undoable
             and not part of history, but a value set on a document Address
             (a Controller's value, layer/Wash/opacity, master, a Scene
             played) is saved with the Installation too; Blackout,
             Highlight, Actions and Cues are performance state and never
             saved.
             "health" also says "documents pinned" or "documents free": a
             pinned runtime keeps its one file and refuses documents new,
             open, close and save <other path>.
             "documents download [path]" writes a copy here, a backup;
             "documents replace <file>" puts a local file's content in its
             place, unsaved until "documents save" ("documents revert" goes
             back). Both work on any runtime, from any machine.

  Order      A create lands first in its Group, a Fixture last. Pass
             "after": <sibling id|name> to place it below that sibling, or
             null for first; entity.move, controller.move and macro.move
             rearrange.

  Names      Wherever an Address or a payload field takes an entity id, its
             name works too: controller/Energy/value, '{"macroId":"Hit"}'.
             Names match ignoring case and must be unique in their table; an
             id always wins over a name. Replies and listings carry ids.

  Addresses  controller/<id|name>/value       macro/<id|name>/run
             installation/blackout            installation/master
             repeat/<id>/enabled
             tempo/bpm                        tempo/tap   tempo/resync
             scene/<id|name>/play             element/<fixture>/<key>/highlight
             fixture/<id|name>/action/<key>
             layer/<id|name>/opacity          layer/<id|name>/enabled
             layer/<id|name>/fade/<in|out>/<time|curve>
             layer/<id|name>/row/<target|all>/<attribute>
             layer/<id|name>/param/<name>     layer/<id|name>/cue/<key>
             preset/<id|name>/row/<element|all>/<attribute>
             (a row's <target> is written as in "look"; "addresses" lists
             them all; link, edit and set take any of them)

  Values     true/false, numbers, choice values as text, colours as
             [r,g,b,a] with each component from 0 to 1.

  Recipe     fixtures add generic/rgb-3ch 3ch --name Par
             highlight Par
             scenes add Verse
             layers add Verse Base --target Par
             look Base set Par dimmer 0.4
             look Base set Par color '[0,1,0,1]'
             tag Par wall
             sets add Wall --rule wall
             layers add Verse Wash --target set:Wall
             layers add Verse Breathe --visual lfo --target set:Wall
             layers bind Breathe value dimmer --from 0.2 --to 0.6
             layers param Breathe rate 0.25
             play Verse
             cue Breathe sync
             dmx "Universe 1"
             dmx "Universe 1" --map
             run type.create '{"manufacturer":"Acme","model":"Mini Par",
                 "channels":4}'
             run type.channel.update '{"typeKey":"acme/mini-par","modeKey":
                 "4ch","channel":"channel-1","name":"Dimmer"}'
             run type.parameter.add '{"typeKey":"acme/mini-par","modeKey":
                 "4ch","element":"root","attribute":"dimmer"}'
             types show acme/mini-par
             fixtures add acme/mini-par 4ch --name Mini
             layers add Verse Fly --visual flyout --target set:Movers
             presets add "Crowd Low" set:Movers
             presets aim "Crowd Low" "Mover 1" --pan -20 --tilt -30
             layers region Fly --link from="Crowd Low" --to 30,60
             presets add "Centre Stage" set:Wall
             presets set "Centre Stage" Par color '[1,1,1,1]'
             presets link "Centre Stage" layer/Wash/row/all/color
             run controller.create '{"kind":"number","name":"Fader",
                 "addresses":["layer/Base/row/Par/dimmer"]}'
             run controller.create '{"kind":"number","name":"Energy"}'
             set controller/Energy/value 0.5
             run macro.create '{"name":"Hit"}'
             run macro.actions.add '{"macroId":"Hit","actions":[
                 {"kind":"toggle","address":"installation/blackout"}]}'
             trigger macro/Hit/run

  Macro      A Macro's Run Mode picks which actions a run performs: all
             (default), one at random, some at random, or the next in
             sequence. Each action may have a chance, 0 to 1, of firing
             once picked; absent means always.
             run macro.mode.set '{"macroId":"Shimmer","mode":"some","count":3}'
             run macro.actions.add '{"macroId":"Shimmer","actions":[{"kind":
                 "trigger","address":"layer/Wash/cue/fire","chance":0.4}]}'
             run macro.action.update '{"macroId":"Shimmer","actionId":"<id>",
                 "chance":0.2}'   (null for always)
             trigger macro/Shimmer/run says how many were picked and fired.

  --json     Every command prints one JSON value; a create's reply has

             created: [{table, id, name}]. Errors are one JSON object on
             stderr, {"error", "issues"?}, with exit code 1.
`;
