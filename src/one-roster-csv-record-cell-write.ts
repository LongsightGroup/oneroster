/** Select cells by the binding's canonical headers, independent of schema property order. */
export function orderedCells(
  headers: readonly string[],
  columns: Readonly<Record<string, string>>,
): readonly string[] {
  return headers.map((header) => {
    const value = columns[header];
    if (value === undefined)
      throw new Error("OneRoster CSV record serializer/header invariant violated.");
    return value;
  });
}
