import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { registerPwa } from "./lib/pwa.js";
import "./index.css";
import "./theme.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Pretendard 글꼴(OFL-1.1, 외부 CDN 없이 자체 호스팅). 조각 90여 개의 목록만 14KB라 첫 화면을 막지 않게 따로 받는다.
// 브라우저는 화면에 쓰인 글자가 든 조각만 내려받고, 그 전에는 기기 글꼴로 보인다.
import("pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css");

if (import.meta.env.PROD) registerPwa();
