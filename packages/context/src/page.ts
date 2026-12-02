import { type Baseline, type ContextCompileInput } from "./types.ts";

function cap(value: string, maxBytes: number) {
  if (Buffer.byteLength(value, "utf8") <= maxBytes) {
    return value;
  }

  let result = "";

  for (const character of value) {
    if (Buffer.byteLength(`${result}${character}…`, "utf8") > maxBytes) {
      break;
    }

    result += character;
  }

  return `${result}…`;
}

export function pageOf(input: ContextCompileInput) {
  const page: Baseline["page"] = {
    capturedAt: input.snapshot.capturedAt,
    url: cap(input.snapshot.url, 200),
    route: cap(input.snapshot.route, 120),
    mode: input.session.mode,
    viewport: input.snapshot.viewport,
    channel: input.snapshot.channel,
  };

  if (input.snapshot.screen) {
    page.screen = cap(input.snapshot.screen, 80);
  }

  if (input.session.title) {
    page.title = cap(input.session.title, 80);
  }

  if (input.probe) {
    page.probe = { width: input.probe.width, height: input.probe.height };
  }

  return page;
}
