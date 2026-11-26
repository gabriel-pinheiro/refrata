# Glossary (draft)

Canonical vocabulary for the project. Terms describe intended scope; nothing
here is implemented. Prefer these terms in docs, code and conversation, and do
not introduce near-synonyms.

The base is [Difracta](../difracta/docs/GLOSSARY.md): one Runtime holds one
document, a web Studio edits it through commands, everything controllable is an
Address, and performance input arrives over OSC/OSCQuery from a hub such as
Chataigne. Terms Difracta already defines with the same meaning (Runtime, Studio,
Command, Address, Revision, Inspector, Navigator, Group, Controller,
Autosave, Catalog, Parameter
Schema) are not repeated; only the terms that differ or are new are here.

Five sections, read bottom-up: the wire, the fixture library, the Rig,
composition, and the Rig View. Rig-side terms end with an **Elsewhere** line saying what grandMA3
and QLC+ call the same idea, so the two reference glossaries can be read against
this one; composition terms have no console counterpart and say so in
[docs/comparison-walkthrough.md](docs/comparison-walkthrough.md). Terms marked
_deferred_ or _not in the first build_ are designed but not planned for the
first version. The reasoning behind each choice is in `docs/`, indexed in
[README.md](README.md).

## 1. Wire

### DMX

The protocol that carries numeric levels to equipment: 512 slots of one byte
each per line, refreshed continuously. Nothing above the wire layer speaks in
DMX values.

**Elsewhere:** the same in both.

### DMX Address

One slot of a Universe, numbered 1 to 512. A multi-byte Channel occupies
consecutive DMX Addresses.

Do not call a DMX Address a Channel: a Channel is a slot in a Mode's layout, a
DMX Address is where it lands in a Universe once patched.

**Elsewhere:** grandMA3 "DMX address", QLC+ "DMX address"; both also say "DMX
channel" for the slot itself.

### Universe

A named bank of 512 DMX Addresses that Fixtures are patched into, such as
`Truss Front` or `Floor`. A Universe is an Installation entity with a stable id and a
unique name; the wire number a protocol needs lives on its Outputs, not on the
Universe. A Universe with no Output is still programmable and visible in
previews; it is just silent.

**Elsewhere:** both number Universes. grandMA3 maps "local universe N" to
protocol universes in its DMX Protocols setup; QLC+ gives each numbered Universe
one input line, one output line and one feedback line.

### DMX Frame

The 512 values a Universe holds at one instant, produced by the Runtime from
Parameter Values through each Fixture's Encoding. Outputs send DMX Frames; the
Studio's Universe View shows them. A DMX Frame is Runtime state, never saved.

The Runtime produces a DMX Frame for every Universe at `output.rateHz` (40 in
settings) whenever the Installation has a Universe, Outputs or not, so a rig
can be checked with nothing plugged in. Every frame goes to every Output of
its Universe; nothing is sent only on change.

The CLI prints a Universe's current DMX Frame as a **frame dump**: the 512
bytes in order, with runs of equal bytes grouped, such as
`<2x 0> 127 127 12 <507x 0>`; with `--map` it cuts the dump into one line per
patched Fixture and per free gap. A Studio session that opens the Universe
View asks the Runtime to stream one Universe's frame: all 512 bytes first,
then only the addresses whose byte changed, coalesced to `stream.rateHz`
like the Resolved Stream, and nothing while the frame is still.

**Elsewhere:** implicit in both ("DMX output").

### Output

One delivery of one Universe to the world: a kind (Art-Net, sACN, Enttec DMX
USB Pro, Open DMX, OLA, and later others) and the kind's settings, such as a
destination IP with net, subnet and universe numbers, an sACN universe and
priority, or a serial widget and port index. An Output carries exactly one
Universe; a Universe may have several Outputs (a network node and a USB backup
at once) or none. The Runtime opens one socket or device per distinct target
and shares it between the Outputs that use it.

The kinds shipped so far are USB widgets: Enttec-compatible widgets over a
serial port (`enttec-open-dmx`, `enttec-usb-pro`) and the Anyma uDMX and its
clones over plain USB (`anyma-udmx`). Art-Net and sACN are designed and
deferred. A serial Output names its widget by FTDI serial number or path, a
uDMX Output by serial number or USB port location (`3-4`), since uDMX clones
share one serial number; either may say `any` for the first widget of its kind
found. Output Status reports where it actually opened.

Output settings belong to the Installation, because they describe the rig's network.
Whether an Output is actually delivering is live state (Output Status), not
part of the file.

Do not model the box. A four-port Art-Net node is four Outputs pointing at the
same IP, and a two-port USB widget is two Outputs naming the same device with
different port indexes.

**Elsewhere:** QLC+ "output line" of an "input/output plugin"; grandMA3 a row in
the DMX Protocols configuration plus the console's own "DMX ports".

### Output Status

Live state per Output: delivering, device missing, no route to host, and the
frames per second actually delivered (a device that holds its slots, like the
uDMX, is sent only what changed, and a frame it already holds counts). Reported by the Runtime to Studio the way
Difracta reports Output Telemetry. Never saved.

### Output Delay

How long the Runtime holds every DMX Frame before the Outputs send it: one
number of milliseconds for the Installation, 0 unless set. It is there for
what Refrata does not drive and cannot hurry, a projector or an LED
processor that shows its picture late: the lights wait for it, so a hit
from the hub lands on both at once. It is one value for every Output
because what it answers is outside the rig; a delay per Output was declined
until a transport is slow enough to need one.

The delay comes after Encoding, so nothing above the frame knows of it and
everything is late alike: a Layer, a Visual, Settle's dark, a Highlight,
the DMX Tester and Blackout. It is a whole number of frames, the nearest
to what was asked. The Resolved Stream, the Universe View and the CLI's
frame dump show the frame before the delay, so Studio runs ahead of the
fixtures by it; the status strip says so while it is set. While a longer
delay fills, the Outputs are sent nothing and keep their last frame; after
a stall, frames it overtook are dropped, not sent late. Saved with the
Installation, since it describes the room, and not an Address.

**Elsewhere:** no counterpart in QLC+ or grandMA3; media servers delay
their own outputs the same way.

### Delay Compensation

Signed milliseconds by which the Runtime fires clock-driven events early
so they land on the musical beat in the room. Add the Output Delay to
the fixtures' own lag to arrive at this value. A negative value fires
events late. It is saved with the Installation and applies to Repeats, the clock-driven events
scheduled by Tempo. Output Delay holds every DMX Frame so manual hits can
land with a late projector. Delay Compensation schedules predictable
events against the musical grid.

**Elsewhere:** no direct counterpart in the QLC+ or grandMA3 output delay
terminology.

## 2. Library

### Fixture Library

The Fixture Types that ship with Refrata, read-only: a folder of Fixture
Type files (`refrata-library/`, each a `.refrata-fixture`) the Runtime reads
at startup and reads again when a file under it changes. It is one of the
places a Fixture Type comes from, never where an Installation's types live:
the Add Fixture picker and the Fixture Editor offer its types, the CLI lists
them, and importing one brings it into the Installation. There is one
library and nothing writes into it; a type made in one Installation reaches
another as a file, or inside the Installation file that uses it. It is the
Difracta Catalog's counterpart. Importers for the Open Fixture Library, GDTF
and QLC+ `.qxf` are designed in docs/fixture-sources.md.

**Elsewhere:** grandMA3 "fixture library" with types imported into the show;
QLC+ installed definitions referenced by manufacturer and model.

### Fixture Type

A description of one device model: manufacturer, model, notes and one or
more Modes. A Fixture Type controls nothing by itself; a Mode does.

A Fixture Type belongs to the Installation. It is made there from nothing,
imported from the Fixture Library or from a `.refrata-fixture` file, or
duplicated from another, and it remembers which: its **origin**. It stays
until a person removes it, which is refused while a Fixture uses it;
removing the last Fixture of a type leaves the type. The Installation file
carries its types, so it opens the same on another machine and a library
update never silently changes a rig.

Every type can be edited, whatever its origin, and a type is always valid:
an edit that would break it is refused and says why, so there is no
half-finished state. Editing a type changes every Fixture of it at once;
an edit that would grow a Fixture's Footprint into its neighbour, or take
away a Mode a Fixture is on, is refused, and one that removes an Element
takes what pointed at it on those Fixtures along, as one undo step.

