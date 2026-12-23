import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { initBotId } from "botid/client/core";

// Invisible bot check: attaches a challenge to these requests, verified server-side in each route.
initBotId({
  protect: [
    { path: "/api/chat", method: "POST" },
    { path: "/api/visit", method: "POST" },
    { path: "/api/design", method: "POST" },
    { path: "/api/contact", method: "POST" },
  ],
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
