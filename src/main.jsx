import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles/index.css";
import { App } from "./App.jsx";
import { applyTheme } from "./themes.js";
applyTheme();

createRoot(document.getElementById("root")).render(<App />);
