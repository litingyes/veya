export function ProjectList(props: {
  projects: string[];
  onCreate: () => void;
}) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Projects</h2>
        <button type="button" className="icon-button">
          <span aria-hidden="true">×</span>
        </button>
      </div>

      {props.projects.length === 0 ? (
        <p className="muted">No projects yet.</p>
      ) : (
        <table className="projects-table">
          <tbody>
            {props.projects.map((project) => (
              <tr key={project}>
                <td>{project}</td>
                <td>Active</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
