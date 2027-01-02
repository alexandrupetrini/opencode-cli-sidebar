import { beforeEach, describe, expect, it, vi } from "vitest";
import * as vscode from "vscode";
import type * as vscodeTypes from "../test/mocks/vscode";

const promptFormatterMocks = vi.hoisted(() => ({
  formatDiagnostic: vi.fn(() => "FORMATTED_PRIMARY"),
  formatDiagnostics: vi.fn(() => "FORMATTED_CONTEXT"),
}));

vi.mock("../utils/PromptFormatter", () => ({
  formatDiagnostic: promptFormatterMocks.formatDiagnostic,
  formatDiagnostics: promptFormatterMocks.formatDiagnostics,
}));

const vscodeMock = await vi.importActual<typeof vscodeTypes>(
  "../test/mocks/vscode",
);

vi.mock("vscode", async () => {
  const actual = await vi.importActual("../test/mocks/vscode");
  return actual;
});

import { OpenCodeCodeActionProvider } from "./CodeActionProvider";

describe("OpenCodeCodeActionProvider", () => {
  const makeDiagnostic = (
    severity: vscode.DiagnosticSeverity,
    message: string,
  ): vscode.Diagnostic =>
    ({
      severity,
      message,
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 5 },
      },
    }) as vscode.Diagnostic;

  const makeDocument = (): vscode.TextDocument => {
    const uri = vscode.Uri.file("/workspace/src/example.ts");
    const document = new vscodeMock.TextDocument(
      uri,
      "const value = 1;",
    ) as any;
    document.getText = vi.fn((range?: vscode.Range) =>
      range ? "" : document.content,
    );
    document.getWordRangeAtPosition = vi.fn(() => undefined);
    return document;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: vi.fn((key: string, defaultValue?: unknown) => {
        if (key === "codeActionSeverities") {
          return ["error", "warning"];
        }

        if (key === "maxDiagnosticLength") {
          return 500;
        }

        return defaultValue;
      }),
      update: vi.fn(),
    } as any);
  });

  it("provideCodeActions returns empty array for no diagnostics", async () => {
    const contextManager = { getDiagnostics: vi.fn(() => []) };
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    const actions = await provider.provideCodeActions(
      makeDocument(),
      {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      } as any,
      {
        diagnostics: [],
        triggerKind: 1,
        only: undefined,
      } as unknown as vscode.CodeActionContext,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    expect(actions).toEqual([]);
  });

  it("offers Explain with OpenCode for the selected text", async () => {
    const document = makeDocument();
    const selection = {
      start: { line: 0, character: 7 },
      end: { line: 0, character: 12 },
      isEmpty: false,
    } as vscode.Selection;
    document.getText = vi.fn(() => "value");
    const provider = new OpenCodeCodeActionProvider(
      { getDiagnostics: vi.fn(() => []) } as any,
      vi.fn(async () => {}),
    );

    const actions = await provider.provideCodeActions(
      document,
      selection,
      { diagnostics: [], triggerKind: 1, only: undefined } as any,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    expect(actions).toHaveLength(1);
    expect(actions[0].title).toBe("Explain with OpenCode");
    expect(actions[0].command).toMatchObject({
      command: "opencode-cli-sidebar.explainWithOpenCode",
      arguments: [{ text: "value" }],
    });
  });

  it("does not offer Explain with OpenCode when no text is selected", async () => {
    const document = makeDocument();
    const provider = new OpenCodeCodeActionProvider(
      { getDiagnostics: vi.fn(() => []) } as any,
      vi.fn(async () => {}),
    );

    const actions = await provider.provideCodeActions(
      document,
      {
        start: { line: 0, character: 8 },
        end: { line: 0, character: 8 },
        isEmpty: true,
      } as vscode.Selection,
      { diagnostics: [], triggerKind: 1, only: undefined } as any,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    expect(actions).toEqual([]);
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
  });

  it("returns actions only for configured severity levels", async () => {
    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: vi.fn((key: string, defaultValue?: unknown) => {
        if (key === "codeActionSeverities") {
          return ["error"];
        }

        if (key === "maxDiagnosticLength") {
          return 500;
        }

        return defaultValue;
      }),
      update: vi.fn(),
    } as any);

    const contextManager = { getDiagnostics: vi.fn(() => []) };
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    const errorDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Error,
      "error message",
    );
    const warningDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Warning,
      "warning message",
    );

    const actions = await provider.provideCodeActions(
      makeDocument(),
      {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      } as any,
      {
        diagnostics: [errorDiagnostic, warningDiagnostic],
        triggerKind: 1,
        only: undefined,
      } as unknown as vscode.CodeActionContext,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    expect(actions).toHaveLength(3);
    expect(
      actions.every((action) => action.diagnostics?.[0] === errorDiagnostic),
    ).toBe(true);
    expect(actions.map((action) => action.title)).toEqual([
      "Fix this violation in OpenCode",
      "Explain with OpenCode",
      "Fix all violations in OpenCode",
    ]);
  });

  it("returns empty when diagnostics do not match configured severities", async () => {
    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: vi.fn((key: string, defaultValue?: unknown) => {
        if (key === "codeActionSeverities") {
          return ["error"];
        }

        if (key === "maxDiagnosticLength") {
          return 500;
        }

        return defaultValue;
      }),
      update: vi.fn(),
    } as any);

    const contextManager = { getDiagnostics: vi.fn(() => []) };
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    const warningDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Warning,
      "warning message",
    );

    const actions = await provider.provideCodeActions(
      makeDocument(),
      {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      } as any,
      {
        diagnostics: [warningDiagnostic],
        triggerKind: 1,
        only: undefined,
      } as unknown as vscode.CodeActionContext,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    expect(actions).toEqual([]);
  });

  it("offers single-violation and all-violations actions", async () => {
    const otherDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Warning,
      "other error",
    );
    const contextManager = {
      getDiagnostics: vi.fn(() => [otherDiagnostic]),
    };
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    const diagnostic = makeDiagnostic(vscode.DiagnosticSeverity.Error, "error");
    const actions = await provider.provideCodeActions(
      makeDocument(),
      {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      } as any,
      {
        diagnostics: [diagnostic],
        triggerKind: 1,
        only: undefined,
      } as unknown as vscode.CodeActionContext,
      { isCancellationRequested: false } as vscode.CancellationToken,
    );

    const fixAction = actions.find(
      (action) => action.title === "Fix this violation in OpenCode",
    );

    expect(fixAction).toBeDefined();
    expect(fixAction?.command?.command).toBe("opencode-cli-sidebar.explainAndFix");
    expect(fixAction?.command?.arguments?.[0]).toMatchObject({
      diagnostics: [diagnostic],
    });

    const explainAction = actions.find(
      (action) => action.title === "Explain with OpenCode",
    );
    expect(explainAction?.command?.command).toBe(
      "opencode-cli-sidebar.explainWithOpenCode",
    );
    expect(explainAction?.command?.arguments?.[0]).toMatchObject({
      diagnostics: [diagnostic],
    });

    const fixAllAction = actions.find(
      (action) => action.title === "Fix all violations in OpenCode",
    );
    expect(fixAllAction?.command?.arguments?.[0]).toMatchObject({
      diagnostics: [otherDiagnostic, diagnostic],
    });
  });

  it("command handler formats and sends prompt", async () => {
    const diagnostic = makeDiagnostic(vscode.DiagnosticSeverity.Error, "error");
    const document = makeDocument();

    const contextManager = {
      getDiagnostics: vi.fn(() => [diagnostic]),
    };
    const sendPrompt = vi.fn(async () => {});

    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    provider.registerCommand();

    const registerCalls = vi.mocked(vscode.commands.registerCommand).mock.calls;
    const explainAndFixRegistration = registerCalls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainAndFix",
    );

    expect(explainAndFixRegistration).toBeDefined();

    const handler = explainAndFixRegistration?.[1] as (
      args: unknown,
    ) => Promise<void>;

    await handler({
      diagnostics: [diagnostic],
      documentUri: document.uri.path,
    });

    expect(sendPrompt).toHaveBeenCalledTimes(1);
    expect(sendPrompt).toHaveBeenCalledWith(
      expect.stringContaining("FORMATTED_PRIMARY"),
    );
  });

  it("explain command sends the selected text with the simple prompt", async () => {
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      { getDiagnostics: vi.fn(() => []) } as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registration = vi.mocked(vscode.commands.registerCommand).mock.calls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainWithOpenCode",
    );
    const handler = registration?.[1] as (
      args: { text: string },
    ) => Promise<void>;

    await handler({ text: "export const value = 1;" });

    expect(sendPrompt).toHaveBeenCalledWith(
      "Explain:\nexport const value = 1;",
    );
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining("Sent explanation request"),
    );
  });

  it("explains violation context without requiring a text selection", async () => {
    const diagnostic = makeDiagnostic(vscode.DiagnosticSeverity.Error, "error");
    const document = makeDocument();
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      { getDiagnostics: vi.fn(() => []) } as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registration = vi.mocked(vscode.commands.registerCommand).mock.calls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainWithOpenCode",
    );
    const handler = registration?.[1] as (
      args: { diagnostics: vscode.Diagnostic[]; documentUri: string },
    ) => Promise<void>;

    await handler({
      diagnostics: [diagnostic],
      documentUri: document.uri.path,
    });

    expect(sendPrompt).toHaveBeenCalledWith("Explain:\nFORMATTED_PRIMARY");
  });

  it("does not send an explain prompt when nothing is selected", async () => {
    const sendPrompt = vi.fn(async () => {});
    const provider = new OpenCodeCodeActionProvider(
      { getDiagnostics: vi.fn(() => []) } as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registration = vi.mocked(vscode.commands.registerCommand).mock.calls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainWithOpenCode",
    );
    const handler = registration?.[1] as () => Promise<void>;

    await handler();

    expect(sendPrompt).not.toHaveBeenCalled();
    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining("Could not read the selected text"),
    );
  });

  it("command handler safely ignores invalid arguments", async () => {
    const contextManager = {
      getDiagnostics: vi.fn(() => []),
    };
    const sendPrompt = vi.fn(async () => {});

    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registerCalls = vi.mocked(vscode.commands.registerCommand).mock.calls;
    const explainAndFixRegistration = registerCalls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainAndFix",
    );
    const handler = explainAndFixRegistration?.[1] as () => Promise<void>;

    await handler();

    expect(sendPrompt).not.toHaveBeenCalled();
  });

  it("command handler shows error when appendPrompt fails", async () => {
    const diagnostic = makeDiagnostic(vscode.DiagnosticSeverity.Error, "error");
    const document = makeDocument();
    const contextManager = {
      getDiagnostics: vi.fn(() => [diagnostic]),
    };
    const sendPrompt = vi.fn(async () => {
      throw new Error("network fail");
    });

    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registerCalls = vi.mocked(vscode.commands.registerCommand).mock.calls;
    const explainAndFixRegistration = registerCalls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainAndFix",
    );
    const handler = explainAndFixRegistration?.[1] as (
      args: unknown,
    ) => Promise<void>;

    await handler({
      diagnostics: [diagnostic],
      documentUri: document.uri.path,
    });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining("Failed to send diagnostic prompt"),
    );
  });

  it("command handler stringifies non-Error failures", async () => {
    const diagnostic = makeDiagnostic(vscode.DiagnosticSeverity.Error, "error");
    const document = makeDocument();
    const contextManager = {
      getDiagnostics: vi.fn(() => [diagnostic]),
    };
    const sendPrompt = vi.fn(async () => {
      throw "network offline";
    });

    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registerCalls = vi.mocked(vscode.commands.registerCommand).mock.calls;
    const explainAndFixRegistration = registerCalls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainAndFix",
    );
    const handler = explainAndFixRegistration?.[1] as (
      args: unknown,
    ) => Promise<void>;

    await handler({
      diagnostics: [diagnostic],
      documentUri: document.uri.path,
    });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      "Failed to send diagnostic prompt: network offline",
    );
  });

  it("integrates with PromptFormatter", async () => {
    const targetDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Error,
      "target",
    );
    const relatedDiagnostic = makeDiagnostic(
      vscode.DiagnosticSeverity.Warning,
      "related",
    );
    const document = makeDocument();

    const contextManager = {
      getDiagnostics: vi.fn(() => [targetDiagnostic, relatedDiagnostic]),
    };
    const sendPrompt = vi.fn(async () => {});

    const provider = new OpenCodeCodeActionProvider(
      contextManager as any,
      sendPrompt,
    );

    provider.registerCommand();
    const registerCalls = vi.mocked(vscode.commands.registerCommand).mock.calls;
    const explainAndFixRegistration = registerCalls.find(
      (call) => call[0] === "opencode-cli-sidebar.explainAndFix",
    );

    const handler = explainAndFixRegistration?.[1] as (
      args: unknown,
    ) => Promise<void>;

    await handler({
      diagnostics: [targetDiagnostic, relatedDiagnostic],
      documentUri: document.uri.path,
    });

    expect(promptFormatterMocks.formatDiagnostic).not.toHaveBeenCalled();
    expect(promptFormatterMocks.formatDiagnostics).toHaveBeenCalledWith(
      [targetDiagnostic, relatedDiagnostic],
      expect.objectContaining({ path: document.uri.path }),
      500,
    );
    expect(sendPrompt).toHaveBeenCalledWith(
      expect.stringContaining("FORMATTED_CONTEXT"),
    );
  });
});

