
export interface DroppedBlobFile {
  name: string;
  data: string;
}

export type TerminalBackendType = "native";

/** OpenCode client flavor selected from the toolbar or extension settings. */
export type OpenCodeClientKind = "typescript" | "rust";

/** Client state pushed to the webview; detection is advisory, never a gate. */
export interface OpenCodeClientState {
  selected: OpenCodeClientKind;
  /** Client the running session actually uses; equals selected before launch. */
  effective: OpenCodeClientKind;
  /** Advisory only: a false value must not block selection or launch. */
  detected: Record<OpenCodeClientKind, boolean>;
  versions?: { client?: string; server?: string };
  reason?: string;
  /** True when selected differs from the running session and a restart is needed. */
  restartRequired?: boolean;
}

/**
 * User's answer to the in-webview prompt shown when restarting an OpenCode v2
 * terminal that attaches to the shared background service.
 * - "restartService": restart the terminal and the shared service.
 * - "terminalOnly": restart the terminal, keep the shared service running.
 * - "cancel": abort the restart entirely, keep the current session running.
 */
export type ServiceRestartPromptAction =
  | "restartService"
  | "terminalOnly"
  | "cancel";

/** User's answer to the in-webview missing-CLI install confirmation dialog. */
export type CliInstallPromptAction = "install" | "notNow";

/** Settings layer targeted by the in-webview extension settings dialog. */
export type ExtensionSettingsScope = "user" | "workspace";

/**
 * Snapshot of the extension's own settings for the in-webview dialog.
 * Keys are setting suffixes without the `opencode-cli-sidebar.` prefix.
 */
export interface ExtensionSettingsSnapshot {
  /** Effective value after every scope is merged. */
  values: Record<string, unknown>;
  /** Values authored at user scope; a missing key means the layer is unset. */
  userValues: Record<string, unknown>;
  /** Values authored at workspace scope; a missing key means the layer is unset. */
  workspaceValues: Record<string, unknown>;
  /** Resolved default per known key, driving placeholders and reset state. */
  defaults: Record<string, unknown>;
  /** True when a workspace folder is open, which enables the workspace scope. */
  hasWorkspace: boolean;
}

export type WebviewMessage =
  | { type: "terminalInput"; data: string }
  | { type: "terminalResize"; cols: number; rows: number }
  | { type: "listTerminals" }
  | {
      type: "openFile";
      path: string;
      line?: number;
      endLine?: number;
      column?: number;
    }
  | { type: "openUrl"; url: string }
  | { type: "ready"; cols: number; rows: number }
  | {
      type: "filesDropped";
      files: string[];
      shiftKey: boolean;
      dropCell?: { col: number; row: number };
      blobFiles?: DroppedBlobFile[];
    }
  | { type: "setClipboard"; text: string }
  | { type: "triggerPaste" }
  | { type: "imagePasted"; data: string }
  | { type: "requestRestart" }
  /** Answer to the in-webview service-restart prompt shown by the host. */
  | { type: "serviceRestartPromptAnswer"; action: ServiceRestartPromptAction }
  | { type: "toggleEditorAttachment" }
  | { type: "openSettings" }
  | { type: "openKeyboardShortcuts" }
  | {
      type: "openOpenCodeGlobalFile";
      target: "agentsMd" | "opencodeJson" | "cliJson" | "ohMyOpenCodeSlim";
    }
  | { type: "updateFontSize"; fontSize: number }
  /** Toolbar client dropdown: switch between TypeScript and Rust Native. */
  | { type: "selectOpenCodeClient"; client: OpenCodeClientKind }
  | { type: "requestOpenCodeClientState" }
  | { type: "saveKeybind"; id: string; chords: string[] }
  | { type: "resetKeybind"; id: string }
  | { type: "requestKeymapData" }
  | { type: "requestOpenCodeCliSettingsData" }
  | { type: "saveOpenCodeCliSetting"; path: string; value: unknown }
  | { type: "resetOpenCodeCliSetting"; path: string }
  | { type: "addOpenCodeCliPlugin"; packageName: string }
  | { type: "removeOpenCodeCliPlugin"; index: number }
  | { type: "checkOpenCodeCliPluginUpdates" }
  | { type: "updateOpenCodeCliPlugin"; index: number; version: string }
  /** Replace a plugin entry's whole `options` object. */
  | {
      type: "setOpenCodeCliPluginOptions";
      index: number;
      options: Record<string, unknown>;
    }
  /** Delete a stale plugin cache directory so OpenCode reinstalls it on restart. */
  | { type: "clearOpenCodeCliPluginCache"; name: string }
  /** Webview boot: ask the host for the current OpenCode self-update status. */
  | { type: "requestOpenCodeUpdateStatus" }
  /** Method dialog confirmation; while blocked on nvm it means "fix and continue". */
  | { type: "startOpenCodeUpdate"; method: string }
  /** Settings dropdown item: manual update check. */
  | { type: "checkOpenCodeUpdates" }
  /** Abandon button on the blocked / auto-fix cards. */
  | { type: "abandonOpenCodeUpdate" }
  /** Success card primary button; host restarts the OpenCode session. */
  | { type: "restartAfterUpdate" }
  /** Success card secondary button; host clears the success state. */
  | { type: "dismissOpenCodeUpdate" }
  /** Install confirmation "Re-detect" button; host re-probes the CLI. */
  | { type: "retryCliProbe" }
  /** Missing-CLI install confirmation dialog answer. */
  | { type: "answerCliInstallPrompt"; action: CliInstallPromptAction }
  /**
   * Release notes for the update dialog. `version` names the release to
   * show; omitted falls back to the flow's target or installed version.
   * `mode` marks an upcoming release, whose dialog offers the update
   * action, versus an installed one, which only offers a re-check.
   */
  | {
      type: "requestOpenCodeChangelog";
      version?: string;
      mode?: "upcoming" | "installed";
    }
  | { type: "sendChangelogToOpenCode"; text: string }
  /** Asks the host to translate extracted changelog text blocks. */
  | {
      type: "translateOpenCodeChangelog";
      requestId: string;
      version: string;
      htmlHash: string;
      targetLanguage: string;
      blocks: ChangelogTextBlock[];
    }
  /** Cancels an in-flight translation when the dialog closes or re-renders. */
  | { type: "cancelOpenCodeChangelogTranslation"; requestId: string }
  /** Open the OpenCode config directory in the OS file manager. */
  | { type: "openOpenCodeConfigDir" }
  /** Abort the wait for magpie and launch OpenCode immediately. */
  | { type: "skipMagpieWait" }
  /* ===================== Extension settings dialog ===================== */
  /** Dialog open or scope switch: request every setting value and layer. */
  | { type: "requestExtensionSettingsData" }
  /** Immediate apply for one control; the host validates and persists it. */
  | {
      type: "updateExtensionSetting";
      key: string;
      value: unknown;
      scope: ExtensionSettingsScope;
    }
  /** Drop one layer's value so the setting falls back to the next layer. */
  | { type: "resetExtensionSetting"; key: string; scope: ExtensionSettingsScope };

