// ============================================
// The app's single vue-router instance. Every route fills the same default
// outlet in App.vue, so the router owns both the URL and the screen lifetime.
// ============================================

import { createRouter, createWebHashHistory, type RouteRecordRaw } from "vue-router";
import { authSession, waitForAuth } from "@/core/auth";
import { clearMainScroll, mainScrollTarget, takeMainScroll } from "./scroll";
import SignInView from "./SignInView.vue";

export type AppRoute =
  | "parcels"
  | "parcel"
  | "tracks"
  | "process"
  | "people"
  | "customer"
  | "add"
  | "sign-in";

const loadParcelList = () => import("@/features/parcels/list/ui/ParcelListView.vue");
const loadParcelDetail = () => import("@/features/parcels/detail/ui/ParcelDetailView.vue");
const loadParcelTracks = () => import("@/features/parcels/detail/ui/ParcelTracksView.vue");
const loadParcelProcess = () => import("@/features/parcels/receiving/ui/ParcelProcessView.vue");
const loadCustomers = () => import("@/features/customers/CustomersView.vue");
const loadCustomerDetail = () => import("@/features/customers/CustomerDetailView.vue");
const loadParcelAdd = () => import("@/features/parcels/add/ui/ParcelAddView.vue");

const routeLoaders = [
  loadParcelList,
  loadParcelDetail,
  loadParcelTracks,
  loadParcelProcess,
  loadCustomers,
  loadCustomerDetail,
  loadParcelAdd,
];

/** Warm lazy route chunks while the browser is idle so navigation is instant. */
export function prefetchAppRoutes(): void {
  for (const load of routeLoaders) void load().catch(() => undefined);
}

const routes: RouteRecordRaw[] = [
  {
    path: "/sign-in",
    name: "sign-in",
    component: SignInView,
    meta: { public: true },
  },
  {
    path: "/parcels",
    name: "parcels",
    component: loadParcelList,
  },
  {
    path: "/parcel/:parcelId",
    name: "parcel",
    component: loadParcelDetail,
  },
  {
    path: "/parcel/:parcelId/tracks",
    name: "tracks",
    component: loadParcelTracks,
  },
  {
    path: "/parcel/:parcelId/process",
    name: "process",
    component: loadParcelProcess,
  },
  {
    path: "/people",
    name: "people",
    component: loadCustomers,
  },
  {
    path: "/customer/:customerId",
    name: "customer",
    component: loadCustomerDetail,
  },
  {
    path: "/add/:parcelId?",
    name: "add",
    component: loadParcelAdd,
  },
  { path: "/:pathMatch(.*)*", redirect: { name: "parcels", params: {} } },
];

export const appRouter = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    // Auth screens render outside the shell; asking Vue Router to scroll a
    // missing selector logs a warning on every sign-in redirect.
    if (!document.getElementById("main-content")) return false;
    // A real history back restores the row list the user came from. Pushes and
    // dock taps open the next screen at its top, never at a stale offset.
    if (savedPosition) return mainScrollTarget(takeMainScroll(to.fullPath));
    clearMainScroll(to.fullPath);
    return mainScrollTarget();
  },
});

appRouter.beforeEach(async (to) => {
  // The shell mounts before the stored session/PKCE callback is resolved.
  // Waiting here prevents a deep link from bouncing to sign-in on cold start.
  await waitForAuth();
  if (to.name === "sign-in") {
    return authSession.value ? { name: "parcels" } : true;
  }
  if (!authSession.value) {
    return { name: "sign-in", query: { next: to.fullPath } };
  }
  return true;
});

// View transitions disabled — they can cause blank screens on slow devices.
