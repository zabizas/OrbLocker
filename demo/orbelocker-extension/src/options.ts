declare const chrome: any;
import { PolicyProfile } from "./shared/models.js";

const ORBELOCKER_ENABLED_KEY = "orbelocker_enabled";
const LINKED_WALLETS_KEY = "orbelocker_linked_wallets";

const RESTRICTED_PROFILE: PolicyProfile = {
  id: "restricted",
  label: "Restricted",
  description: "Maximum safety, more friction.",
  rules: [],
};

const BALANCED_PROFILE: PolicyProfile = {
  id: "balanced",
  label: "Balanced",
  description: "Recommended default for most users.",
  rules: [],
};

const DEGENS_PROFILE: PolicyProfile = {
  id: "degens",
  label: "Degens Only",
  description: "Less friction, more risk.",
  rules: [],
};

type ProfileId = "restricted" | "balanced" | "degens";

interface ProfileTuning {
  riskSensitivity: number;
  largeTxPct: number;
  largeTxUsd: number;
  newDappStrictness: number;
  approvalStrictness: number;
}

interface BannedWalletConfig {
  addresses: string[];
  minWalletAgeDays: number;
}

function getProfileById(id: string): PolicyProfile | undefined {
  switch (id) {
    case "restricted":
      return RESTRICTED_PROFILE;
    case "balanced":
      return BALANCED_PROFILE;
    case "degens":
      return DEGENS_PROFILE;
    default:
      return undefined;
  }
}

function getDefaultTuning(profileId: ProfileId): ProfileTuning {
  switch (profileId) {
    case "restricted":
      return {
        riskSensitivity: 90,
        largeTxPct: 10,
        largeTxUsd: 500,
        newDappStrictness: 90,
        approvalStrictness: 95,
      };
    case "degens":
      return {
        riskSensitivity: 40,
        largeTxPct: 50,
        largeTxUsd: 2000,
        newDappStrictness: 40,
        approvalStrictness: 40,
      };
    case "balanced":
    default:
      return {
        riskSensitivity: 65,
        largeTxPct: 25,
        largeTxUsd: 1000,
        newDappStrictness: 65,
        approvalStrictness: 70,
      };
  }
}

function setStatus(text: string) {
  const el = document.getElementById("status");
  if (!el) return;
  el.textContent = text;
}

function getCurrentProfileIdFromStorage(): Promise<ProfileId> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["orbelocker_profile"], (result: any) => {
      const stored = result["orbelocker_profile"] as PolicyProfile | undefined;
      if (stored && typeof stored.id === "string") {
        const id = stored.id === "paranoid" ? "restricted" : stored.id;
        if (id === "restricted" || id === "balanced" || id === "degens") {
          resolve(id as ProfileId);
          return;
        }
      }
      resolve("balanced");
    });
  });
}

function markSelectedProfile(profileId: ProfileId) {
  const cards = document.querySelectorAll<HTMLDivElement>(".profile-card");
  cards.forEach((card) => {
    const id = card.getAttribute("data-profile-id");
    if (id === profileId) {
      card.classList.add("selected");
    } else {
      card.classList.remove("selected");
    }
  });
}

function getTuningStorageKey(profileId: ProfileId): string {
  return `orbelocker_tuning_${profileId}`;
}

function loadTuning(profileId: ProfileId): Promise<ProfileTuning> {
  const key = getTuningStorageKey(profileId);
  return new Promise((resolve) => {
    chrome.storage.sync.get([key], (result: any) => {
      const stored = result[key] as ProfileTuning | undefined;
      if (stored) {
        resolve(stored);
      } else {
        resolve(getDefaultTuning(profileId));
      }
    });
  });
}

function saveTuning(profileId: ProfileId, tuning: ProfileTuning) {
  const key = getTuningStorageKey(profileId);
  chrome.storage.sync.set(
    {
      [key]: tuning,
    },
    () => {
      setStatus("Saved profile tuning.");
    },
  );
}

function updateSliderDisplay(id: string, value: number, formatter?: (v: number) => string) {
  const span = document.getElementById(id);
  if (!span) return;
  span.textContent = formatter ? formatter(value) : String(value);
}