A type's key (`manufacturer/model`) is its identity and is fixed when the
type is created; renaming the manufacturer or the model later does not
change it. Three keys inside a type are pointed at from the rest of the
Installation and are fixed the same way, each made from the name given at
creation: an Element's key, a Mode's key and an option's value. So is an
Action's, which is part of its Address. A Channel's key is used only inside
its Mode and follows the Channel's name.

A type whose origin is the library has a **standing** against the library's
file: it matches; it was edited here; the library is newer; both changed;
it is no longer in the library; or, for a type from a file saved before
origins were kept, it differs with no direction known. A standing is
information, never a lock. Taking the library's definition is explicit, one
undo step, and leaves the type matching again. A type from a file or made
in the Installation has no standing.

Fixture Types have no navigator section; the Fixture Editor is where they
are listed.

**Elsewhere:** grandMA3 "fixture type", imported into the show and edited
there; QLC+ "fixture definition", edited in a separate Fixture Editor.

### Fixture Editor

The centre tab of Studio where Fixture Types are made, imported, edited,
tried and exported. It lists the Installation's types, then the library's
that the Installation lacks, and for the open type its Modes and, per Mode,
four lists: Channels, Elements, Parameters and Actions. Whatever is picked
in a list is selected and edited in the inspector, and every edit is a
command, so the CLI reaches all of it.

The **probe** is how a type is tried while it is edited: the DMX Tester's
hold aimed at one patched Fixture of the type. Nothing is held until Hold is
pressed; Hold then sends 0 to every Channel of that Fixture, exactly as the
DMX Tester does, and each Channel has a fader over its whole width (0 to
65535 for two bytes). It adds no state of its own: there is still one held
range per Installation, shown on the tester's tab and in the status strip,
and the editor is holding when that range is exactly the Fixture's.

**Elsewhere:** grandMA3 "fixture type editor"; QLC+ "Fixture Definition
Editor", a separate application.

### Mode

One DMX personality of a Fixture Type, such as `3ch`, `14ch Extended` or
`Pixel 68ch`. A Mode declares four things: its Channel Layout, its Element tree,
the Parameters each Element exposes, and the Encoding that turns Parameter
Values into Channel bytes. After a Fixture is patched, the Mode is the only place
where Channels exist.

**Elsewhere:** grandMA3 "DMX mode", QLC+ "mode" or "personality".

### Channel Layout

The ordered list of Channels a Mode occupies, in wire order. Its length in DMX
Addresses is the Mode's Footprint.

**Elsewhere:** the channel list of a QLC+ mode; the DMX Channels of a GDTF DMX
mode.

### Channel

One slot of a Channel Layout: a name for humans, a width of one, two or three
bytes, the Element it belongs to, and the byte it rests at while no Parameter
writes it, its rest byte. A Channel is written only by Encoding. It has no
semantic of its own: the semantic lives in the Parameters that feed it.

A Channel has one number: its place in the Footprint, counted from 1, as a
manual's chart prints it. A two-byte Channel is one Channel, never a
"coarse" and a "fine" Channel, and it reads "1–2"; there is no separate
channel ordinal.

**Elsewhere:** QLC+ "channel" (with a channel group, a preset and capabilities:
the semantic is on the channel there). grandMA3 and GDTF "DMX channel" with
coarse and fine bytes and, inside it, logical channels and channel functions.

### Footprint

The number of DMX Addresses a Mode occupies. A Fixture patched at address `a`
occupies `a` through `a + Footprint - 1` in its Universe.

**Elsewhere:** the same word in the Open Fixture Library and several consoles;
grandMA3 shows it as the mode's channel count.

### Element

One controllable part of a device: a node in the tree a Mode declares. Every
Element has a key unique within its Mode (`aura`, `pixel-3`), a name, an ordered
list of child Elements and a set of Parameters. The root Element stands for the
whole device and holds device-wide Parameters such as a master dimmer or a
control channel. A device with one beam and no parts is a single root Element.

Elements form a tree of any depth, so a strobe can be `Strobe → Section 1..8`
next to `Backlight → Panel 1..8`, and a moving head with a pixel ring can be
`Beam` next to `Ring → LED 1..12`. Intermediate Elements are the way a Mode says
"these parts belong together"; they may have Parameters of their own or none.

Setting a Parameter on an Element that does not have it, but whose descendants
do, sets it on every descendant that has it. An Element that lacks a Parameter
its descendants share shows their values as a summary. This is what makes
"color the whole Backlight" and "color Panel 3" the same gesture. The summary
is designed here and shown from slice 2; in slice 1 an intermediate Element's
inspector lists only its own Parameters.

Elements are not Installation entities. They are derived from the Mode of the
Fixture's Fixture Type and referenced everywhere as
`<fixtureId>/<key>`, so a Fixture Set or a Look Layer row can point at
`Panel 3 of Atomic 2` without a row for it. A key is unique within its Mode,
so the reference is as stable as an id: changing a Fixture's Mode keeps every
reference whose key survives and drops the rest. The one thing a person owns
on an Element is its Tags, stored on the Fixture keyed by Element key, and
dropped with the key like any other reference.

Do not call an Element a Fixture, a Head, a Cell or a Sub-fixture; do not call a
non-root Element a Pixel unless it is one.

**Elsewhere:** QLC+ "head": a flat list, one per light source, a channel belongs
to at most one head and common channels stay outside every head. grandMA3
"sub-fixture" or "child fixture": a tree from the GDTF geometry, addressed
`5.1`, `5.1.2`; selecting the parent selects one fixture, and a value set there
for an attribute only the children have goes to the children. The Open Fixture
Library "pixel" of a "matrix".

### Attribute

One entry of the project's fixed vocabulary of controllable things: a key, a
Parameter kind, a unit and a default. Examples: `dimmer` (number, percent),
`color` (color), `pan` and `tilt` (number, degrees), `strobe` (number, hertz),
`shutter` (choice), `gobo1` (choice), `gobo1-shake` (number, 0 to 1),
`gobo1-rotation` (number, rpm), `prism` (boolean), `prism-rotation` (number,
0 to 1), `zoom`, `focus`, `iris`, `color-temperature` (number, kelvin),
`control` (choice). A repeated thing gets an ordinal in its key (`gobo1`,
`gobo2`). Each Attribute
also carries a family tag (Intensity, Color, Position, Beam, Gobo, Control)
used only to group rows in Studio; it is a field, not a concept.

There is one `color` Attribute for every fixture, mixing or not. A colour wheel
fixture has a `color` Parameter with a discrete gamut (see Parameter); there is
no separate wheel Attribute to program.

A choice Attribute is closed or open. Closed, its options are the
vocabulary's on every fixture (`shutter`: closed, open), so "open" means one
thing everywhere. Open, the Fixture Type declares the options (`gobo1`: the
wheel's slots; `control`: the functions this device has), each with a key
and a label, so a Look Layer row over several wheels offers the union of
their options by key and a member without the chosen key stays at its
Default.

Attributes exist so that programming can say "the dimmer of everything
selected" and mean the same across brands. A Fixture Type may declare a custom
Attribute for something the vocabulary lacks; it is namespaced to that type and
never matches another type's.

Do not use Attribute for a value; a value belongs to a Parameter.

**Elsewhere:** grandMA3 "attribute" (a global list, grouped in features and
feature groups; note that grandMA3's own word "parameter" means something else,
a counted unit of output). QLC+ has no attribute; the nearest thing is a
channel's "preset" such as `IntensityRed` or `PositionPan`. GDTF "attribute",
OFL "capability type".

### Parameter

An Element's concrete version of one Attribute in one Mode: the Attribute's kind
and unit, plus this device's range, step, options, default and highlight value,
and the Channels its Encoding writes. `Aura` in the Atomic's 14ch Mode has a
`color` Parameter feeding three Channels and a `dimmer` Parameter feeding one;
`Panel 3` of the rig's zoned strobe has its own `color` Parameter.

A Parameter has one of four kinds, the same four Difracta uses: number, color,
choice or boolean. Numbers carry a unit and a range in physical terms when the
library knows them (degrees, hertz, milliseconds, kelvin) and 0 to 1 otherwise;
intensity is always 0 to 1. A color is device-independent, one RGB color, and
never a set of emitter levels. A choice lists options with a key, a label and
optionally a swatch or image, such as gobo slots or control functions.

A color Parameter declares a gamut: continuous for mixing fixtures, or discrete
for a colour wheel, a list of swatches with the wheel's real colours (and
half-positions when the wheel allows them). A continuous colour landing on a
discrete gamut snaps to the swatch nearest in hue, the way the APC mini
module's hardware palette snaps to the pad's native colours, and Studio shows
the swatch chosen beside the colour asked. Brightness is set aside before the
match: it is the colour's largest component, what a mixing fixture drives its
emitter at, and on a wheel it multiplies the dimmer at Encoding, so a dim red
is a dim red on both and a fading Rainbow keeps its slot. Black and grey have
no hue and land on the white slot, dark, which is how the vocabulary's black
Default rests on a wheel. Brightness stays with `dimmer` in the model; a
colour never drives intensity on its own.

