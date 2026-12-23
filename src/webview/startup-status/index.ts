/**
 * In-sidebar startup indicator.
 *
 * The startup gate blocks before the terminal is spawned, so without this the
 * sidebar looks idle while another window starts the shared OpenCode background
 * service or the magpie readiness gate parks the launch. The host pushes
 * `startupPhase`; this module only renders that state as one badge over the
 * terminal area. Both gate phases share the badge, so the waiting surface never
 * changes shape.
 *
 * Browser-only: no host APIs, no process access.
 */
import type { StartupPhase } from "../../types";
import { postMessage } from "../shared/vscode-api";
import { showToast } from "../shared/toast";
import { t as translate } from "../shared/i18n/core";

const L10N_FALLBACK = {
  starting: "Waiting for the OpenCode background service...",
  aria: "OpenCode is starting",
  magpieAria: "Waiting for magpie",
  magpieText: "Waiting for magpie to start...",
  skip: "Skip",
  skipTitle: "Click to skip this wait and start OpenCode",
  magpieSkipTitle: "Click to skip this wait and start OpenCode",
  skipping: "Skipping...",
  magpieTimeout:
    "magpie was not ready within {0} seconds; OpenCode starts without it",
} as const;

let root: HTMLDivElement | null = null;
let textElement: HTMLDivElement | null = null;
let progressElement: HTMLDivElement | null = null;
let skipElement: HTMLButtonElement | null = null;
/** Survives a re-init so the indicator reflects the current gate phase. */
let currentPhase: StartupPhase = "idle";
/** Set by the skip action; cleared once the gate phase ends. */
let skipRequested = false;

function message(
  key: keyof typeof L10N_FALLBACK,
  ...values: Array<string | number>
): string {
  // The bundle is keyed by English source text, so the fallback doubles as the
  // lookup key. `t` returns that key when the dictionary has no entry, which
  // keeps the English copy, with placeholders filled, as the runtime default.
  return translate(L10N_FALLBACK[key], ...values);
}

/** The progress row carries transient copy; an empty string hides it. */
function renderProgress(text: string): void {
  const element = progressElement;
  if (!element) {
    return;
  }
  element.textContent = text;
  element.classList.toggle("hidden", text === "");
}

/** Show/hide the skip action; keeps its "skipping" form once requested. */
function renderSkip(visible: boolean): void {
  const button = skipElement;
  if (!button) {
    return;
  }
  if (!visible) {
    skipRequested = false;
  }
  button.classList.toggle("hidden", !visible);
  button.disabled = skipRequested;
  button.textContent = message(skipRequested ? "skipping" : "skip");
}

/** Skip action: tell the host to abort the running gate phase. */
function onSkipClick(): void {
  const button = skipElement;
  if (!button || button.disabled) {
    return;
  }
  // Local feedback first: the host only answers once the gate unwinds, and a
  // second click would post a duplicate skip request. The flag keeps later
  // progress pushes from clearing this pending state.
  skipRequested = true;
  button.disabled = true;
  button.textContent = message("skipping");
  if (currentPhase === "waitingForMagpie") {
    if (textElement) {
      textElement.textContent = message("skipping");
    }
    renderProgress("");
    postMessage({ type: "skipMagpieWait" });
    return;
  }
  if (textElement) {
    textElement.textContent = message("skipping");
  }
  renderProgress("");
  postMessage({ type: "skipMagpieWait" });
}

/**
 * Mounts the indicator inside the terminal container. Idempotent so a webview
 * re-initialization cannot stack duplicates.
 */
export function initStartupStatus(container: HTMLElement): void {
  if (root && root.isConnected) {
    return;
  }
  const element = document.createElement("div");
  element.className = "startup-status hidden";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
  element.innerHTML =
    '<div class="startup-status-spinner" aria-hidden="true"></div>' +
    '<div class="startup-status-text"></div>' +
    '<div class="startup-status-progress hidden"></div>' +
    '<button type="button" class="startup-status-skip hidden"></button>';
  container.appendChild(element);

  root = element;
  textElement = element.querySelector<HTMLDivElement>(".startup-status-text");
  progressElement =
    element.querySelector<HTMLDivElement>(".startup-status-progress");
  skipElement =
    element.querySelector<HTMLButtonElement>(".startup-status-skip");
  skipElement?.addEventListener("click", onSkipClick);
  applyStartupPhase(currentPhase);
}

/** Renders one gate phase. `idle` hides the indicator. */
export function applyStartupPhase(phase: StartupPhase): void {
  // A pending skip belongs to the phase that showed it. The next gate phase
  // must offer its own action instead of inheriting a disabled button.
  if (phase !== currentPhase) {
    skipRequested = false;
  }
  currentPhase = phase;
  const element = root;
  if (!element) {
    return;
  }
  if (phase === "idle") {
    element.classList.add("hidden");
    delete element.dataset.phase;
    if (textElement) {
      textElement.textContent = "";
    }
    renderProgress("");
    renderSkip(false);
    return;
  }

  const magpiePhase = phase === "waitingForMagpie";
  element.classList.remove("hidden");
  element.dataset.phase = phase;
  element.setAttribute(
    "aria-label",
    message(magpiePhase ? "magpieAria" : "aria"),
  );
  if (magpiePhase) {
    if (textElement) {
      textElement.textContent = message("magpieText");
    }
    renderProgress("");
  } else if (textElement) {
    textElement.textContent = message("starting");
    renderProgress("");
  }
  renderSkip(magpiePhase);
  if (magpiePhase && skipElement) {
    const skipTitle = message("magpieSkipTitle");
    skipElement.title = skipTitle;
    skipElement.setAttribute("aria-label", skipTitle);
  }
}

/** Test helper: drops the mounted DOM and the remembered phase. */
export function resetStartupStatus(): void {
  root?.remove();
  root = null;
  textElement = null;
  progressElement = null;
  skipElement = null;
  currentPhase = "idle";
  skipRequested = false;
}

/**
 * Settled verdict for a timed-out magpie wait. The launch continues without
 * the service, so the toast warns instead of blocking the terminal.
 */
export function showMagpieWaitTimeout(elapsedMs: number): void {
  showToast({
    text: message("magpieTimeout", Math.round(elapsedMs / 1000)),
    tone: "warn",
    ttlMs: 1_500,
  });
}
