/**
 * In-sidebar indicator for startup gates that run before the terminal spawns.
 * Browser-only: no host APIs, no process access.
 */
import type { StartupPhase } from "../../types";
import { postMessage } from "../shared/vscode-api";
import { showToast } from "../shared/toast";
import { t as translate } from "../shared/i18n/core";

const L10N = {
  starting: "Waiting for the OpenCode background service...",
  aria: "OpenCode is starting",
  magpieAria: "Waiting for magpie",
  magpieText: "Waiting for magpie to start...",
  skip: "Skip",
  skipTitle: "Click to skip this wait and start OpenCode",
  skipping: "Skipping...",
  magpieTimeout:
    "magpie was not ready within {0} seconds; OpenCode starts without it",
} as const;

let root: HTMLDivElement | null = null;
let textElement: HTMLDivElement | null = null;
let skipElement: HTMLButtonElement | null = null;
let currentPhase: StartupPhase = "idle";
let skipRequested = false;

function message(
  key: keyof typeof L10N,
  ...values: Array<string | number>
): string {
  return translate(L10N[key], ...values);
}

function renderSkip(visible: boolean): void {
  if (!skipElement) return;
  if (!visible) skipRequested = false;
  skipElement.classList.toggle("hidden", !visible);
  skipElement.disabled = skipRequested;
  skipElement.textContent = message(skipRequested ? "skipping" : "skip");
}

function onSkipClick(): void {
  if (
    !skipElement ||
    skipElement.disabled ||
    currentPhase !== "waitingForMagpie"
  ) {
    return;
  }
  skipRequested = true;
  skipElement.disabled = true;
  skipElement.textContent = message("skipping");
  if (textElement) textElement.textContent = message("skipping");
  postMessage({ type: "skipMagpieWait" });
}

export function initStartupStatus(container: HTMLElement): void {
  if (root?.isConnected) return;
  const element = document.createElement("div");
  element.className = "startup-status hidden";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
  element.innerHTML =
    '<div class="startup-status-spinner" aria-hidden="true"></div>' +
    '<div class="startup-status-text"></div>' +
    '<button type="button" class="startup-status-skip hidden"></button>';
  container.appendChild(element);
  root = element;
  textElement = element.querySelector<HTMLDivElement>(".startup-status-text");
  skipElement = element.querySelector<HTMLButtonElement>(
    ".startup-status-skip",
  );
  skipElement?.addEventListener("click", onSkipClick);
  applyStartupPhase(currentPhase);
}

export function applyStartupPhase(phase: StartupPhase): void {
  if (phase !== currentPhase) skipRequested = false;
  currentPhase = phase;
  if (!root) return;
  if (phase === "idle") {
    root.classList.add("hidden");
    delete root.dataset.phase;
    if (textElement) textElement.textContent = "";
    renderSkip(false);
    return;
  }
  const magpie = phase === "waitingForMagpie";
  root.classList.remove("hidden");
  root.dataset.phase = phase;
  root.setAttribute("aria-label", message(magpie ? "magpieAria" : "aria"));
  if (textElement) {
    textElement.textContent = message(magpie ? "magpieText" : "starting");
  }
  renderSkip(magpie);
  if (magpie && skipElement) {
    skipElement.title = message("skipTitle");
    skipElement.setAttribute("aria-label", message("skipTitle"));
  }
}

export function resetStartupStatus(): void {
  root?.remove();
  root = null;
  textElement = null;
  skipElement = null;
  currentPhase = "idle";
  skipRequested = false;
}

export function showMagpieWaitTimeout(elapsedMs: number): void {
  showToast({
    text: message("magpieTimeout", Math.round(elapsedMs / 1000)),
    tone: "warn",
    ttlMs: 1_500,
  });
}