A Parameter may feed zero, one or many Channels, and a Channel may be fed by
several Parameters; see Encoding.

A colour on a wheel may declare a **settle time**: how long the wheel needs
to reach a new slot, in seconds, as a `base` plus a `perSlot` term for every
slot it crosses. Slots are counted along the swatches, which are listed in
wheel order, and a wheel is taken never to wrap. GDTF carries the same as
RealFade; when the library lacks it, a person measures it from video of the
unit. Declaring it is what turns Settle on for that Parameter.

The word has two homes, the same two as in Difracta. An **Element Parameter**
is a fixture control: many Layers contribute to it and Resolve composites them.
A **Visual Parameter** is a Layer setting declared by a Visual's Parameter
Schema, such as Shimmer's colour or rate: one source at a time, by hand or
through a Parameter Link. Both share the shape (kind, unit, range, default,
Address) so one Control edits either; say which home when the sentence is
ambiguous.

Do not confuse with grandMA3's "parameter". Do not put a Parameter's value in
the Mode: a Mode declares Parameters, an Installation holds Parameter Values.

**Elsewhere:** the closest is grandMA3 "attribute of a fixture" together with its
GDTF channel functions; QLC+ has no layer above the channel, so a QLC+ Parameter
is the channel itself.

### Parameter Value

One value for one Parameter of one Element, in the Parameter's kind and unit.
Parameter Values are what Look Layer rows store, what Contributions carry, what
Resolve produces and what Encoding reads. The resolved one is live state that
Studio and the CLI can read; it is never written directly, because the stack
is the only road to a fixture (see Controller and Parameter Link).

**Elsewhere:** grandMA3 "value" of an attribute in the programmer or a cue; QLC+
a channel value 0 to 255 in a scene.

### Default

The Parameter Value a Parameter takes when nothing sets it: the state the
fixture rests in. Defaults are declared by the Mode and are what a fresh Installation
outputs: shutter open, dimmer zero, colour black, pan and tilt centred,
control "no function". Colour rests at black so a tint Layer over nothing
reads as that colour dimmed, not as a wash over white; open white is a
Look Layer's job.

**Elsewhere:** grandMA3 default values in the fixture type; QLC+ default channel
values in the definition.

### Highlight

An optional per-Parameter value the Mode declares for making a fixture visibly
identifiable: dimmer full, color white, shutter open, gobo open. The Runtime
applies them to the real fixture, so a person sees on the truss which device
they picked; before any Layer exists it is the only way light leaves an Output.

Each Element has a boolean Address `element/<fixtureId>/<key>/highlight` in the
operational state, next to Blackout: a performance write, replicated, never
saved, never undoable. Studio holds it from mouse down to mouse up; the CLI
holds it for two seconds by default, with `--on` and `--off` for a sticky
switch. The Runtime clears any highlight after thirty seconds, in case the
client that set it vanished. Highlighting a non-root Element lights that part
alone.

**Elsewhere:** grandMA3 "highlight" values in the fixture type, applied to the
selection while the Highlight key is on; QLC+ has no equivalent beyond flashing
an intensity channel.

### Action

A byte a Mode holds on one Channel for a stated time, for what a fixture does
on command rather than in a look: a reset, a lamp strike. The Mode declares
each with a name, a Channel, a byte and seconds. An Action is a trigger
Address `fixture/<fixtureId>/action/<key>` and performance input: never
saved, never undone. Fired, the Runtime writes the byte over the Fixture's
encoded bytes after Resolve, Blackout kills it with the rest of the frame, and
the Runtime drops it when the seconds are up; firing it again restarts the clock, and
`fixture.action.end` stops it early. A Fixture's inspector draws one button
per Action, and the CLI runs one with `refrata action`.

A look never holds an Action: a `control` row in a Look Layer is for options
that are safe to hold for as long as a Scene plays, and a function that must
end on its own is an Action instead.

**Elsewhere:** GDTF "Maintenance" attributes and QLC+ "Maintenance" presets
name the family; both leave holding and releasing to the operator.

### Encoding

The Mode's rules that compute each Channel's bytes from the Parameter Values of
its Element and of that Element's ancestors. Encoding is the only place the
project ever converts between Parameters and DMX, and it runs one way:
Parameters to bytes.

The rules cover every shape that real fixtures have:

- one Parameter, one Channel: `dimmer` scaled to one byte;
- one Parameter, several Channels: `color` split into red, green, blue and an
  extracted white; `pan` spread over a two-byte Channel;
- a Parameter with no Channel of its own: a `dimmer` on a fixture with only RGB
  channels multiplies the color bytes (a "virtual dimmer");
- several Parameters, one Channel: `shutter` and `strobe` share one byte, and
  the rule states which wins (a strobe rate above zero beats an open shutter);
- a Channel whose meaning depends on another Parameter: `gobo1-rotation` writes
  the same byte as `gobo1-angle` and a `gobo1-mode` choice decides which rule
  applies;
- a choice mapped to byte ranges: gobo slot 3 is byte 40, a control function
  "lamp on" is byte 12; a boolean mapped to two ranges: prism in or out;
- a number that shares a byte with a choice or a boolean and only speaks
  above zero: gobo shake over the chosen slot's shake range, prism rotation
  over the spin range once the prism is in;
- a colour on a discrete gamut: the nearest swatch's byte range, its
  brightness multiplying the dimmer, and on a CMY fixture the inverted
  components.

Importers from OFL, GDTF and `.qxf` produce Encoding rules; a person authoring a
Fixture Type composes them from a small set of primitives, which the Fixture
Editor offers by the names the file gives them: Scale, Color, Multiply,
Wheel, Range, Switch and Spread, each only for the kind of Parameter it
reads. Studio never shows them to a programmer.

Two fixed rules of the first build: a `color` landing on red, green, blue and
white emitters takes the white as the smallest of the three and subtracts it
from each of them, so the hue stays exact (a setting to choose otherwise is
deferred); and Encoding ignores the alpha of the resolved colour, since it
sees one colour, not a blend. A Look row's colour alpha is spent earlier, in
Resolve, where it weighs the Contribution.

**Elsewhere:** GDTF channel functions with physical from/to plus relations of
type Multiply and mode masters; QLC+ capabilities (byte ranges with names) with
tool code that knows the presets.

## 3. Rig

### Installation

The top-level document: one complete production, held one at a time by the
Runtime and saved as one `.refrata` file. An Installation owns its Rig and its
programming. The word is Difracta's, kept so the two projects share a shell;
"show" is what consoles say and is not a term here (QLC+ also uses it for a
timeline function).

**Elsewhere:** grandMA3 "show file", QLC+ "workspace".

### Document Mode

What a connection may do with the Runtime's `.refrata` file, decided by how the
Runtime was started. **Pinned**: the Runtime holds the one file it was started
with; clients save and revert it, and cannot create, open or close an
Installation nor save it to another path. **Free**: clients on the Runtime's own
machine can do all of those; a client on another machine is still pinned.

### Desktop

The installable application: a window showing Studio. In **local mode** it
starts a Runtime on the same machine and stops it when it quits, with native
dialogs for opening and saving Installation files and the operating system's
ways of opening one (a double click, recent documents); that Runtime reaches
the USB DMX widgets like any other. In **remote mode** it starts none and shows
the Studio of a Runtime running elsewhere. Its **launch page** is where a
person chooses between them. Studio inside Desktop is the same Studio a browser
shows. Do not call it `the app`, `the Electron app` or `the shell`.

### Rig

The physical half of an Installation: its Universes, Outputs, Fixtures with their
Elements and Tags, and Fixture Sets, plus its Fixture Types. The Rig
is what the setup phase produces and what programming takes for granted. It is
a layer name, not an entity.

