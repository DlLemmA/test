// ============================================
// Track combobox for scanner mode: allows picking a track from the parcel
// with search including suffix matching (last digits).
// ============================================

import { esc } from "@/core/utils";
import { iconHtml } from "@/core/iconHtml";
import { createListenerScope } from "@/core/listeners";
import { pickerCaretHtml } from "@/features/shared/ui/pickerCaret";
import type { ReceivingUnit } from "./model/Receiving";

const IDS = {
  wrapper: "trackCombo",
  input: "trackComboInput",
  list: "trackComboList",
  error: "trackComboError",
} as const;

const OPTION_PREFIX = "trackComboOption";
const OPTION_SELECTOR = ".track-combo__option";
const optionId = (index: number): string => `${OPTION_PREFIX}${index}`;

export type TrackComboSnapshot = {
  units: readonly ReceivingUnit[];
  selectedTrack: string | null;
};

export type TrackComboHandle = {
  /** Commit a typed value: select an existing track or use the typed value. */
  commit: () => Promise<boolean>;
  focus: () => void;
  selectedTrack: () => string | null;
  snapshot: () => TrackComboSnapshot;
  dispose(): void;
};

function normalizeTrack(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[\s'"]/g, "");
}

/**
 * Check if the search term matches a track via suffix (last digits) matching.
 * e.g., searching "1234" matches "ABC1234", "XYZ1234", etc.
 */
function trackMatchesSearch(track: string, search: string): boolean {
  const normalizedTrack = normalizeTrack(track);
  const normalizedSearch = normalizeTrack(search);

  if (!normalizedSearch) return true;

  // Direct match (full or prefix)
  if (normalizedTrack.includes(normalizedSearch)) return true;

  // Suffix match: search term matches the end of the track
  if (normalizedTrack.endsWith(normalizedSearch)) return true;

  return false;
}

function markup(initial: TrackComboSnapshot): string {
  const selected = initial.units.find((u) => u.track === initial.selectedTrack);
  return `
    <div class="field track-combo" id="${IDS.wrapper}">
      <label for="${IDS.input}">Трек-номер</label>
      <div class="picker">
        <input class="picker__control" id="${IDS.input}" type="text" role="combobox" aria-expanded="false"
          aria-controls="${IDS.list}" aria-autocomplete="list" autocomplete="off"
          placeholder="Выберите или введите трек" value="${esc(selected?.track ?? "")}">
        ${pickerCaretHtml}
      </div>
      <div class="track-combo__list" id="${IDS.list}" role="listbox" hidden></div>
      <span class="track-combo__error" id="${IDS.error}" hidden></span>
    </div>
  `;
}

export function mountTrackCombo(host: HTMLElement, initial: TrackComboSnapshot): TrackComboHandle {
  let units = [...initial.units];
  let selectedTrack = initial.selectedTrack;
  const scope = createListenerScope();

  const read = {
    selectedTrack: () => selectedTrack,
    snapshot: () => ({ units: [...units], selectedTrack }),
  };

  const unavailable: TrackComboHandle = {
    ...read,
    commit: async () => false,
    focus: () => {},
    dispose: () => scope.dispose(),
  };

  host.insertAdjacentHTML("afterbegin", markup({ units, selectedTrack }));

  const wrapper = host.querySelector<HTMLElement>(`#${IDS.wrapper}`);
  const input = host.querySelector<HTMLInputElement>(`#${IDS.input}`);
  const list = host.querySelector<HTMLElement>(`#${IDS.list}`);
  const errorEl = host.querySelector<HTMLElement>(`#${IDS.error}`);
  if (!wrapper || !input || !list || !errorEl) return unavailable;
  const control = wrapper.querySelector<HTMLElement>(".picker");
  if (!control) return unavailable;

  let activeIndex = -1;
  let filter = "";
  let closeTimer: number | undefined;

  const optionButtons = (): HTMLButtonElement[] => [
    ...list.querySelectorAll<HTMLButtonElement>(OPTION_SELECTOR),
  ];

  const clearActive = (): void => {
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    for (const button of optionButtons()) button.removeAttribute("data-active");
  };

  const setActive = (index: number): void => {
    const buttons = optionButtons();
    if (buttons.length === 0) return;
    activeIndex = (index + buttons.length) % buttons.length;
    buttons.forEach((button, i) => {
      if (i === activeIndex) button.setAttribute("data-active", "true");
      else button.removeAttribute("data-active");
    });
    input.setAttribute("aria-activedescendant", optionId(activeIndex));
    buttons[activeIndex]!.scrollIntoView({ block: "nearest" });
  };

  const clearError = (): void => {
    errorEl.textContent = "";
    errorEl.hidden = true;
    input.removeAttribute("aria-invalid");
  };

  const showError = (message: string): void => {
    errorEl.textContent = message;
    errorEl.hidden = false;
    input.setAttribute("aria-invalid", "true");
  };

  const renderOptions = (): void => {
    const search = filter.trim();
    const matches = units.filter((unit) => trackMatchesSearch(unit.track, search));

    const options = matches
      .map(
        (unit, index) => `
          <button type="button" class="track-combo__option" role="option" id="${optionId(index)}"
            data-track="${esc(unit.track)}" aria-selected="${unit.track === selectedTrack}">
            ${esc(unit.track)}
          </button>
        `,
      )
      .join("");

    const create = search
      ? `<button type="button" class="track-combo__option track-combo__option--create" role="option" data-create="true" id="${optionId(matches.length)}">
           ${iconHtml.plus} Использовать «${esc(search)}»
         </button>`
      : "";

    list.innerHTML = options + create || '<div class="track-combo__empty">Нет треков</div>';
    clearActive();
  };

  const close = (): void => {
    if (closeTimer !== undefined) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    clearActive();
  };

  const open = (): void => {
    renderOptions();
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  const select = (track: string): void => {
    selectedTrack = track;
    input.value = track;
    filter = "";
    clearError();
    close();
  };

  // Any typed value is valid: use an existing track or the typed value.
  const commit = async (): Promise<boolean> => {
    const track = input.value.trim();
    if (!track) {
      showError("Введите трек-номер");
      input.focus();
      return false;
    }
    const existing = units.find((unit) => normalizeTrack(unit.track) === normalizeTrack(track));
    if (existing) {
      select(existing.track);
      return true;
    }
    // Allow using a track not in the list (for manual entry)
    select(track);
    return true;
  };

  // Open list on control click (but not when clicking the input)
  scope.on(control, "click", (e) => {
    if ((e.target as HTMLElement).closest("input")) return;
    if (list.hidden) open();
    input.focus();
  });

  scope.on(input, "focus", open);
  scope.on(input, "click", open);

  scope.on(input, "input", () => {
    clearError();
    filter = input.value;
    const selected = units.find((u) => u.track === selectedTrack);
    if (selected && normalizeTrack(input.value) !== normalizeTrack(selected.track)) {
      selectedTrack = null;
    }
    renderOptions();
    if (list.hidden) open();
  });

  scope.on(input, "keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) {
        open();
        setActive(0);
      } else {
        setActive(activeIndex + (e.key === "ArrowDown" ? 1 : -1));
      }
      return;
    }
    if (e.key === "Escape") {
      if (!list.hidden) e.preventDefault();
      close();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const highlighted = !list.hidden && activeIndex >= 0 ? optionButtons()[activeIndex] : null;
      if (highlighted) highlighted.click();
      else void commit();
    }
  });

  const cancelClose = (): void => {
    if (closeTimer !== undefined) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  };

  // On touch screens tapping an option blurs the input before `click` fires.
  scope.on(list, "pointerdown", cancelClose);
  scope.on(list, "click", (e) => {
    cancelClose();
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>(OPTION_SELECTOR);
    if (!button) return;

    const track = button.dataset.track;
    if (track) {
      select(track);
      return;
    }

    if (button.dataset.create) void commit();
  });

  scope.on(wrapper, "focusout", (e) => {
    if (wrapper.contains(e.relatedTarget as Node | null)) return;
    cancelClose();
    closeTimer = window.setTimeout(() => {
      closeTimer = undefined;
      close();
    }, 150);
  });

  return {
    ...read,
    commit,
    focus: () => input.focus(),
    dispose: () => {
      scope.dispose();
      if (closeTimer !== undefined) clearTimeout(closeTimer);
    },
  };
}
