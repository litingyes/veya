export function printJson(value: unknown) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

export function printTable(headers: string[], rows: string[][]) {
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => (row[index] ?? "").length)),
  );

  const line = (cells: string[]) =>
    cells
      .map((cell, index) => cell.padEnd(widths[index] ?? 0))
      .join("  ")
      .trimEnd();

  process.stdout.write(`${line(headers)}\n`);

  for (const row of rows) {
    process.stdout.write(`${line(row)}\n`);
  }
}

export function printLines(lines: string[]) {
  process.stdout.write(`${lines.join("\n")}\n`);
}
