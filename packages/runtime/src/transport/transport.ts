export type TransportStatus = "idle" | "open" | "reconnecting" | "closed";

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(
    type: string,
    listener: (event: { data?: unknown }) => void,
  ): void;
}

const openState = 1;

export function createTransport(options: {
  url: string;
  onStatus?: (status: TransportStatus) => void;
  retryMs?: number;
  maxRetryMs?: number;
  bufferSize?: number;
  onMessage?: (raw: string) => void;
  createSocket?: (url: string) => SocketLike;
}) {
  const retryMs = options.retryMs ?? 500;
  const maxRetryMs = options.maxRetryMs ?? 8_000;
  const bufferSize = options.bufferSize ?? 500;

  const createSocket =
    options.createSocket ?? ((url: string) => new WebSocket(url));

  const queue: string[] = [];
  let socket: SocketLike | null = null;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let status: TransportStatus = "idle";

  const setStatus = (next: TransportStatus) => {
    status = next;

    options.onStatus?.(next);
  };

  const flush = () => {
    if (!socket || socket.readyState !== openState) {
      return;
    }

    for (const message of queue.splice(0)) {
      socket.send(message);
    }
  };

  const scheduleRetry = () => {
    if (closed) {
      return;
    }

    setStatus("reconnecting");

    const delay = Math.min(maxRetryMs, retryMs * 2 ** attempt);

    attempt += 1;

    timer = setTimeout(() => {
      timer = null;

      connect();
    }, delay);
  };

  const connect = () => {
    if (closed) {
      return;
    }

    const next = createSocket(options.url);

    socket = next;

    next.addEventListener("open", () => {
      attempt = 0;

      setStatus("open");

      flush();
    });

    next.addEventListener("close", () => {
      socket = null;

      scheduleRetry();
    });

    next.addEventListener("error", () => {
      next.close();
    });

    next.addEventListener("message", (event) => {
      if (options.onMessage && typeof event.data === "string") {
        options.onMessage(event.data);
      }
    });
  };

  const send = (payload: unknown) => {
    const message = JSON.stringify(payload);

    if (socket?.readyState === openState) {
      socket.send(message);

      return true;
    }

    if (queue.length >= bufferSize) {
      queue.shift();
    }

    queue.push(message);

    return false;
  };

  connect();

  return {
    send,
    status: () => status,
    queued: () => queue.length,
    close: () => {
      closed = true;

      if (timer) {
        clearTimeout(timer);

        timer = null;
      }

      socket?.close();

      socket = null;

      setStatus("closed");
    },
  };
}
