import * as vscode from "vscode";
import { l10n } from "../i18n";
import { ContextManager } from "../services/ContextManager";
import { formatDiagnostic, formatDiagnostics } from "../utils/PromptFormatter";

type SeverityName = "error" | "warning" | "information" | "hint";

interface ExplainAndFixCommandArgs {
  diagnostics: vscode.Diagnostic[];
  documentUri: string;
}

interface ExplainSelectionCommandArgs {
  text: string;
}

const SEVERITY_MAP: Record<SeverityName, vscode.DiagnosticSeverity> = {
  error: vscode.DiagnosticSeverity.Error,
  warning: vscode.DiagnosticSeverity.Warning,
  information: vscode.DiagnosticSeverity.Information,
  hint: vscode.DiagnosticSeverity.Hint,
};

export class OpenCodeCodeActionProvider implements vscode.CodeActionProvider {
  public static readonly providedCodeActionKinds = [
    vscode.CodeActionKind.QuickFix,
  ];

  constructor(
    private contextManager: ContextManager,
    private readonly sendPrompt: (prompt: string) => Promise<void>,
  ) {}

  public registerCommand(): vscode.Disposable {
    const explainAndFix = vscode.commands.registerCommand(
      "opencode-cli-sidebar.explainAndFix",
      async (args?: ExplainAndFixCommandArgs) => {
        await this.runDiagnosticCommand(
          args,
          (diagnostics, document) => this.buildPrompt(diagnostics, document),
          l10n.t("Sent fix request to OpenCode"),
        );
      },
    );

    const explainWithOpenCode = vscode.commands.registerCommand(
      "opencode-cli-sidebar.explainWithOpenCode",
      async (args?: ExplainSelectionCommandArgs | ExplainAndFixCommandArgs) => {
        if (args && "diagnostics" in args) {
          await this.runDiagnosticCommand(
            args,
            (diagnostics, document) =>
              this.buildExplainPrompt(diagnostics, document),
            l10n.t("Sent explanation request to OpenCode"),
          );
          return;
        }

        const selectedText = args?.text ?? this.getActiveSelectionText();
        if (!selectedText.trim()) {
          vscode.window.showWarningMessage(
            l10n.t("Could not read the selected text."),
          );
          return;
        }

        try {
          await this.sendPrompt(`Explain:\n${selectedText}`);
          vscode.window.showInformationMessage(
            l10n.t("Sent explanation request to OpenCode"),
          );
        } catch (error) {
          vscode.window.showErrorMessage(
            l10n.t("Failed to send explanation prompt: {error}", {
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        }
      },
    );

    return vscode.Disposable.from(explainAndFix, explainWithOpenCode);
  }

  private getActiveSelectionText(): string {
    const editor = vscode.window.activeTextEditor;
    return editor && !editor.selection.isEmpty
      ? editor.document.getText(editor.selection)
      : "";
  }

  private async runDiagnosticCommand(
    args: ExplainAndFixCommandArgs | undefined,
    buildPrompt: (
      diagnostics: vscode.Diagnostic[],
      document: vscode.TextDocument,
    ) => string,
    successMessage: string,
  ): Promise<void> {
    if (!args?.diagnostics?.length || !args.documentUri) {
      vscode.window.showWarningMessage(
        l10n.t("Could not read the selected violation context."),
      );
      return;
    }

    try {
      const document = await vscode.workspace.openTextDocument(
        vscode.Uri.parse(args.documentUri),
      );
      const prompt = buildPrompt(args.diagnostics, document);
      await this.sendPrompt(prompt);
      vscode.window.showInformationMessage(l10n.t(successMessage));
    } catch (error) {
      vscode.window.showErrorMessage(
        l10n.t("Failed to send diagnostic prompt: {error}", {
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }

  public provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
    token: vscode.CancellationToken,
  ): vscode.CodeAction[] {
    if (token.isCancellationRequested) {
      return [];
    }

    const selectedText = document.getText(range);
    const allowedSeverities = this.getConfiguredSeverities();
    const diagnostics = context.diagnostics.filter((diagnostic) =>
      allowedSeverities.has(diagnostic.severity),
    );
    const actions: vscode.CodeAction[] = [];

    if (diagnostics.length === 0) {
      if (selectedText.trim()) {
        actions.push(this.createSelectionExplainAction(selectedText));
      }
      return actions;
    }

    for (const diagnostic of diagnostics) {
      actions.push(this.createFixAction(diagnostic, document));
      actions.push(this.createDiagnosticExplainAction(diagnostic, document));
    }

    const allDiagnostics = [
      ...new Set([
        ...vscode.languages.getDiagnostics(document.uri),
        ...this.contextManager.getDiagnostics(document.uri),
        ...diagnostics,
      ]),
    ].filter((diagnostic) => allowedSeverities.has(diagnostic.severity));

    actions.push(this.createFixAllAction(allDiagnostics, document));
    return actions;
  }

  private createSelectionExplainAction(text: string): vscode.CodeAction {
    const title = l10n.t("Explain with OpenCode");
    return {
      title,
      kind: vscode.CodeActionKind.QuickFix,
      command: {
        title,
        command: "opencode-cli-sidebar.explainWithOpenCode",
        arguments: [{ text }],
      },
    } as vscode.CodeAction;
  }

  private createFixAction(
    diagnostic: vscode.Diagnostic,
    document: vscode.TextDocument,
  ): vscode.CodeAction {
    return this.createAction(
      "opencode-cli-sidebar.explainAndFix",
      l10n.t("Fix this violation in OpenCode"),
      [diagnostic],
      document,
      true,
    );
  }

  private createDiagnosticExplainAction(
    diagnostic: vscode.Diagnostic,
    document: vscode.TextDocument,
  ): vscode.CodeAction {
    return this.createAction(
      "opencode-cli-sidebar.explainWithOpenCode",
      l10n.t("Explain with OpenCode"),
      [diagnostic],
      document,
    );
  }

  private createFixAllAction(
    diagnostics: vscode.Diagnostic[],
    document: vscode.TextDocument,
  ): vscode.CodeAction {
    return this.createAction(
      "opencode-cli-sidebar.explainAndFix",
      l10n.t("Fix all violations in OpenCode"),
      diagnostics,
      document,
    );
  }

  private createAction(
    commandId: string,
    title: string,
    diagnostics: vscode.Diagnostic[],
    document: vscode.TextDocument,
    isPreferred = false,
  ): vscode.CodeAction {
    return {
      title,
      kind: vscode.CodeActionKind.QuickFix,
      diagnostics,
      isPreferred,
      command: {
        title,
        command: commandId,
        arguments: [{ diagnostics, documentUri: document.uri.toString() }],
      },
    } as vscode.CodeAction;
  }

  private getConfiguredSeverities(): Set<vscode.DiagnosticSeverity> {
    const config = vscode.workspace.getConfiguration("opencode-cli-sidebar");
    const severities = config.get<SeverityName[]>("codeActionSeverities", [
      "error",
      "warning",
    ]);

    return new Set(
      severities
        .map((severity) => SEVERITY_MAP[severity])
        .filter(
          (severity): severity is vscode.DiagnosticSeverity =>
            severity !== undefined,
        ),
    );
  }

  private buildPrompt(
    diagnostics: vscode.Diagnostic[],
    document: vscode.TextDocument,
  ): string {
    const config = vscode.workspace.getConfiguration("opencode-cli-sidebar");
    const maxDiagnosticLength = config.get<number>("maxDiagnosticLength", 500);
    const formattedDiagnostics =
      diagnostics.length === 1
        ? formatDiagnostic(diagnostics[0], document.uri, maxDiagnosticLength)
        : formatDiagnostics(diagnostics, document.uri, maxDiagnosticLength);
    const instruction =
      diagnostics.length === 1
        ? l10n.t(
            "Explain this violation and provide a concrete fix with code changes.",
          )
        : l10n.t("Fix all listed violations with code changes.");

    return `${instruction}\n\n${formattedDiagnostics}`;
  }

  private buildExplainPrompt(
    diagnostics: vscode.Diagnostic[],
    document: vscode.TextDocument,
  ): string {
    const config = vscode.workspace.getConfiguration("opencode-cli-sidebar");
    const maxDiagnosticLength = config.get<number>("maxDiagnosticLength", 500);
    const formattedDiagnostics =
      diagnostics.length === 1
        ? formatDiagnostic(diagnostics[0], document.uri, maxDiagnosticLength)
        : formatDiagnostics(diagnostics, document.uri, maxDiagnosticLength);
    return `Explain:\n${formattedDiagnostics}`;
  }
}

