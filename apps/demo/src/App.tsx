import { useState } from "react";
import { AgentComponent, useVeyaState } from "@veya/react";
import { ActivityFeed } from "./features/activity/ActivityFeed.tsx";
import { ProjectList } from "./features/projects/ProjectList.tsx";
import { CreateProjectDialog } from "./features/projects/CreateProjectDialog.tsx";
import { RevenueChart } from "./features/revenue/RevenueChart.tsx";
import { StatCards } from "./features/stats/StatCards.tsx";

export function App() {
  const [projects, setProjects] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  useVeyaState("dashboard", {
    projectCount: projects.length,
    dialogOpen,
  });

  return (
    <main className="shell">
      <header className="masthead">
        <div>
          <h1>Workspace</h1>
          <p className="muted">Everything your team is building right now.</p>
        </div>
        <button
          type="button"
          className="primary"
          data-veya-id="project.create"
          onClick={() => setDialogOpen(true)}
        >
          Create project
        </button>
      </header>

      <StatCards />

      <section className="grid">
        <AgentComponent
          id="dashboard.revenue"
          name="RevenueChart"
          purpose="Show the revenue trend for the current quarter"
          productRole="content"
        >
          <RevenueChart />
        </AgentComponent>

        <AgentComponent
          id="dashboard.projects"
          name="ProjectList"
          purpose="List the projects the user can open"
          productRole="content"
        >
          <ProjectList
            projects={projects}
            onCreate={() => setDialogOpen(true)}
          />
        </AgentComponent>
      </section>

      <ActivityFeed />

      {dialogOpen ? (
        <CreateProjectDialog
          onClose={() => setDialogOpen(false)}
          onCreate={(name) => {
            setProjects([...projects, name]);

            setDialogOpen(false);
          }}
        />
      ) : null}
    </main>
  );
}
