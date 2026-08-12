import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./monacoSetup";
import App from "./App";
import { ThemeProvider } from "./ThemeContext";
import { AccountProvider } from "./AccountContext";
import "./styles.css";
import "./interaction-template.css";
import "./rich-template.css";
import "katex/dist/katex.min.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AccountProvider>
          <App />
        </AccountProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

