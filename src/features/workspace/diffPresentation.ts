export function lineBg(line: string) {
  if (line.startsWith("+")) return "bg-teal/10";
  if (line.startsWith("-")) return "bg-danger/10";
  return "";
}

export function lineColor(line: string) {
  if (line.startsWith("+")) return "text-teal";
  if (line.startsWith("-")) return "text-danger";
  if (line.startsWith("@@")) return "text-teal";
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
