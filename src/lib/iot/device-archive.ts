export function isDeviceArchived(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return false;
  }
  return (metadata as Record<string, unknown>).archived === true;
}

export function withDeviceArchivedMetadata(
  metadata: unknown,
  archivedById: string,
  archivedAt = new Date()
): Record<string, unknown> {
  const existing =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};

  return {
    ...existing,
    archived: true,
    archivedAt: archivedAt.toISOString(),
    archivedById,
  };
}
