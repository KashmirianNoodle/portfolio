import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { initBotId } from "botid/client/core";

// Invisible bot check: attaches a challenge to AI requests, verified in api/chat.js.
initBotId({ protect: [{ path: "/api/chat", method: "POST" }] });

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
