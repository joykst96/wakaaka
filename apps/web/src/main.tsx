// 웹 진입점. zod 설정은 core가 스키마를 만들기 전에 평가되도록 맨 먼저 가져온다(zod-jitless.ts).
import "./zod-jitless.ts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { LOCALE, M } from "./i18n/index.ts";
import "./design-tokens/tokens.css";
import "./design-tokens/base.css";
import "./design-tokens/ui.css";
import "./styles/components.css";
import "./styles/app.css";
import "./styles/folders.css";

// index.html은 한국어로 적혀 있다. 고른 언어에 맞춘다
document.documentElement.lang = LOCALE;
document.title = M.common.appName;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