export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

export type FocusIndicatorMode = "off" | "bottomBorder" | "fullBorder";

/** OpenCode TUI keybind catalog group. */
export type KeymapGroup =
  | "general"
  | "session"
  | "nav"
  | "model"
  | "input"
  | "dialog"
  | "diff"
  | "whichkey";

/** Built-in keybind entry (defaults come from OpenCode v2 Definitions/CommandMap). */
export interface KeymapItem {
  id: string;
  group: KeymapGroup;
  title: string;
  desc: string;
  /** Default binding: comma-separated chords, or "none". */
  def: string;
}

export type OpenCodeCliSettingType =
  | "boolean"
  | "enum"
  | "string"
  | "number"
  | "range"
  | "readonly";

export type OpenCodeCliSettingsGroupId =
  | "appearance"
  | "input"
  | "session"
  | "tabs"
  | "diff"
  | "terminal"
  | "attention"
  | "mini"
  | "debug"
  | "plugins"
  | "keybinds";

export interface OpenCodeThemeSwatch {
  bg?: string;
  panel?: string;
  primary?: string;
  accent?: string;
  text?: string;
}

export interface OpenCodeCliSettingOption {
  value: string;
  label: string;
  /** Theme preview colors when this option is a theme. */
  swatch?: OpenCodeThemeSwatch;
}

export interface OpenCodeCliSettingItem {
  id: string;
  group: OpenCodeCliSettingsGroupId;
  title: string;
  desc: string;
  type: OpenCodeCliSettingType;
  def: unknown;
  options?: readonly OpenCodeCliSettingOption[];
  min?: number;
  max?: number;
  step?: number;
  /** Setting is only honored by the OpenCode Native client. */
  nativeOnly?: boolean;
}

export interface OpenCodeCliSettingsGroupMeta {
  id: OpenCodeCliSettingsGroupId;
  title: string;
}

