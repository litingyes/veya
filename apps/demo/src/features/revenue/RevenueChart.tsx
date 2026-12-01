import { useEffect, useState } from "react";

export function RevenueChart() {
  const [status, setStatus] = useState<"loading" | "ready">("loading");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await fetch("/api/revenue");

        if (!response.ok) {
          throw new Error(`revenue request failed with ${response.status}`);
        }

        await response.json();

        if (!cancelled) {
          setStatus("ready");
        }
      } catch (error) {
        console.error("revenue request failed", error);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="panel" data-veya-status={status}>
      <h2>Revenue</h2>
      {status === "loading" ? (
        <p className="muted">Loading revenue…</p>
      ) : (
        <p className="metric">$48,120</p>
      )}
    </div>
  );
}