async function applyTuningToUI(profileId: ProfileId) {
  const tuning = await loadTuning(profileId);

  const riskSensitivity = document.getElementById(
    "risk-sensitivity",
  ) as HTMLInputElement | null;
  const largeTxPct = document.getElementById(
    "large-tx-pct",
  ) as HTMLInputElement | null;
  const largeTxUsd = document.getElementById(
    "large-tx-usd",
  ) as HTMLInputElement | null;
  const newDappStrictness = document.getElementById(
    "new-dapp-strictness",
  ) as HTMLInputElement | null;
  const approvalStrictness = document.getElementById(
    "approval-strictness",
  ) as HTMLInputElement | null;

  if (!riskSensitivity || !largeTxPct || !largeTxUsd || !newDappStrictness || !approvalStrictness) {
    return;
  }

  riskSensitivity.value = String(tuning.riskSensitivity);
  largeTxPct.value = String(tuning.largeTxPct);
  largeTxUsd.value = String(tuning.largeTxUsd);
  newDappStrictness.value = String(tuning.newDappStrictness);
  approvalStrictness.value = String(tuning.approvalStrictness);

  updateSliderDisplay("risk-sensitivity-value", tuning.riskSensitivity, (v) => `${v}%`);
  updateSliderDisplay("large-tx-pct-value", tuning.largeTxPct, (v) => `${v}%`);
  updateSliderDisplay("large-tx-usd-value", tuning.largeTxUsd, (v) => `$${v.toLocaleString()}`);
  updateSliderDisplay("new-dapp-strictness-value", tuning.newDappStrictness, (v) => `${v}%`);
  updateSliderDisplay("approval-strictness-value", tuning.approvalStrictness, (v) => `${v}%`);
}

async function resetToDefaultSettings() {
  const profileId = await getCurrentProfileIdFromStorage();
  const tuning = getDefaultTuning(profileId);
  saveTuning(profileId, tuning);
  await applyTuningToUI(profileId);
  const profile = getProfileById(profileId);
  setStatus(`Reset to default settings for ${profile?.label ?? profileId}.`);
}

function initDefaultSettingsButton() {
  const btn = document.getElementById("default-settings-btn");
  if (!btn) return;
  btn.addEventListener("click", () => void resetToDefaultSettings());
}

function attachSliderHandlers(currentProfileIdRef: { value: ProfileId }) {
  const riskSensitivity = document.getElementById(
    "risk-sensitivity",
  ) as HTMLInputElement | null;
  const largeTxPct = document.getElementById(
    "large-tx-pct",
  ) as HTMLInputElement | null;
  const largeTxUsd = document.getElementById(
    "large-tx-usd",
  ) as HTMLInputElement | null;
  const newDappStrictness = document.getElementById(
    "new-dapp-strictness",
  ) as HTMLInputElement | null;
  const approvalStrictness = document.getElementById(
    "approval-strictness",
  ) as HTMLInputElement | null;

  if (!riskSensitivity || !largeTxPct || !largeTxUsd || !newDappStrictness || !approvalStrictness) {
    return;
  }

  const saveCurrent = () => {
    const tuning: ProfileTuning = {
      riskSensitivity: Number(riskSensitivity.value),
      largeTxPct: Number(largeTxPct.value),
      largeTxUsd: Number(largeTxUsd.value),
      newDappStrictness: Number(newDappStrictness.value),
      approvalStrictness: Number(approvalStrictness.value),
    };
    saveTuning(currentProfileIdRef.value, tuning);
  };

  riskSensitivity.addEventListener("input", () => {
    const v = Number(riskSensitivity.value);
    updateSliderDisplay("risk-sensitivity-value", v, (val) => `${val}%`);
  });
  largeTxPct.addEventListener("input", () => {
    const v = Number(largeTxPct.value);
    updateSliderDisplay("large-tx-pct-value", v, (val) => `${val}%`);
  });
  largeTxUsd.addEventListener("input", () => {
    const v = Number(largeTxUsd.value);
    updateSliderDisplay("large-tx-usd-value", v, (val) => `$${val.toLocaleString()}`);
  });
  newDappStrictness.addEventListener("input", () => {
    const v = Number(newDappStrictness.value);
    updateSliderDisplay("new-dapp-strictness-value", v, (val) => `${val}%`);
  });
  approvalStrictness.addEventListener("input", () => {
    const v = Number(approvalStrictness.value);
    updateSliderDisplay("approval-strictness-value", v, (val) => `${val}%`);
  });

  const saveEvents = ["change", "mouseup", "touchend"];
  [riskSensitivity, largeTxPct, largeTxUsd, newDappStrictness, approvalStrictness].forEach(
    (slider) => {
      saveEvents.forEach((eventName) => {
        slider.addEventListener(eventName, saveCurrent);
      });
    },
  );
}