**Elsewhere:** grandMA3 "patch" in the broad sense; QLC+ fixtures plus
input/output configuration.

### Fixture

One device in the Rig: a name, a Fixture Type, a Mode, a Patch and the Element
tree the Mode gives it. A Fixture is the root Element of that tree, so anything
said of Elements is true of it: it is selectable, it carries the device-wide
Parameters, and setting a Parameter on it that only its parts have fans down to
the parts.

Fixtures are Installation entities with stable ids and unique names. The
`fixtures` table holds `group` and `fixture` rows sharing Difracta's tree shape,
so Fixtures are arranged in navigator Groups like every other entity; Elements
are not rows, and nothing can be dropped into a Fixture in the navigator. Two
Fixtures may share a Fixture Type and Mode; each still has its own Elements,
derived from that Mode.

Do not say "physical fixture" or "logical fixture": the device is the Fixture
and its controllable parts are its Elements.

**Elsewhere:** grandMA3 "fixture" (with a fixture id and sub-fixtures), QLC+
"fixture" (with heads).

### Patch

The assignment of a Fixture to one Universe and one start DMX Address. A Fixture
may be unpatched and still exist, be selected and be programmed; it then
contributes to no DMX Frame. Two Fixtures cannot overlap in one Universe: the
command refuses and names the colliding Fixture, and a Mode change whose
Footprint would collide is refused the same way rather than unpatching. A new
Fixture takes the next free address in its Universe, and a new Installation
starts with one Universe named `Universe 1`, so the first Fixture needs no
setup step.

A Mode's Footprint is one contiguous run in v1; fixtures whose modes span two
separate address ranges are deferred.

**Elsewhere:** grandMA3 "patch" (universe.address, may be unpatched, may also be
"multipatched"), QLC+ universe plus address on the fixture.

### Tag

A plain-text label on an Element. A Mode declares Tags on the Elements it
creates (`aura`, `beam`, `panel`, `bottom`, `odd`, `row-1`), imported from Open
Fixture Library pixel groups and GDTF geometry names; every Element's own key
is a Tag, and a Fixture's root carries its Fixture Type's key as a Tag
(`atomic-3000-led`). A person adds Tags in the Rig to a Fixture (`truss-left`,
`floor`, `warm`) or to any Element of one (`hero` on one Panel); a Fixture's
Tags are the Tags of its root Element. Navigator folders carry no Tags.

Person Tags are stored on the Fixture, keyed by Element key, so removing the
Fixture removes them and a Mode change that drops an Element key drops that
Element's Tags with a removal warning. Declared Tags cannot be edited or
suppressed; the inspector shows them as locked chips beside the person's own,
so a Fixture hung upside down keeps the library's `bottom` and the person
tags its Panels to say otherwise. A person's Tag takes the declared shape,
lowercase with digits and hyphens, and is normalised as typed ("Truss Left"
becomes `truss-left`), so `Wall` and `wall` are never two Tags. With several
Fixtures and Elements selected, one Tags field adds to or removes from all of
them in one undo step.

A Tag is not an entity: there is no list of Tags to maintain, and a declared
Tag and a person's Tag with the same text are the same Tag. Three guards stand
in for the entity: Studio completes a Tag from every Tag present in the rig, a
Tag in a Rule that no Element carries is marked "matches nothing", and
renaming a Tag rewrites it on every Fixture and in every Rule as one undo
step.

Tags are not copied onto children. They count downward only while a Rule is
being matched; see Fixture Set. Tags are how Fixture Sets are written by
rule, and how a Mode's own groupings ("all bottom Panels") reach the whole rig
without a Set per Fixture.

**Elsewhere:** the Open Fixture Library "pixel group" inside one fixture;
grandMA3 fixture "classes" and "layers" in the patch, which only organize.

### Fixture Set

A named, ordered collection of Elements, stored in the Installation for picking a
selection in one gesture and for use as a Target: `Wash Left`, `Wash Checker
A`, `All Aura Panels`, `Atomic Bottom Panels`. It is written one of two ways,
never both:

- by list: an explicit ordered list of Elements, from any Fixtures and any
  depth, so one Set may hold a whole Fixture next to one Panel of another;
- by rule: an ordered list of Rules, resolved live. A Rule is a list of Tags
  and asks for all of them; the Set is the union of its Rules. There is no
  "or" inside a Rule and no "not" anywhere: "or" is a second Rule.

A Rule is matched walking down from each Fixture's root: the first Element at
which every Tag of the Rule has been met, on it or above it, is the member,
and nothing below it is added. So `truss-left` on a Fixture tagged
`truss-left` gives that Fixture's root and none of its Panels; `panel` +
`truss-left` is not met at the root, which has no `panel`, and is met at each
Panel; `odd` + `atomic-3000-led` is every odd Panel and Section of every
Atomic. A Rule with no Tags is met at every root: it reads "every Fixture",
and a Set `All` is a Set a person makes with that one Rule. There is no
built-in Set.

Members come Rule by Rule, the first Rule's first, and an Element matched
twice keeps its first place, so "left truss, then right truss" is the order of
the Rules. Within one Rule members follow the Fixtures' order in the
navigator, then tree order inside each Fixture. A member whose ancestor is
also a member of the Set is dropped, whichever Rules brought them, so a Set
never holds a Fixture and one of its own Panels through its Rules.

Order is part of the Set and is what effects spread along: a Visual walks its
Targets in the Set's order and in no other, so a Chase that zigzags is fixed
by reordering the Set (the Fixtures in the navigator for a rule Set, the list
for a list Set), and the Set inspector says which order it has. Ordering
members by Position was declined. A Fixture Set only
points; it stores no Parameter Values. Removing a Fixture removes it from every
Set, and a Mode change that drops an Element key drops that member with a
removal warning. An empty Set is allowed. A grid arrangement for spatial
effects is deferred; see docs/moving-heads-and-geometry.md.

A rule Set persists its Rules, so a Fixture added later with the right Tags
joins the Set on its own and takes whatever a Look Layer says about that Set.
"Convert to list" freezes the current members into a list Set, one way: from
then on a newly tagged Fixture no longer joins, and the inspector says so. It
is the way to take one member out of a rule or to order members by hand.

In Studio a rule Set is a row of the Sets section with its own icon. Its
inspector holds the Rules, one line of Tag chips each, with "Add Rule" and
drag to reorder, then the live Members as a read-only list with a count, and
"Convert to list". The Rig View outlines the members as it does for any Set.

Sets by list ship in slice 2; Sets by rule in slice 3.

Do not call a Fixture Set a Group: Group is the navigator folder, as in
Difracta, and has no meaning in the Rig.

**Elsewhere:** grandMA3 "group" (a stored selection with order and selection
grid positions), QLC+ "fixture group" (fixtures or heads on a grid, used by RGB
Matrix). Neither has Sets by rule.

### Selection

The ordered list of what a Studio session has selected, of any kind: the
inspector shows one selected thing's own settings, or for several a summary
of them. Click replaces it, shift-click adds, ctrl-click toggles, in the Rig
View and in every navigator row, and a marquee drag on empty canvas adds what
is inside it: whole Fixtures, or the Elements of one partly covered. When the selection is only Fixtures, Elements and Fixture
Sets it can be used as Targets: "Add to Look Layer", "Add to Set" and "New
Set" sit on its inspector and on the row's context menu, in selection order,
which becomes the Target order. Selection is per Studio session, never
saved; a Fixture Set is its saved form. Programming itself does not read the
Selection: Layers read their Targets.

**Elsewhere:** grandMA3 "selection" (with a selection grid), QLC+ has no
persistent selection outside an editor.

## 4. Composition

Terms for authoring a show as a stack of Layers, the Difracta way. Reasoned in
[docs/layers-model.md](docs/layers-model.md), [docs/visuals-and-links.md](docs/visuals-and-links.md)
and [docs/transitions.md](docs/transitions.md).

### Target

What a Layer renders into: one Element or one Fixture Set. A Layer holds an
ordered list of Targets. To a Visual a Target is one opaque controllable thing
that accepts Contributions; the Runtime expands it to Elements and applies the
Rig's fan-down rule.

When two Targets of one Layer reach the same Element for the same Attribute,
the Element's own Target beats a value fanned down from an ancestor Target,
and among equals the later entry in the Target list wins. So a Layer with the
Fixture root and its Panel 3 as Targets says "all green, Panel 3 white".

