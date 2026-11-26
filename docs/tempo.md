# Tempo

Refrata owns the Installation's steady beat clock so the show hub can tap
the music and listen to the resulting grid. The Installation stores BPM
(default 128, range 20–300) and Delay Compensation. The Runtime starts at
beat 1 when the Installation opens. Phase and bar position belong to the
running show and are never saved. The clock keeps running through Scene
changes and Blackout.

- **Tap** makes the arrival time a musical beat, with the count of the
  nearest beat on the previous grid.
- **Sync** makes the arrival time beat 1 of the four-beat bar at the current
  BPM.
- Tap calculates BPM from the mean interval across up to the last four taps,
  starting with the second tap. Each interval starts at the previous Tap,
  even if Sync occurs between taps. A gap over two seconds or an interval
  more than 25% from the series average starts a fresh series and keeps
  the BPM.
- A direct BPM write keeps the most recent beat's time and count as the new
  grid's anchor. BPM writes are performance: never undone, but like any
  change to the saved part (an OSC Controller move included) they mark the
  Installation dirty, so autosave keeps the tempo and the next save writes it.

**Delay Compensation** is how early scheduled tempo events fire. Set it
to the Output Delay plus the fixtures' own lag so predictable events
land on the musical beat in the room. A negative value fires them late.
Manual input fires when it arrives, and beat feedback follows the musical
grid. Both bypass Delay Compensation. The Runtime calculates compensated
fire times for subdivisions and multiples of a beat.

OSCQuery exposes read/write `/tempo/bpm`, impulses `/tempo/tap` and
`/tempo/sync`, and read-only `/tempo/beat` and `/tempo/count`. Count is 1
through 4. Beat pulses true for 15% of the beat period. The Runtime
schedules each beat from its steady grid with a dedicated timer, independent
of the DMX frame rate. Subscribe with LISTEN on each leaf to receive its
updates.

Studio anchors a CSS bar animation on receipt of the Runtime's BPM, time
until the next beat, and next count. The Runtime sends a fresh sample on
Tap, Sync, BPM change and once per bar. The status dot flashes brighter on
beat 1. Click the readout or dot to tap, or open the Installation inspector
to set BPM, Tap, Sync or adjust Delay Compensation.

From a shell, use `refrata tempo` to read BPM, Delay Compensation and the
current beat count. Use `refrata tempo <bpm>`, `refrata tempo tap`,
`refrata tempo sync` or `refrata tempo compensation <ms>` to change them.

## Why

- **Phase is never saved:** a saved phase would be a time on a clock that
  stopped; the next song needs a Tap anyway, and opening on beat 1 is honest.
- **Tap keeps the bar count, Sync resets it:** re-tapping mid-song must not
  move beat 1; Sync is the deliberate "this is the one".
- **Compensation only for clock events:** a predictable event can fire early;
  a pad press cannot be known before it arrives, which is what Output Delay
  is for.
- **Beat feedback is uncompensated:** it is what the operator compares to the
  music, so it pulses on the beat as heard, not when the frames leave.
- **Its own timer:** the 40 Hz output loop would put the OSC pulse up to 25 ms
  off; a timeout re-armed from the grid each beat never accumulates drift.
- **Studio anchors on receipt:** Studio and the Runtime may be on different
  machines whose clocks disagree; "next beat in N ms" needs no shared clock,
  and the per-bar resample keeps the two from drifting apart.
