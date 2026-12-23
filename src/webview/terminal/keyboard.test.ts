import { describe, expect, it, vi } from "vitest";
import { createKeyboardHandler } from "./keyboard";

describe("terminal keyboard handler", () => {
  it("lets Alt-modified primary shortcuts reach VS Code keybindings", () => {
    const { handler } = createKeyboardHandler({
      isMac: false,
      sendKeybindingsToShell: true,
    });
    const event = {
      type: "keydown",
      code: "KeyE",
      key: "e",
      ctrlKey: true,
      metaKey: false,
      altKey: true,
      shiftKey: false,
      getModifierState: vi.fn(() => false),
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent;

    expect(handler(event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it("lets Shift-modified primary shortcuts reach VS Code keybindings", () => {
    const { handler } = createKeyboardHandler({
      isMac: false,
      sendKeybindingsToShell: true,
    });
    const event = {
      type: "keydown",
      code: "KeyA",
      key: "A",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: true,
      getModifierState: vi.fn(() => false),
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent;

    expect(handler(event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it("lets Ctrl+Shift+V reach VS Code instead of handling it as terminal paste", () => {
    const requestPaste = vi.fn();
    const { handler } = createKeyboardHandler({
      isMac: false,
      sendKeybindingsToShell: true,
      requestPaste,
    });
    const event = {
      type: "keydown",
      code: "KeyV",
      key: "V",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: true,
      getModifierState: vi.fn(() => false),
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent;

    expect(handler(event)).toBe(false);
    expect(requestPaste).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("lets Ctrl+Shift+C reach VS Code instead of copying terminal selection", () => {
    const copySelection = vi.fn();
    const { handler } = createKeyboardHandler({
      isMac: false,
      sendKeybindingsToShell: true,
      hasSelection: () => true,
      copySelection,
    });
    const event = {
      type: "keydown",
      code: "KeyC",
      key: "C",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: true,
      getModifierState: vi.fn(() => false),
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent;

    expect(handler(event)).toBe(false);
    expect(copySelection).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("keeps AltGraph input routed to the terminal", () => {
    const { handler } = createKeyboardHandler({
      isMac: false,
      sendKeybindingsToShell: true,
    });
    const event = {
      type: "keydown",
      code: "KeyE",
      key: "€",
      ctrlKey: true,
      metaKey: false,
      altKey: true,
      shiftKey: false,
      getModifierState: vi.fn((key: string) => key === "AltGraph"),
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent;

    expect(handler(event)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });
});
