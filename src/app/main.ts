// ============================================
// Application Entry Point — startup only.
// The shell mounts before auth and workspace checks settle so the first paint
// is a visible loading state instead of a blank document.
// ============================================

import { createApp } from "vue";
import { createPinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import { authSession } from "@/core/auth";
import { installTestSeam } from "@/core/testSeam";
import App from "./App.vue";
import { appRouter, prefetchAppRoutes } from "./router";
import { bootApp } from "./startup";

installTestSeam();

// Start auth before the router installs so the initial navigation guard waits
// for the session check instead of redirecting a signed-in user to sign-in.
const boot = bootApp();

const app = createApp(App);
app.use(createPinia());
app.use(PiniaColada);
app.use(appRouter);
app.mount("#app");

void boot.then(() => {
  if (!authSession.value) return;
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => prefetchAppRoutes(), { timeout: 2500 });
  } else {
    window.setTimeout(prefetchAppRoutes, 1200);
  }
});

void appRouter.isReady().then(() => console.log("App initialized"));