function loadBannedWalletConfig(): Promise<BannedWalletConfig> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["orbelocker_banned_wallets"], (result: any) => {
      const stored = result["orbelocker_banned_wallets"] as BannedWalletConfig | undefined;
      if (stored) {
        resolve({
          addresses: stored.addresses ?? [],
          minWalletAgeDays: stored.minWalletAgeDays ?? 0,
        });
      } else {
        resolve({
          addresses: [],
          minWalletAgeDays: 0,
        });
      }
    });
  });
}

function saveBannedWalletConfig(config: BannedWalletConfig) {
  chrome.storage.sync.set(
    {
      orbelocker_banned_wallets: config,
    },
    () => {
      setStatus("Updated banned wallet settings.");
    },
  );
}

function renderBannedList(config: BannedWalletConfig) {
  const container = document.getElementById("banned-wallets-list");
  if (!container) return;

  if (!config.addresses.length) {
    container.innerHTML =
      '<div style="font-size: 12px; color: #6b7280;">No banned wallets yet.</div>';
    return;
  }

  container.innerHTML = "";
  config.addresses.forEach((address, index) => {
    const row = document.createElement("div");
    row.className = "banned-item";

    const text = document.createElement("span");
    text.textContent = address;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Remove";
    button.addEventListener("click", () => {
      const updated: BannedWalletConfig = {
        addresses: config.addresses.filter((_, i) => i !== index),
        minWalletAgeDays: config.minWalletAgeDays,
      };
      saveBannedWalletConfig(updated);
      renderBannedList(updated);
    });

    row.appendChild(text);
    row.appendChild(button);
    container.appendChild(row);
  });
}

async function refreshBannedUI() {
  const config = await loadBannedWalletConfig();
  const minAgeInput = document.getElementById("min-wallet-age-days") as HTMLInputElement | null;
  if (minAgeInput) minAgeInput.value = String(config.minWalletAgeDays);
  renderBannedList(config);
}

async function initBannedWallets() {
  const config = await loadBannedWalletConfig();

  const addressInput = document.getElementById(
    "banned-address-input",
  ) as HTMLInputElement | null;
  const addButton = document.getElementById(
    "add-banned-address",
  ) as HTMLButtonElement | null;
  const minAgeInput = document.getElementById(
    "min-wallet-age-days",
  ) as HTMLInputElement | null;

  if (!addressInput || !addButton || !minAgeInput) {
    return;
  }

  minAgeInput.value = String(config.minWalletAgeDays);
  renderBannedList(config);

  addButton.addEventListener("click", async () => {
    const raw = addressInput.value.trim();
    if (!raw) return;
    const current = await loadBannedWalletConfig();
    if (current.addresses.includes(raw)) {
      setStatus("Address is already banned.");
      return;
    }
    const updated: BannedWalletConfig = {
      addresses: [...current.addresses, raw],
      minWalletAgeDays: current.minWalletAgeDays,
    };
    saveBannedWalletConfig(updated);
    renderBannedList(updated);
    addressInput.value = "";
  });

  minAgeInput.addEventListener("change", async () => {
    const days = Number(minAgeInput.value);
    const clamped = Number.isFinite(days) && days >= 0 ? Math.min(days, 3650) : 0;
    minAgeInput.value = String(clamped);
    const current = await loadBannedWalletConfig();
    const updated: BannedWalletConfig = {
      addresses: [...current.addresses],
      minWalletAgeDays: clamped,
    };
    saveBannedWalletConfig(updated);
  });
}

