/** True for a class students may see: approved, or made before approval existed. */
export function isApproved(c: { approval?: string | null }): boolean {
  return c.approval !== "pending" && c.approval !== "declined";
}
