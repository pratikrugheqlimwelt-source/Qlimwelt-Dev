/** Fail closed if a list cannot be read in full. Callers supply a tenant-scoped, stable ordered query. */
export async function readWorkspacePages<T>(
  label: string,
  query: (from: number, to: number) => PromiseLike<{data: T[] | null; error: unknown}>,
  pageSize = 500,
  maxRows = 50_000
): Promise<T[]> {
  if (pageSize < 1 || maxRows < pageSize) throw new Error("Invalid workspace read limits.");
  const rows: T[] = [];
  for (let offset = 0; offset <= maxRows; offset += pageSize) {
    const result = await query(offset, offset + pageSize - 1);
    if (result.error || !result.data) throw new Error("Could not read " + label + ". Check workspace permissions and migrations.");
    rows.push(...result.data);
    if (rows.length > maxRows) throw new Error("Workspace " + label + " exceeds the supported read limit.");
    if (result.data.length < pageSize) return rows;
  }
  throw new Error("Could not verify all " + label + " records.");
}
