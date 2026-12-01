export function clientModule(options: { hubUrl?: string; appName?: string }) {
  const config = [
    options.hubUrl ? `hubUrl: ${JSON.stringify(options.hubUrl)}` : null,
    options.appName ? `appName: ${JSON.stringify(options.appName)}` : null,
  ]
    .filter((entry) => entry !== null)
    .join(", ");

  return `import { createRuntime } from "@veya/runtime";

const runtime = createRuntime({ ${config} });

runtime.start();
globalThis.__veya = runtime;

export default runtime;
`;
}