A member of a Set Target and that same Element as a Target of its own are
equals, so the later entry wins there too. The Set Target's block in the Look
Layer inspector lists its live members, each with "Override", which adds that
Element as a Target right after the Set and selects it; dragging it above the
Set loses the override.

Do not say "Fixture Target"; Target is the whole term, as in Difracta.

### Spread

A flag on one Target entry of a Layer. Off, a Fixture Set is one Target. On,
the Set is replaced at resolve time by its ordered members, one Target each, so
a Chase given `All Atomics` spread steps device by device and given `All Aura
Panels` spread steps panel by panel. A spread Element expands to its children
in tree order, so one pixel bar chases along its pixels without a Set of its
own, and a spread Strobe root is its `backlight` and its `strobe`, not the
sixteen parts. Spread is one level deep; grids are deferred. A Look Layer
ignores Spread, since every member takes the same row either way, and hides
the control. On a Visual Layer each Target entry has a Spread toggle showing
the live expansion ("24 Targets" beside `All Aura Panels`); a Target arrives
not spread, whatever the Visual. `refrata layers` prints each Target's
expansion.

### Contribution

One value for one Parameter of one Element with an alpha from 0 to 1, produced
by a Layer for one frame. It is the lighting counterpart of Difracta's RGBA
pixel: the unit everything composes in. Every Parameter kind has an alpha, not
only colour. In Studio the alpha field of a row is labelled "Alpha"; the word
Contribution names the whole value-and-alpha, not the alpha.

### Release

A Contribution with alpha 0, or the absence of one: the Layer says nothing
about that Parameter and what is below shows through. Release is transparency
for every Parameter kind, and it is how a Layer above leaves a number set by a
Layer below in force instead of overriding it with zero.

### Blend Mode

How a Contribution combines with what is accumulated below it, per Parameter
kind: `normal` (alpha-over for colours, crossfade toward the value for numbers,
top wins at alpha one half for choices and booleans), `add`, `multiply`, `max`
and `min`. `max` on `dimmer` is the console's HTP; `add` on `pan` is a relative
offset.

### Resolve

The Runtime's per-frame computation of every Element's Parameter Values: start
from the Mode's Defaults, apply each Layer's Contributions bottom to top with
its opacity and Blend Mode, then hand the result to Encoding. A colour on a
discrete gamut is snapped to its swatch as part of Resolve, so Filters, Studio
and Encoding all see the swatch the fixture will actually show. Resolve happens
in the Runtime at the Output rate; Studio shows resolved values it is streamed.

### Parameter Trace

