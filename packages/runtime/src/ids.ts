export function createIds(prefix: string) {
  let seq = 0;

  return () => {
    seq += 1;

    return `${prefix}_${seq.toString(36)}`;
  };
}

export function createSessionId() {
  const random = globalThis.crypto?.randomUUID?.();

  return `ses_${random ?? `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`}`;
}