function attachProfileHandlers(currentProfileIdRef: { value: ProfileId }) {
  const cards = document.querySelectorAll<HTMLDivElement>(".profile-card");
  cards.forEach((card) => {
    const button = card.querySelector("button");
    const profileId = card.getAttribute("data-profile-id") as ProfileId | null;
    if (!button || !profileId) return;

    const profile = getProfileById(profileId);
    if (!profile) return;

    const selectProfile = () => {
      chrome.storage.sync.set({ orbelocker_profile: profile }, () => {
        currentProfileIdRef.value = profileId;
        markSelectedProfile(profileId);
        void applyTuningToUI(profileId);
        setStatus(`Saved profile: ${profile.label}`);
      });
    };

    card.addEventListener("click", selectProfile);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      selectProfile();
    });
  });
}

function initOrbelockerToggle() {
  const toggle = document.getElementById("orbelocker-toggle") as HTMLInputElement | null;
  if (!toggle) return;
  chrome.storage.sync.get([ORBELOCKER_ENABLED_KEY], (result: Record<string, boolean>) => {
    const enabled = result[ORBELOCKER_ENABLED_KEY];
    toggle.checked = enabled !== false;
  });
  toggle.addEventListener("change", () => {
    const enabling = toggle.checked;
    const message = enabling
      ? "Turn OrbLocker on? Transaction warnings and blocks will apply based on your profile."
      : "Turn OrbLocker off? You won't get transaction warnings or blocks.";
    if (!confirm(message)) {
      toggle.checked = !enabling;
      return;
    }
    chrome.storage.sync.set({ [ORBELOCKER_ENABLED_KEY]: toggle.checked });
  });
}

function setupStorageSync(
  currentProfileIdRef: { value: ProfileId },
) {
  chrome.storage.onChanged.addListener((changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (areaName !== "sync") return;

    if (changes.orbelocker_profile) {
      getCurrentProfileIdFromStorage().then((profileId) => {
        currentProfileIdRef.value = profileId;
        markSelectedProfile(profileId);
        void applyTuningToUI(profileId);
      });
    }
    if (changes.orbelocker_enabled) {
      const toggle = document.getElementById("orbelocker-toggle") as HTMLInputElement | null;
      if (toggle) {
        const enabled = (changes.orbelocker_enabled as any).newValue;
        toggle.checked = enabled !== false;
      }
    }
    if (changes.orbelocker_banned_wallets) {
      void refreshBannedUI();
    }
    if (changes[LINKED_WALLETS_KEY]) {
      const next = (changes[LINKED_WALLETS_KEY] as { newValue?: string[] }).newValue;
      const el = document.getElementById("linked-wallet-names");
      if (el) el.textContent = Array.isArray(next) && next.length ? next.join(", ") : "—";
    }
    for (const key of Object.keys(changes)) {
      if (key.startsWith("orbelocker_tuning_")) {
        getCurrentProfileIdFromStorage().then((profileId) => {
          if (key === `orbelocker_tuning_${profileId}`) {
            currentProfileIdRef.value = profileId;
            void applyTuningToUI(profileId);
          }
        });
        break;
      }
    }
  });
}

async function main() {
  const currentProfileIdRef: { value: ProfileId } = { value: "balanced" };

  initOrbelockerToggle();
  const initialProfileId = await getCurrentProfileIdFromStorage();
  currentProfileIdRef.value = initialProfileId;
  markSelectedProfile(initialProfileId);

  attachProfileHandlers(currentProfileIdRef);
  attachSliderHandlers(currentProfileIdRef);
  initDefaultSettingsButton();
  await applyTuningToUI(initialProfileId);
  await initBannedWallets();
  setupStorageSync(currentProfileIdRef);

  const linkedEl = document.getElementById("linked-wallet-names");
  if (linkedEl) {
    chrome.storage.sync.get([LINKED_WALLETS_KEY], (r: Record<string, string[] | undefined>) => {
      const w = r[LINKED_WALLETS_KEY];
      linkedEl.textContent = Array.isArray(w) && w.length ? w.join(", ") : "—";
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  void main();
});

