<script setup lang="ts">
import {
  X,
  Pencil,
  FileText,
  Plus,
  Camera,
  Square,
  Download,
  Upload,
  Home,
  Package,
  Users,
  History,
  Trash2,
  ArrowRight,
  Check,
  CheckCircle,
  Info,
  AlertTriangle,
  XCircle,
  Scan,
  CreditCard,
  Copy,
  User,
  Mail,
  LogOut,
  Search,
  FlaskConical,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Flashlight,
} from "@lucide/vue";

import { computed } from "vue";
import type { Component } from "vue";

const iconMap: Record<string, Component> = {
  x: X,
  pencil: Pencil,
  sheet: FileText,
  plus: Plus,
  camera: Camera,
  stop: Square,
  download: Download,
  upload: Upload,
  home: Home,
  package: Package,
  users: Users,
  history: History,
  trash: Trash2,
  arrowRight: ArrowRight,
  check: Check,
  checkCircle: CheckCircle,
  info: Info,
  alertTriangle: AlertTriangle,
  xCircle: XCircle,
  scan: Scan,
  creditcard: CreditCard,
  copy: Copy,
  user: User,
  mail: Mail,
  logOut: LogOut,
  search: Search,
  flaskConical: FlaskConical,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  inbox: Inbox,
  flashlight: Flashlight,
};

type IconName = keyof typeof iconMap;

const props = defineProps<{ name: IconName }>();

const IconComponent = computed(() => iconMap[props.name]);
</script>

<template>
  <component :is="IconComponent" aria-hidden="true" stroke-width="1.5" class="icon" />
</template>
