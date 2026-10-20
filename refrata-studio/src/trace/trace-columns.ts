/** Parameters that are read together: tracing one opens the other beside it. */
const PARTNERS: Readonly<Record<string, string>> = {
  color: "dimmer",
  dimmer: "color",
  pan: "tilt",
  tilt: "pan",
};

/**
 * The columns a Trace press opens on: the Parameter pressed, plus its
 * partner (color with dimmer, pan with tilt) when the Element has it, in
 * the Element's order.
 */
export function startingColumns(
  attribute: string,
  available: readonly string[],
): readonly string[] {
  const partner = PARTNERS[attribute];
  return available.filter(
    (candidate) => candidate === attribute || candidate === partner,
  );
}

/** The columns with one turned on or off, kept in the Element's order. */
export function toggleColumn(
  columns: readonly string[],
  attribute: string,
  available: readonly string[],
): readonly string[] {
  const on = new Set(columns);
  if (on.has(attribute)) on.delete(attribute);
  else on.add(attribute);
  return available.filter((candidate) => on.has(candidate));
}
