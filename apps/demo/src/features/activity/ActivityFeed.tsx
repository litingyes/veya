import { useEffect, useState } from "react";

interface ActivityItem {
  id: string;
  text: string;
}

export function ActivityFeed() {
  const [items, setItems] = useState<ActivityItem[]>([]);

  useEffect(() => {
    fetch("/api/activity")
      .then((response) => response.json())
      .then((body: { activity: ActivityItem[] }) => setItems(body.activity))
      .catch((error: unknown) => {
        console.error("activity request failed", error);
      });
  }, []);

  return (
    <section className="panel">
      <h2>Activity</h2>
      <ul className="feed">
        {items.map((item) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
    </section>
  );
}
