interface DroppedPathCandidate {
  path?: string;
}

export function usefulDroppedPaths(files: DroppedPathCandidate[]) {
  return files.map((file) => file.path).filter(isUsefulPath);
}

export function isUsefulPath(path: string | undefined): path is string {
  if (!path) {
    return false;
  }

  return path.startsWith("/") || path.startsWith("\\\\") || /^[A-Za-z]:[\\/]/.test(path);
}
