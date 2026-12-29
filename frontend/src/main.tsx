import '@fontsource/opendyslexic';
import '@fontsource/noto-sans-devanagari';
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/700.css";
import App from "./App";
import "./index.css";
import '@fontsource/opendyslexic/700.css';
import '@fontsource/noto-sans-devanagari/700.css';

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