export type HostMessage =
  | { type: "requestPaste" }
  | { type: "clipboardContent"; text: string }
  | { type: "terminalList"; terminals: Array<{ name: string; cwd: string }> }
  | { type: "terminalOutput"; data: string }
  | { type: "terminalExited" }
  | { type: "clearTerminal" }
  | { type: "focusTerminal" }
  | { type: "webviewVisible" }
  /** Startup gate progress while the shared OpenCode service starts. */
  | { type: "startupPhase"; phase: StartupPhase }
  /**
   * The magpie wait hit its budget and the launch continued anyway. Carries the
   * elapsed time so the toast can name the configured timeout.
   */
  | { type: "magpieWaitTimeout"; elapsedMs: number }
  | {
      type: "platformInfo";
      platform: string;
      activeBackend?: TerminalBackendType;
    }
  | {
      type: "terminalConfig";
      fontSize: number;
      fontFamily: string;
      cursorBlink: boolean;
      cursorStyle: "block" | "underline" | "bar";
      scrollback: number;
      sendKeybindingsToShell?: boolean;
      sendCtrlShiftKeybindingsToVSCode?: boolean;
      terminalThemeSource?: "sidebar" | "terminal" | "editor";
      isEditorTab?: boolean;
      focusIndicatorMode?: FocusIndicatorMode;
      focusIndicatorBorderWidth?: number;
    }
  | {
      type: "activeSession";
      backend?: TerminalBackendType;
      /** Client flavor the running session uses. */
      clientKind?: OpenCodeClientKind;
      /** True when tool is OpenCode and the resolved CLI major >= 2. */
      openCodeV2?: boolean;
      /** True when OpenCode carries the oh-my-opencode-slim plugin. */
      hasOhMyOpenCodeSlim?: boolean;
    }
  /** Client selection, detection and versions for the toolbar dropdown. */
  | { type: "openCodeClientState"; state: OpenCodeClientState }
  /** Ask the webview to show the service-restart prompt for an upcoming terminal restart. */
  | { type: "showServiceRestartPrompt" }
  | {
      type: "keymapData";
      items: KeymapItem[];
      /** User overrides keyed by dotted command id. */
      overrides: Record<string, string>;
      configPath: string;
    }
  | { type: "keymapSaveResult"; ok: boolean; id?: string; error?: string }
  | { type: "keymapError"; error: string }
  /** Ask the webview to open the OpenCode Keymap modal. */
  | { type: "openKeymap" }
  /** Ask the webview to open the OpenCode CLI Settings modal. */
  | { type: "openOpenCodeCliSettings" }
  | {
      type: "openCodeCliSettingsData";
      items: OpenCodeCliSettingItem[];
      groups: OpenCodeCliSettingsGroupMeta[];
      values: Record<string, unknown>;
      overrides: Record<string, boolean>;
      configPath: string;
      themeOptions: OpenCodeCliSettingOption[];
      plugins: unknown[];
      /** Installed plugin versions from OpenCode's npm cache, keyed by package name. */
      installedPluginVersions?: Record<string, string>;
      /** npm latest version for plugins that follow latest, keyed by package name. */
      pluginLatestVersions?: Record<string, string>;
    }
  | {
      type: "openCodeCliSettingsSaveResult";
      ok: boolean;
      path?: string;
      error?: string;
    }
  | {
      type: "openCodeCliPluginUpdateCheckResult";
      ok: boolean;
      results?: OpenCodeCliPluginUpdateInfo[];
      error?: string;
    }
  | { type: "openCodeCliSettingsError"; error: string }
  /** Full settings snapshot for the extension settings dialog. */
  | { type: "extensionSettingsData"; settings: ExtensionSettingsSnapshot }
  /** Per-control write feedback; failures carry a short reason. */
  | { type: "extensionSettingsSaveResult"; ok: boolean; key?: string; error?: string }
  /** OpenCode session (re)started; cli.json plugin version pins are now active. */
  | { type: "openCodeSessionStarted" }
  /** Single push channel driving the OpenCode self-update UI. */
  | { type: "openCodeUpdateStatus"; status: OpenCodeUpdateUiStatus }
  | { type: "openCodeChangelog"; payload: OpenCodeChangelogPayload }
  /** Translation result for one request; failures carry a short reason. */
  | {
      type: "openCodeChangelogTranslation";
      requestId: string;
      ok: boolean;
      translations?: Record<string, string>;
      /** Host-localized failure reason shown next to the failure label. */
      error?: string;
    }
  /** Batched upgrade/install output lines for the progress dialog log pane. */
  | { type: "openCodeUpdateOutput"; lines: string[] };

/** Phases the in-sidebar startup indicator can render. */
export type StartupPhase =
  | "starting"
  /** The launch is parked until the local magpie service answers. */
  | "waitingForMagpie"
  | "idle";

/** One translatable text block extracted from changelog HTML by the webview. */
export interface ChangelogTextBlock {
  id: string;
  /** Text with `⟦n⟧` placeholders for inline code and version-like tokens. */
  text: string;
}

/** Release-notes payload for the in-webview update dialog. */
export interface OpenCodeChangelogPayload {
  version: string;
  ok: boolean;
  date?: string;
  html?: string;
  /** Stable hash of `html`, used as part of the translation cache key. */
  htmlHash?: string;
  fallbackUrl: string;
  /** Echo of the request: upcoming notes carry the update action. */
  mode?: "upcoming" | "installed";
}

