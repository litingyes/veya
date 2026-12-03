import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { VeyaProvider } from "@veya/react";
import runtime from "virtual:veya-client";
import { App } from "./App.tsx";
import "./styles.css";

if (new URLSearchParams(window.location.search).has("reference")) {
  document.documentElement.dataset.reference = "1";
}

createRoot(document.getElementById("root") ?? document.body).render(
  <StrictMode>
    <VeyaProvider runtime={runtime}>
      <App />
    </VeyaProvider>
  </StrictMode>,
);
