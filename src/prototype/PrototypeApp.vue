<script setup lang="ts">
import { computed, markRaw, type Component } from "vue";
import SignInScreen from "./SignInScreen.vue";
import ParcelsScreen from "./ParcelsScreen.vue";
import ParcelDetailScreen from "./ParcelDetailScreen.vue";
import ParcelDetailB from "./ParcelDetailB.vue";
import ParcelDetailC from "./ParcelDetailC.vue";
import TracksScreen from "./TracksScreen.vue";
import TracksB from "./TracksB.vue";
import TracksC from "./TracksC.vue";
import ProcessScreen from "./ProcessScreen.vue";
import ProcessB from "./ProcessB.vue";
import ProcessC from "./ProcessC.vue";
import PeopleScreen from "./PeopleScreen.vue";
import CustomerDetailScreen from "./CustomerDetailScreen.vue";
import CustomerDetailB from "./CustomerDetailB.vue";
import CustomerDetailC from "./CustomerDetailC.vue";
import AddWizard from "./AddWizard.vue";
import AddWizardB from "./AddWizardB.vue";
import AddWizardC from "./AddWizardC.vue";
import AppTabBar from "./AppTabBar.vue";
import AccountSheet from "./AccountSheet.vue";
import PrototypePanel from "./PrototypePanel.vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import AppToast from "./AppToast.vue";
import VariantSwitcher from "./VariantSwitcher.vue";
import { activeVariantKey } from "./variants";
import { ui, type Variant } from "./ui";
import {
  currentScreen,
  nav,
  signOut,
  tabBarVisible,
  taskFooterVisible,
  type Screen,
} from "./store";

const detailMap: Record<Variant, Component> = {
  A: markRaw(ParcelDetailScreen),
  B: markRaw(ParcelDetailB),
  C: markRaw(ParcelDetailC),
};
const tracksMap: Record<Variant, Component> = {
  A: markRaw(TracksScreen),
  B: markRaw(TracksB),
  C: markRaw(TracksC),
};
const processMap: Record<Variant, Component> = {
  A: markRaw(ProcessScreen),
  B: markRaw(ProcessB),
  C: markRaw(ProcessC),
};
const customerMap: Record<Variant, Component> = {
  A: markRaw(CustomerDetailScreen),
  B: markRaw(CustomerDetailB),
  C: markRaw(CustomerDetailC),
};
const wizardMap: Record<Variant, Component> = {
  A: markRaw(AddWizard),
  B: markRaw(AddWizardB),
  C: markRaw(AddWizardC),
};

function screenVariant(screen: Screen): Variant | "" {
  switch (screen.kind) {
    case "parcel":
      return ui.variants.detail;
    case "customer":
      return ui.variants.customer;
    case "tracks":
      return ui.variants.tracks;
    case "process":
      return ui.variants.process;
    default:
      return "";
  }
}

const currentComponent = computed<Component>(() => {
  const screen = currentScreen.value;
  switch (screen.kind) {
    case "parcels":
      return markRaw(ParcelsScreen);
    case "parcel":
      return detailMap[ui.variants.detail];
    case "customer":
      return customerMap[ui.variants.customer];
    case "tracks":
      return tracksMap[ui.variants.tracks];
    case "process":
      return processMap[ui.variants.process];
    default:
      return markRaw(PeopleScreen);
  }
});

const wizardComponent = computed<Component>(() => wizardMap[ui.variants.wizard]);

const screenProps = computed<Record<string, number>>(() => {
  const screen = currentScreen.value;
  const props: Record<string, number> = {};
  if (
    screen.kind === "parcel" ||
    screen.kind === "customer" ||
    screen.kind === "tracks" ||
    screen.kind === "process"
  ) {
    props.id = screen.id;
  }
  return props;
});

const screenKey = computed(() => {
  const screen = currentScreen.value;
  return `${nav.activeTab}:${screen.kind}:${"id" in screen ? screen.id : ""}:${screenVariant(screen)}`;
});

const transitionName = computed(() => {
  switch (nav.direction) {
    case "forward":
      return "nav-forward";
    case "back":
      return "nav-back";
    default:
      return "fade";
  }
});

const switcherVisible = computed(
  () => import.meta.env.DEV && nav.signedIn && activeVariantKey.value != null,
);

const toastBottom = computed(() => {
  let base = "calc(env(safe-area-inset-bottom, 0px) + 20px)";
  if (nav.signedIn) {
    if (tabBarVisible.value) {
      base = "calc(var(--tabbar-h) + var(--tabbar-offset) + 12px)";
    } else if (taskFooterVisible.value) {
      base = "calc(var(--footer-h) + env(safe-area-inset-bottom, 0px) + 12px)";
    }
  }
  return switcherVisible.value ? `calc(${base} + 56px)` : base;
});

function confirmSignOut(): void {
  ui.signOutConfirmOpen = false;
  signOut();
}
</script>

<template>
  <div class="app-frame" :style="{ '--toast-bottom': toastBottom }">
    <div v-if="nav.signedIn" class="screen-viewport" :inert="nav.addOpen ? true : undefined">
      <Transition :name="transitionName">
        <component
          :is="currentComponent"
          :key="screenKey"
          v-bind="screenProps"
          class="screen-layer"
        />
      </Transition>
      <Transition name="fade">
        <AppTabBar v-if="tabBarVisible" />
      </Transition>
    </div>
    <div v-else class="screen-layer">
      <SignInScreen />
    </div>

    <Transition name="modal">
      <component
        :is="wizardComponent"
        v-if="nav.addOpen"
        :key="ui.variants.wizard"
        class="task-overlay"
      />
    </Transition>

    <VariantSwitcher />
    <AccountSheet />
    <PrototypePanel />
    <ConfirmSheet
      :open="ui.signOutConfirmOpen"
      title="Выйти из аккаунта?"
      message="Данные останутся в журнале. Чтобы вернуться, понадобится снова получить ссылку на почту."
      confirm-label="Выйти"
      cancel-label="Остаться"
      destructive
      @confirm="confirmSignOut"
      @cancel="ui.signOutConfirmOpen = false"
    />
    <AppToast />
  </div>
</template>
