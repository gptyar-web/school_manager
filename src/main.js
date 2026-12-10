import { mountApp } from "./app.js";

window.addEventListener("load", () => {
  mountApp();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}, { once: true });
