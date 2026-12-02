import { useState, type FormEvent } from "react";

export function CreateProjectDialog(props: {
  onClose: () => void;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = useState("Atlas");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    setStatus("loading");

    setError(null);

    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });

    if (!response.ok) {
      setStatus("error");

      setError(
        response.status === 409
          ? "A project with that name already exists"
          : "Could not create the project",
      );

      return;
    }

    props.onCreate(name);
  };

  return (
    <div className="scrim">
      <form className="dialog" onSubmit={submit} data-veya-status={status}>
        <h2>Create project</h2>
        <label className="field">
          <span>Name</span>
          <input
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <div className="dialog-actions">
          <button
            type="button"
            data-veya-id="dialog.cancel"
            onClick={props.onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            data-veya-id="dialog.confirm"
            disabled={status === "loading"}
          >
            Create project
          </button>
        </div>
      </form>
    </div>
  );
}
