export function lineBg(line: string) {
  if (line.startsWith("+")) return "bg-diff-add-soft";
  if (line.startsWith("-")) return "bg-diff-delete-soft";
  return "";
}

export function lineColor(line: string) {
  if (line.startsWith("+")) return "text-diff-add";
  if (line.startsWith("-")) return "text-diff-delete";
  if (line.startsWith("@@")) return "text-muted-foreground";
  return "";
}

export function buildSideBySideRows(lines: string[]) {
  const rows: Array<{ before: string; after: string }> = [];

  for (const line of lines) {
    if (line.startsWith("---") || line.startsWith("+++")) {
      continue;
    }
    if (line.startsWith("-")) {
      rows.push({ before: line, after: "" });
    } else if (line.startsWith("+")) {
      rows.push({ before: "", after: line });
    } else {
      rows.push({ before: line, after: line });
    }
  }

  return rows;
}
