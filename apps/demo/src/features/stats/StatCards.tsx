import { useEffect, useState } from "react";

export function StatCards() {
  const [stats, setStats] = useState<{
    active: number;
    overdue: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((response) => response.json())
      .then((body: { active: number; overdue: number }) => setStats(body))
      .catch((error: unknown) => {
        console.error("stats request failed", error);
      });
  }, []);

  return (
    <section className="stats">
      <div className="stat">
        <span className="muted">Active</span>
        <strong>{stats ? stats.active : "—"}</strong>
      </div>
      <div className="stat">
        <span className="muted">Overdue</span>
        <strong>{stats ? stats.overdue : "—"}</strong>
      </div>
    </section>
  );
}