/** Step ids used by the OpenCode self-update pipeline (aligned with OpenCodeUpdateService). */
export type OpenCodeUpdateStep =
  | ""
  | "prepare-target"
  | "prepare-local"
  | "execute"
  | "reshim"
  | "verify"
  | "remediate-trust"
  | "remediate-reshim"
  | "installing";

/**
 * OpenCode self-update UI status pushed via `openCodeUpdateStatus`.
 *
 * All fields except `state` and `step` are optional so the host can push
 * partial updates; the webview merges each push over the previous status.
 * Push `{ state: "idle", step: "" }` with no versions to hide the feature.
 */
export interface OpenCodeUpdateUiStatus {
  /**
   * Flow state; `available` shows the clickable badge pill, `failed`
   * returns to it, `installable` turns the pill into the install entry
   * for a missing CLI.
   */
  state:
    | "idle"
    | "installable"
    | "available"
    | "updating"
    | "success"
    | "failed";
  /** Currently executing step id; empty when no step is running. */
  step: OpenCodeUpdateStep;
  /** Command or short description of the current step, shown dimmed in mono. */
  detail?: string;
  /** Version the update installs. */
  targetVersion?: string;
  /** Version on disk after the update; pill renders this while present. */
  installedVersion?: string;
  /** Running version for the availability tooltip; falls back to installedVersion. */
  currentVersion?: string;
  /** Latest released version; falls back to targetVersion in tooltips. */
  latestVersion?: string;
  /**
   * One-shot marker on the push that resolves a check: `upToDate` when
   * the CLI is already current (the UI state is `idle` there). Lets the
   * changelog dialog distinguish "already current" from a failed check
   * without matching localized notice text.
   */
  checkOutcome?: "upToDate";
  /** Method choices parsed from CLI help; omitted uses the built-in list. */
  methods?: string[];
  /** Host-computed default method for popover preselection. */
  defaultMethod?: string;
  /** Auto-detected install method; rendered as the merged detection mark. */
  detectedMethod?: string;
  /** Last successfully used method; takes preselection priority. */
  lastUsedMethod?: string;
  /** Version the terminal session is still running, if it differs. */
  runningVersion?: string;
  /** Completed/attempted steps for the progress card and log drawer. */
  history?: Array<{ step: string; ok: boolean; label: string }>;
  /** Recovery commands for the nvm auto-fix flow; used as the manual fallback list. */
  remediationCommands?: string[];
  /** Manual fallback commands when the auto-fix itself failed. */
  manualCommands?: string[];
  /**
   * Transient flag on a manual-check "available" push: the webview opens
   * the update dialog at the given step instead of waiting for a pill
   * click. Automatic checks leave it unset so only the pill is marked.
   * `notes` starts at the release notes, `method` skips straight to the
   * method list used by the missing-CLI install flow.
   */
  openUpdateDialog?: "notes" | "method";
  /**
   * Transient flag on an "installable" push: the CLI was just detected as
   * missing, so the webview shows the install confirmation dialog once
   * per page. Other states never carry it.
   */
  installPromptPending?: boolean;
  /**
   * Transient flag on a "success" push for the missing-CLI install flow:
   * the host already booted the session automatically, so the card shows
   * an informational line instead of the restart actions.
   */
  sessionAutoStarted?: boolean;
  /**
   * Pre-translated transient message (manual check result, abandon notice)
   * shown in the card slot for about 4.5 s.
   */
  notice?: string;
}

/** npm version check result for one configured OpenCode plugin. */
export interface OpenCodeCliPluginUpdateInfo {
  /** Package name extracted from the plugin entry (without version). */
  name: string;
  /** Version pinned in config, if any. */
  current: string | null;
  /** Latest version on npm, if lookup succeeded. */
  latest: string | null;
  hasUpdate: boolean;
  error?: string;
}
export type LogLevel = "debug" | "info" | "warn" | "error";
export type DiagnosticSeverity = "error" | "warning" | "information" | "hint";

export interface ExtensionConfig {
  autoStart: boolean;
  command: string;
  fontSize: number;
  fontFamily: string;
  cursorBlink: boolean;
  cursorStyle: "block" | "underline" | "bar";
  scrollback: number;
  autoFocusOnSend: boolean;
  autoStartOnOpen: boolean;
  shellPath: string;
  shellArgs: string[];
  autoShareContext: boolean;
  httpTimeout: number;
  logLevel: LogLevel;
  contextDebounceMs: number;
  maxDiagnosticLength: number;
  enableAutoSpawn: boolean;
  codeActionSeverities: DiagnosticSeverity[];
}
