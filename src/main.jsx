import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { initBotId } from "botid/client/core";

// Invisible bot check: attaches a challenge to these requests, verified in api/chat.js and api/visit.js.
initBotId({
  protect: [
    { path: "/api/chat", method: "POST" },
    { path: "/api/visit", method: "POST" },
    { path: "/api/design", method: "POST" },
  ],
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
