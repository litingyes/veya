import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { VeyaProvider } from "@veya/react";
import runtime from "virtual:veya-client";
import { App } from "./App.tsx";
import "./styles.css";

createRoot(document.getElementById("root") ?? document.body).render(
  <StrictMode>
    <VeyaProvider runtime={runtime}>
      <App />
    </VeyaProvider>
  </StrictMode>,
);
