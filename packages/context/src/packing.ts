import { byteLength } from "./budget.ts";
import { type Baseline, type Diff } from "./types.ts";

function settleDocument<T extends Baseline | Diff>(build: () => T) {
  const document = build();

  for (let index = 0; index < 6; index += 1) {
    const size = byteLength(document);

    if (document.budget.usedBytes === size) {
      break;
    }

    document.budget.usedBytes = size;
  }

  return document;
}

export function trimDocument<T extends Baseline | Diff>(
  build: () => T,
  maxBytes: number,
  added: (() => void)[],
  reduceNext: () => void,
) {
  let document = settleDocument(build);

  while (byteLength(document) > maxBytes && added.length > 0) {
    const remove = added.pop();

    if (remove) {
      remove();
    }

    document = settleDocument(build);
  }

  while (byteLength(document) > maxBytes) {
    const before = JSON.stringify(build());

    reduceNext();

    if (JSON.stringify(build()) === before) {
      break;
    }

    document = settleDocument(build);
  }

  if (byteLength(document) > maxBytes) {
    throw new Error(
      "The context budget is too small for the document envelope",
    );
  }

  return document;
}

export function createAdder(fits: () => boolean, added: (() => void)[]) {
  return (add: () => void, remove: () => void) => {
    add();

    if (fits()) {
      added.push(remove);

      return;
    }

    remove();
  };
}