Why an Element's Parameter has the value it has: pinned to one Element and
some of its Parameters, it shows, for this frame and topmost first, the final
Parameter Value, then Settle, the swatch snap, a held Highlight, Master and
the clamp to the range, each only when it changed the value, then every Layer
of the playing Scene that gave it a Contribution, with the weight it was
blended at (opacity, Layer Fade and Groups above, times the Contribution's
alpha and a colour's own), what it gave and the value after it, then the
Default. A disabled Layer, one at opacity 0 or one in a Group that is off
gave nothing and is not listed. It is recorded by Resolve itself during the
real output tick, so it never disagrees with what goes out. It stops at the
Parameter Value: no Channels, bytes, DMX Tester or Blackout. Read-only and
never saved. In Studio it is a centre tab, opened by a Parameter's Trace
button in the inspector and live while open; the CLI has `trace`.

### Scene

A saved, ordered stack of Layers, topmost first, as in Difracta. One Scene is
active at a time, and playing one is a cut. A Scene is complete: nothing
tracks from the previous one, and what no Layer sets is at Default. Scenes
separate the very different parts of a show, one artist or one game each; a
show is performed inside one Scene by showing and hiding its Layers and
moving Controllers, so there is no crossfade between Scenes.

Selecting a Scene in Studio edits it and does not play it; the play button on
its row does. The Rig View always shows the active Scene, and the status
strip warns when the Scene being edited is not the one playing, so a show is
never changed by clicking around the navigator.

### Layer Fade

The envelope a Layer runs when its effective `enabled` flips, so a Macro or a
Controller can show a Layer and it eases in instead of snapping. Every Layer,
Groups included, carries a fade in and a fade out, each a time from 0 to 30 s
(default 0, a cut) and a curve: Linear, Ease in, Ease out, Ease in out or
Bounce (Bounce reaches the target at two thirds of the time, snaps halfway
back and climbs again, never passing it). Enabling ramps the envelope up over the fade in; disabling ramps
it down over the fade out while the Layer stays in the stack and its Visual
keeps running. A flip mid-fade reverses from where the envelope is, along the
other direction's curve, over the other direction's time scaled by the
distance left, so a quick on-off never overshoots. Time and curve are read
at the flip; a fader ridden on the time during a fade changes the next fade.

A Layer's weight in Resolve is its opacity times its envelope, times the same
of every Group above it, so a Look Layer easing in is a crossfade from the
stack below to its values, and choices and booleans switch where the weight
crosses one half. A fade starts only when `enabled` flips while the Scene is
playing: playing a Scene, opening a document, starting the Runtime or adding
a Layer lands every Layer on its final value. Undo flips `enabled` too, and
fades like any flip.

The four fields are Addresses (`layer/<id>/fade/in/time`, `.../in/curve`,
`.../out/time`, `.../out/curve`); a time takes a Controller. In Studio they
are the Layer inspector's Fade section, collapsed by default like the Layer
section; on the CLI, `refrata layers fade <layer> in|out <seconds>`. Manual
fades remain a Controller on opacity. Swapping two sibling Layers with fades
dips a little toward the stack below at the midpoint; fade the new one in
first and cut the old one once covered, or see the Selector Group in
docs/transitions.md. Times per row, a switch point for discrete values and a
per-firing time on a Macro are deferred; docs/transitions.md says why.

### Layer

One entry in a Scene's stack: name, enabled, position, opacity, a Layer Fade
in and out, and for every kind but a Group an ordered list of Targets with
Spread flags and a Blend Mode. Layer opacity is the fader: give it a
Controller and a hub rides it. A Layer is one of four kinds: Look Layer,
Visual Layer, Filter Layer or Group.

### Look Layer

The static Visual: a Layer whose rows are not declared by code but derived
from its Targets, one row per Attribute found across their Elements. Rows are
stored per Target, an Element or a Fixture Set: one row per Attribute, each a
value (with an alpha stored for later, read as 1 today; a colour's own alpha
weighs the row instead, so green at 10 % is a faint green), released when
absent.
Beside them the Layer holds its "All Targets" rows, one per Attribute found
across the Targets: every Target takes them unless it has its own row for
that Attribute, which overrides. A Set Target's rows fan to its members, so a
member added later inherits them without reopening the Layer; to override
one member, that Element is added as a Target of its own after the Set
("Override" on the member) and wins by the Target rule. Every row, All Targets included, is an Address
(`layer/<id>/row/<target|all>/<attribute>`), so a Controller can drive it
through a Parameter Link and the row shows who drives it. It is the console's
programmer frozen into a Layer, and the most common Layer in a show.

A table of values per Element inside one Set Target was declined for good: it
would be a second way to say what a Target of its own already says, and with
a rule Set it would keep rows for members that have left. A value that is per
Element by nature (a mover's Aim) is one Target per Element, or a row linked
to a Preset, which holds the table outside the Layer.

### Aim

The `pan` and `tilt` of one Element, taken as one thing: where a mover
points. Wherever one owner has both (a Look Layer's rows, a Preset's rows, a
Region's corners or centre) Studio shows them as one Aim row: two readouts in
degrees to one decimal, each typeable, a pad that nudges as it is dragged, and
the arrow keys, which nudge the focused row by `aim.nudge` degrees, with
shift by `aim.nudgeCoarse` and ctrl by `aim.nudgeFine`. Its limits are the
widest range the Parameters it reaches cover together: a value is held
within them, and one that some of those Elements cannot reach is flagged
with their names.

An Aim is a way of showing and editing, not a Parameter kind: `pan` and
`tilt` stay two Attributes, two rows and two Addresses, so a Visual's Slots,
a Blend Mode of `add` on one axis, a Limit Filter on `tilt`, OSC and the CLI
are untouched. The row has one link button whose menu has three parts: Aim,
which links both axes to a Preset, or unlinks both, in one undo step; Pan
and Tilt, which link one axis to a Controller or a Preset. Each readout
shows its own source, and the arrows move only an axis that is free.

Do not call an Aim a Position, which is a Fixture's place on stage, nor a
focus, which is the lens Attribute.

**Elsewhere:** grandMA3 stores pan and tilt together through the fixture
type's activation group and edits them on the dual encoders; QLC+ has an XY
pad in its Virtual Console and position tool.

### Preset

A named bundle of Parameter Values that Layers link to instead of holding
their own, so that fixing the Preset fixes every Layer: `Table Blue`,
`Ceiling`, `Warm White`. It has the shape of a Look Layer's content and none
of its place in a stack: an ordered list of Elements, rows per Element, one
per Attribute, and All Elements rows that every Element takes unless its own
row overrides them. It holds any Attribute; most hold an Aim per mover. A
Preset is an Installation entity, arranged in navigator Groups like every
other, and belongs to no Scene. Its rows are Addresses
(`preset/<id>/row/<element|all>/<attribute>`), edited as the document is:
undoable and saved, and a Controller can be linked to one.

Its rows are keyed by Element, never by Set: adding a Fixture Set to a Preset
adds the members the Set has now, and a Fixture that joins the Set later is
added by hand. An Element's row can name any Attribute the Element or its
parts have, and fans down to the parts as a Look Layer row does; an All
Elements row can name any Attribute of the vocabulary, since the Layers that
link to a Preset bring Elements it does not list, so a Preset of one colour
needs no Elements at all.

A Preset contributes nothing by itself. A Look Layer row takes it through a
Parameter Link: each Element the row reaches takes the Preset's row for that
Element, else for its nearest ancestor that has one, else the All Elements
row, else is released. One Link on the All Targets Aim row of a Layer whose
Target is `All Movers` sends every mover to its own entry. Studio and the
CLI list under a linked row what each Element takes and name the ones the
Preset has nothing for.

A Preset can grow out of rows: made from a Look Layer row, or from an Aim's
two, it lists the Elements those rows reach, each holding what it shows from
the row now, and is linked to them in the same step, so nothing on the rig
changes.

A Preset's entries go with a removed Fixture and with an Element key a Mode
change drops. Removing a Preset warns with the Layers that link to it, and
their rows are released; undo brings the Preset, the Links and the rows
back. The CLI has `presets`.

Do not call a Preset a Palette, a Position or a Look.

**Elsewhere:** grandMA3 "preset" in a preset pool, per feature group,
referenced by cues; QLC+ has no counterpart, its nearest being a Scene
function copied into others.

### Calibration Mode

Difracta's term for seeing on the real thing what is being set. Here it is
the focus of one Aim: while it is on, the Aim's Element takes its Highlight
values and that Aim, written after Resolve, so the beam is visible and where
the Aim says whether its Layer is disabled, covered by Layers above or
moved by a Visual. Nothing else on the rig changes unless asked: the rest may
be left as it is, dimmed or dark, and the other Elements of the same owner
may be shown at their own Aims in `calibration.markerColor` (red in
settings). Tab and shift-tab move the focus to the next Element of the owner.

Calibration Mode is operational Runtime state: never saved, never undone,
and dropped by the Runtime when the client that set it goes quiet. Blackout
takes precedence. The nudges made during it are ordinary edits of the Aim.

### Visual

Code in the Catalog that animates Parameters over time: LFO, Shimmer, Chase,
Strobe, Shutter, Pump, Rainbow, Static Number, Static Color, Figure, Sweep,
Ballyhoo, Fan, Flyout, Meter, Counter, Timer, Reveal, Roulette, and the
Geometry Visuals Wipe, Radar, Spectrum and Ripple. A Visual declares its Slots with a default
binding each, its Parameter Schema, the Cues it answers, whether it
distributes across Targets, the Blend Mode a new Layer of it starts with when
that is not Normal, and one line saying what it is. It
is written against kinds, never against a fixture. It runs in the Runtime
only, on the Output tick and in the Output's process; Studio and the CLI never
run one, and the Rig View shows it through the Resolved Stream.

One instance exists per Visual Layer of the playing Scene. It is made when
the Scene plays and disposed when another Scene plays; it is stepped with
`dt` every frame whether its Layer is enabled or visible, so two Chases at
one rate stay in step when the second is enabled mid-song. No edit remakes
it (a Parameter, a binding, a Target coming or going); only choosing another
Visual for the Layer does. Playing the Scene that is already playing remakes
every instance, which is how one pad re-syncs a whole Scene.

Each frame the instance receives its Layer's Targets after Spread, in order,
each as a stable key, an index and the count, and nothing else: no Tags, no
Position, no Attributes; a Geometry Visual alone also gets each Target's
point in its Layer's Frame. State a Visual keeps per Target is kept by key, so
a Fixture joining a rule Set mid-show moves no sparkle. A Visual that
distributes across Targets (Chase, Rainbow) says so, and Studio warns when
such a Layer has one Target after Spread and offers to spread it; it is a
hint, never a refusal, and every Visual accepts any number of Targets.

Visuals come in two families. A value Visual (LFO, Rainbow, the Statics,
Figure and the other movement Visuals, Shutter, Pump) writes a moving value
at alpha 1. An envelope Visual
(Shimmer, Chase, Strobe, Meter, Counter, Timer, Reveal, Roulette) writes a
fixed value, its `color` or `level` Parameter, at a moving alpha and says
nothing about a Target outside its envelope, which is a Release: what is
below shows through, and "dark between sparkles" is a Look Layer with
`dimmer` 0 underneath.

Shutter and Pump gate what is below them: they write a number from 0 to 1 on
`dimmer` and ask for the Multiply Blend Mode, so the colours underneath stay
as they are. A new Layer starts on the Blend Mode its Visual asks for, and
changing a Layer's Visual moves the Blend Mode along only while nobody has
chosen another.

What a Visual counts (a Counter's points, a Timer's elapsed time, where a
Roulette landed) lives in its instance, so it starts over whenever the Scene
plays. A score that has to outlive a Scene is a Controller linked to a
Meter's `value`.

Rates are in hertz everywhere (cycles, steps or firings per second), so one
tempo Controller links to every rate and the Links' anchors carry the
multiples.

### Cue

A named trigger a Visual declares, Difracta's term with Difracta's meaning:
the Address `layer/<id>/cue/<key>`, no payload, a performance event that is
never stored, undone or replayed, fired by a Macro, OSC, the CLI or a button
in the Layer's inspector. Chase answers `step` and `restart`, Shimmer `fire`,
LFO and Rainbow `sync`, Counter `add`, `remove` and `reset`, Reveal `reveal`
and `hide`. A Cue carries no value, so "reveal green" is a Macro that sets
the Reveal's `color` and then fires `reveal`. A Visual with an automatic rate fires its own Cue at
that rate, so rate 0 leaves it to the hub and a `step` from the hub re-arms
the timer on the beat. A Cue reaches the instance of a Layer in the playing
Scene, enabled or not; a Layer of any other Scene has no instance and the Cue
is dropped.

Do not confuse with a console's cue, a stored look in a sequence; that is
nearer a Scene here.

### Slot

One typed output a Visual declares, a number or a color: an LFO has one
number Slot, Rainbow one color Slot, Figure two number Slots (`x`, `y`),
Shimmer and Chase a color Slot `color` and a number Slot `level`. Numbers
leave a Slot in 0 to 1; a Slot in degrees (Fan's) spreads its
Attribute's whole range over it, so its Visual's degrees mean degrees at
the default binding, and a Slot along a Region writes fractions of the
Region. Each frame a Slot carries, per Target, a value and an
alpha, or nothing. A Visual is written against kinds, never against a
fixture; it does not know whether its number Slot ends up on a dimmer or a
zoom.

### Slot Binding

A Layer's assignment of one of its Visual's Slots to one Attribute, or to
none. A number Slot binds to any number Attribute, with two anchors mapping
0 and 1 into the Attribute's units, exactly as a Difracta Parameter Link maps
a Controller; a color Slot binds to a color Attribute and has no anchors;
choices and booleans are not bound. A Visual declares a default binding for
each Slot (`x` to `pan`, an LFO's Slot to `dimmer`, Shimmer's `color` to
`color` with `level` unbound, Chase's `level` to `dimmer` with `color`
unbound); the Layer may rebind, so one LFO serves dimmer, strobe, zoom or
iris, and a Shimmer with both Slots bound is a bright white sparkle over a
dim look, in step because it is one instance. One Slot reaches one Attribute;
an LFO on dimmer and on zoom is two Layers. A Contribution lands on every
Element of the Layer's Targets that has a Parameter for the bound Attribute,
fanning down as a Look Layer row does; the others ignore it. The Slots a
Visual runs along its Layer's Region have no binding while the Region is
there.

Anchors and Visual Parameters divide the work. Anchors calibrate to the
fixtures, are set once per Layer, are not Addresses, and show in Studio as a
range in the Attribute's units ("dimmer 0 % to 60 %"). Visual Parameters
shape the output inside the Slot's 0 to 1 and are Addresses, so they are
performed: an LFO's `low` and `high`, an envelope Visual's `level`. One
Controller on the `high` of five LFO Layers pulls them all down while each
Layer's anchors keep the fixtures equalised.

### Visual Layer

A Layer running one Visual over its Targets: the Visual's id, its Parameter
Values, one Slot Binding per Slot, Targets with Spread, opacity and one Blend
Mode shared by every Slot. Each frame it produces one Contribution per bound
Slot per Target. Its Addresses are those of any Layer plus
`layer/<id>/param/<name>` per Visual Parameter, linkable, and
`layer/<id>/cue/<key>` per Cue. A Layer whose Visual the Catalog does not
know contributes nothing and says so.

### Geometry Visual

A Visual that also sees where its Targets are: each Target's point in its
Layer's Frame, metres from the Frame's centre along its width and height,
with the Frame's size, never stage metres or a Fixture. Wipe (a band of
`color` crossing the Frame), Radar (a wedge turning about its centre),
Spectrum (Rainbow by position) and Ripple (rings from the centre, or in to
it). Its Parameters are fractions of the Frame, so they read the same on a
measured rig and a schematic one; Targets past the Frame's edges still
reach it, and each says what it does there. A Target's point is the centre
of what it draws in the Rig View: a root the whole fixture, a spread bar a
point per pixel, an unspread Set the centroid of its members. It reports a
pose each frame, a few numbers the Runtime streams to a Studio session
that asks, and its definition draws a figure from that pose in Frame
space, which the Rig View shows inside the Frame while the Layer is
selected; no Visual runs in Studio. The order-based Visuals stay
order-based. Reasoned in [docs/geometry-visuals.md](docs/geometry-visuals.md).

### Frame

The rectangle in stage space a Layer running a Geometry Visual measures
its Targets against: a centre, a width and a height in metres, and a
rotation about the centre in degrees, stored on the Visual Layer. Set once
per Layer like a Slot Binding's anchors and never an Address: dragging it
in the Rig View (its outline to move, edges and corners to resize, a
handle to rotate), its inspector fields and `refrata layers frame` are one
undoable command. A new Layer of a Geometry Visual starts with it fitted
around what its Targets draw; "Fit to Targets" does that again. A Layer
of any other Visual has none. It is a coordinate system, not a mask.

Do not confuse with a DMX Frame, one refresh of a Universe's 512 bytes.

### Region

The box in aim space a Layer running a movement Visual draws inside: the
Frame's counterpart for `pan` and `tilt`, stored on the Visual Layer and not
an entity. It is written one of two ways, and kept as written: by corners,
two Aims, From and To; or by centre and size, one Aim with a width and a
height in degrees. Each Aim is typed, one value for every Target, or linked
to a Preset, one per Element, so a Flyout over `All Movers` flies each mover
inside its own box, and a mover the Preset has nothing for is released.
Either axis of an Aim links alone. The typed value stays under a Link, and
is what the Aim goes back to when the Link or the Preset goes.

A Visual declares that it draws inside a Region and which of its Slots runs
along the width and which along the height: Flyout's `pan` and `tilt`,
Figure's and Ballyhoo's `x` and `y`, and Sweep's one Slot along both,
which is a line from one corner to the other. It writes 0 to 1 on them, 0
at From and 1 at To, and sees nothing of the Region; the Runtime maps the fractions onto each
Element as the values land, so a Set that is not spread still gives each
member its own box. Corners may run backwards, which is how a Flyout flies
down on one mover and up on another. A Visual may name the Parameter that
turns what it draws, as Figure's `rotation`; the Runtime turns it about the
box's centre, in degrees of pan and tilt. The Region stands in for the Slot
Binding of those Slots; the Visual's other Slots keep theirs. Like a Frame it
is set once and is not an Address: `layer.region.set` writes it, a run of
edits undoing as one step, and no Controller drives it; what is performed is
a Visual Parameter inside it, such as Figure's `size`. A Link names an Aim's
axis by its place, `layer/<id>/region/<from|to|center>/<pan|tilt>`, which
nothing else resolves.

A typed Aim is held within the widest range the Elements the Layer reaches
cover together, as an Aim of a Look Layer is, and an end of the box one of
them cannot go to is flagged with its name: a corner, or the edge a centre
and its size give.

Under the Blend Mode `add` a Region is centre and size only and its centre
reads as an offset from what is below, so a Figure runs around the position
a Look Layer sets, which is where a Preset then belongs. Corners are places:
typed corners become their centre and size when a Layer is switched to
`add`, a Region with an Aim linked to a Preset refuses the switch, and on
`add` no Aim takes a Preset. Should a file hold corners on `add`, the
Runtime takes their size alone.

A new Layer starts with the Region its Visual declares. A Layer may have
none ("Remove Region"): its Slots then go through Slot Bindings, which is
how one of them reaches another Attribute, and how a Sweep written before
Regions keeps crossing `pan` alone. A file from before Regions is given
them when opened: a Figure's centre, width and height, a Flyout's From,
To, Pan min and Pan max, and a Ballyhoo's Pan and Tilt, as they showed at
that moment through the anchors they had, become a typed Region with the same output, and the Links and
Macro actions on those Parameters go. The CLI has `layers region`.

### Controller and Parameter Link

Difracta's, unchanged in role: a Controller is an Installation-owned named value with an
OSC leaf; a Parameter Link makes one Controller drive one Address, and a driven
Address shows "controlled by" and refuses hand edits. What is linkable is a
Layer's Address: its opacity, enabled, a Visual Parameter, a Look Layer row.
Element Parameters are never linked directly; the stack is the only road to a
fixture, so "a fader on Atomic 2's dimmer" is a Look Layer row with a Link.
Controllers may later be generated (an LFO, an envelope, audio) instead of
set by hand, which is how a Visual-like source modulates another Visual's
Parameter without entering the stack. See docs/visuals-and-links.md.

A Parameter Link's source is a Controller or a Preset. From a Controller it
carries one value through its anchors to any linkable Address, a Preset's
row included. From a Preset it has no anchors, since a Preset's values are
already in the Attribute's units, and it carries one value per Element, so
it drives only what is resolved per Element: a Look Layer row of any
Parameter kind, choices and booleans too, and an Aim of a Region. Either way
the driven row shows its source and refuses hand edits. Unlinked from a
Controller, a row keeps what it was showing; unlinked from a Preset, which
gave it one value per Element, it goes back to the value authored under the
Link, or to released when there is none.

### Filter Layer

A Layer that transforms the accumulated values below it for its Targets, or for
everything when it has none: Smooth (ease changes of an Attribute over a time),
Master (scale `dimmer`), Tint, Limit (clamp a range), Invert. Difracta's
Filter scoped to Targets. Unlike Encoding, a Filter has
state and time, so it can react to a change, not only to a value.

### Settle

What hides a wheel's travel: while a wheel crosses slots nobody asked for,
the Element's `dimmer` is held at 0, then let go at once. It is a stage of
the Rig between Resolve and Encoding, not a Layer, because travel is a fact
of the hardware and wanted in every Scene: a Fixture Type turns it on by
declaring a settle time on the Parameter, and every Fixture of the type
follows. It reacts to the swatch changing, whatever changed it (a Layer, a
Layer Fade, a Scene played, a Highlight), and the 0 comes after Master and
Highlight, so nothing lifts it. Studio shows the dark and the swatch.

The dark lasts the settle time for the slots between where the wheel was
last sent and where it is asked. Neighbouring slots change lit: the beam
then only shows the two colours asked. The wheel is followed on its way, so
a change during the dark settles from where it has got to and the dark
never outlasts one travel of the whole wheel. Blackout sends the wheel to
the slot at byte 0, so letting Blackout go settles from there. Pan and tilt
do not settle.

Do not call it Move in Black: that is a console preparing a dark fixture
for its next cue, which Refrata does not do. A fixture's own "blackout
while the wheel moves" `control` option does the same from inside the
fixture, where it exists.

### Group

Difracta's navigator folder and stack folder. A Group in a stack has
`enabled`, opacity and a Layer Fade, no Targets and no Blend Mode. Its
opacity and envelope pass through: they multiply into the weight of every
Layer inside, so a Group at half is each child at half over whatever is
below it, and a child with `add` still adds to what lies outside the Group.
That is not the Group's look at half: two children stacked in a Group at
half show the lower one a quarter through, where at full it was hidden.
Compositing a Group as its own picture first ("isolate") was declined for
now, since it would make a child's Blend Mode blend against nothing. Group
opacity was declined in the slice 2 grill and added with the Layer Fade,
since a Group fade is the same multiplication.

### Blackout

The kill switch: a Runtime switch under which every address of every
Universe sends 0, whatever the patch, a running Action or the DMX Tester
says. It works on the encoded frame, not on the composition, so it does not
depend on a Fixture Type being right: a fixture patched wrong still goes
dark, since nearly every fixture is dark at all zeros. Resolve is untouched,
so Studio keeps showing the look and releasing Blackout restores it. All
zeros is not "stopped": a mover's pan and tilt at 0 drive it to its end
stops, and back when Blackout lifts. The dark that keeps positions and can
fade is Master at 0. Not saved. It is an Address, so a hub's button reaches
it through a Macro; it is not linkable to a Controller.

**Elsewhere:** QLC+ Blackout (all channels to 0). grandMA3's Blackout key is
intensity only, which here is Master at 0.

### DMX Tester

A probe for a device that has no Fixture Type yet: up to 64 raw channels of
one Universe held at bytes set by hand, written onto the encoded frame after
Resolve, Master and Highlight, so they win over the show; Blackout kills
them with the rest of the frame. Every channel starts at 0 when the range is held, so probes
never mix with show output, and a channel can be released alone to show the
frame underneath. The range is held by whoever set it and released by the
Runtime when nobody touches it for a while, so a closed tab, a closed Studio
or a crashed client never leaves channels forced. Never saved, not an
Address, never undone. In Studio it is the centre column's second tab, each
fader named after the Fixture patched over its channel, and a pill in the
status strip says it is holding; the CLI has `tester`. The Fixture Editor's
probe is this same hold, aimed at one Fixture's range.

**Elsewhere:** QLC+ Simple Desk, grandMA3 DMX Tester.

### Master

The Installation's grand master: one number from 0 to 1 that scales every `dimmer`
after Resolve, before Encoding. Saved with the Installation and an Address,
linkable to a Controller, since a grand master on a hub fader is the first
thing a show asks for. Anything finer ("all colours", "the floor package") is
a Look Layer or a Filter Layer targeting a Set of every Fixture or a smaller one.

### Macro

An ordered list of actions that performs one hit when its `macro/<id>/run`
Address fires. Each action sets, toggles or triggers an Address. A Macro's Run
Mode picks every action, one at random, some at random, or the next in sequence.
Each picked action can have its own Chance of firing. A Macro can own Repeats
that run it on the Tempo grid.

### Repeat

Runs its Macro at every point of a grid from the Installation Tempo while
enabled. A hub can set the switch for as long as a pad is held, or toggle it
with each press. The `repeat/<id>/enabled` Address is show state. It starts
off when the Installation opens and is never saved. Repeats fire early by
Delay Compensation on the output frame nearest the compensated time.

**Division** selects the distance between the grid's points: 1/16, 1/8, 1/4,
1/2, 1 bar, 2 bars, 1/8T or 1/16T. The grid origin is beat 1 at open or the
latest Resync. **Off-beat** moves each point forward by half the Division.

### Tempo

The Installation's beat clock: a BPM, a phase that says when beats land,
and a four-beat bar. BPM is saved with the Installation. Phase lives in
the Runtime and starts at beat 1 when the Installation opens.
**Tap** (`tempo/tap`) means “a beat is now” and keeps the nearest beat's
place in the bar. **Resync** (`tempo/resync`) means “beat 1 of the bar is now”
and reanchors the grid while preserving BPM and the tap series. The clock
runs regardless of the playing Scene or Blackout. See [Tempo](docs/tempo.md).

## 5. Rig View

Terms for seeing the rig in Studio without hardware. Reasoned in
[docs/rig-view.md](docs/rig-view.md).

### Position

A Fixture's place in stage space: `x`, `y`, `z` in metres and a rotation about
each axis, stored on the Fixture. The origin is centre stage on the floor; `x`
runs to the right as the audience sees it, `y` up, `z` toward the audience. A
new Fixture lands one shape width to the right of the rightmost existing
Fixture, on the floor line, so a fresh rig reads as a row before anyone drags;
the first Fixture lands at the origin. Elements have no Position of their own;
their offsets come from the Shape Template. Position is what the
front view draws and what a Geometry Visual reads through its Layer's
Frame.

### Shape Template

A named, parameterized layout a Mode picks to say how its Elements are drawn:
`single` (the root as one rectangle), `bar(n)` (n Elements with a Tag in a
row), `grid(cols, rows)` (row-major), `strobe-backlight(sections, panels)`
(two rows, two Tags). A template binds Elements by Tag, in tree order, and
places them relative to the Fixture's Position; Elements it does not place are
not drawn. Shapes are schematic and not to scale. Importers pick `grid` for a
pixel matrix; hand-written types name a template and its Tags.

### Rig View

The Studio panel that draws every placed Element as a flat shape filled with
its resolved `color` times `dimmer` (white times `dimmer` when the Element has
no `color`) on a dark canvas, in front view (`x`, `y`, and the rotation about
`z`). Clicking selects a Fixture, clicking inside a selected Fixture selects
an Element, shift-click and ctrl-click extend the Selection, a marquee on
empty canvas selects what is inside, dragging a shape moves its Fixture
through an undoable command, and zoom and pan are per session. When a Layer
or a Fixture Set is selected the view outlines its Targets or members, so
what a Layer reaches is visible. It reads
the Resolved Stream and shows Defaults and Highlight before any Layer exists.
Always schematic; a beam-like 3D view is a later, separate view.

### Universe View

The Studio panel, the centre column's third tab beside the Rig View and the
DMX Tester and before the Parameter Trace, that draws one Universe's 512 DMX Addresses as a grid: rows of
32, 16 or 8 cells, whichever the column's width allows. A patched address is
tinted by its Fixture (neighbours alternate two tints), names its Channel
and shows the byte going out with a bar; the Fixture's name runs over the
first cells of its footprint. A free address is dashed and shows a byte only
when the DMX Tester forces one, marked with an amber corner. The picker,
its Outputs with their status and a Blackout or Master note sit above the
grid; free addresses and the longest free run are counted below it, so a
gap for a device to try in the DMX Tester is found by looking. Clicking a
patched address selects its Fixture, and selected Fixtures are outlined.
The Universe shown is per session; the frame streams only while the tab is
open. The CLI's counterpart is `refrata dmx <universe> --map`.

### Resolved Stream

The Runtime's live feed of resolved Parameter Values to a Studio session. A
session subscribes by Fixture id and receives every Element's values for every
Attribute of those Fixtures: a full set first, then only the values that
changed, coalesced to `stream.rateHz` (20 in settings, never above
`output.rateHz`). The Rig View and an inspector on the same Fixture share one
subscription. Values are Parameter Values in physical units, never bytes.
Never saved.

## Deferred terminology

- **Multiple active Scenes** with an order between them.
- **Generated Controller**: a Controller whose value comes from an LFO, an
  envelope or audio instead of a hand or a hub, linkable like any Controller.
- **Pointing**: a mover aimed at a point on stage, from its Position and
  orientation; see docs/moving-heads-and-geometry.md.
- **Multipatch**: a second Patch that mirrors a Fixture's output elsewhere.
- **Multi-range Modes** (GDTF "breaks").
- **Emitter Parameters**: raw red, green, blue, white levels beside `color`.
- **Activation pairs**: Attributes stored together when one is touched, a
  programming-layer concern. An Aim covers pan and tilt.
- **DMX input**, merging and RDM.
