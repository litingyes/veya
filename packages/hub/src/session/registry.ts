import { type Session } from "@veya/protocol";
import { type SessionRecord } from "./session.ts";

export function createRegistry() {
  const sessions = new Map<string, SessionRecord>();

  const add = (record: SessionRecord) => {
    sessions.set(record.session.id, record);
  };

  const get = (id: string) => sessions.get(id) ?? null;

  const list = () => [...sessions.values()];

  const remove = (id: string) => {
    sessions.delete(id);
  };

  const active = () =>
    list()
      .filter((record) => record.replacedBy === null)
      .toSorted(
        (left, right) => left.session.startedAt - right.session.startedAt,
      )
      .at(-1) ?? null;

  const forUrl = (url: string, mode: Session["mode"]) =>
    list().filter(
      (record) =>
        record.session.url === url &&
        record.session.mode === mode &&
        record.replacedBy === null,
    );

  return { add, get, list, remove, active, forUrl };
}

export type SessionRegistry = ReturnType<typeof createRegistry>;
