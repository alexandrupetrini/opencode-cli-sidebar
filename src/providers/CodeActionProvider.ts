import * as vscode from "vscode";
import { l10n } from "../i18n";
import { ContextManager } from "../services/ContextManager";
import { formatDiagnostic, formatDiagnostics } from "../utils/PromptFormatter";

type SeverityName = "error" | "warning" | "information" | "hint";

interface ExplainAndFixCommandArgs {
  diagnostics: vscode.Diagnostic[];
  documentUri: string;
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
    return vscode.commands.registerCommand(
      "opencode-cli-sidebar.explainAndFix",
      async (args?: ExplainAndFixCommandArgs) => {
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
          const prompt = this.buildPrompt(args.diagnostics, document);
          await this.sendPrompt(prompt);
          vscode.window.showInformationMessage(
            l10n.t("Sent fix request to OpenCode"),
          );
        } catch (error) {
          vscode.window.showErrorMessage(
            l10n.t("Failed to send diagnostic prompt: {error}", { error: error instanceof Error ? error.message : String(error) }),
          );
        }
      },
    );
  }

  public provideCodeActions(
    document: vscode.TextDocument,
    _range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
    token: vscode.CancellationToken,
  ): vscode.CodeAction[] {
    if (token.isCancellationRequested || context.diagnostics.length === 0) {
      return [];
    }

    const allowedSeverities = this.getConfiguredSeverities();
    const diagnostics = context.diagnostics.filter((diagnostic) =>
      allowedSeverities.has(diagnostic.severity),
    );

    if (diagnostics.length === 0) {
      return [];
    }

    const actions = diagnostics.map((diagnostic) =>
      this.createFixAction(diagnostic, document),
    );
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

  private createFixAction(
    diagnostic: vscode.Diagnostic,
    document: vscode.TextDocument,
  ): vscode.CodeAction {
    return this.createAction(
      l10n.t("Fix this violation in OpenCode"),
      [diagnostic],
      document,
      true,
    );
  }

  private createFixAllAction(
    diagnostics: vscode.Diagnostic[],
    document: vscode.TextDocument,
  ): vscode.CodeAction {
    return this.createAction(
      l10n.t("Fix all violations in OpenCode"),
      diagnostics,
      document,
    );
  }

  private createAction(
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
        command: "opencode-cli-sidebar.explainAndFix",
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
}

