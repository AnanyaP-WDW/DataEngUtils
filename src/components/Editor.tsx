import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import type { ResolvedThemeMode } from "../lib/settings";

export type EditorLanguage = "sql" | "json" | "yaml" | "plain";

interface EditorProps {
  value: string;
  onChange?: (value: string) => void;
  language?: EditorLanguage;
  theme: ResolvedThemeMode;
  readOnly?: boolean;
  placeholderText?: string;
  className?: string;
  ariaLabel?: string;
}

function languageExtension(language: EditorLanguage) {
  switch (language) {
    case "sql":
      return sql();
    case "json":
      return json();
    case "yaml":
      return yaml();
    default:
      return [];
  }
}

function nativeEditorTheme(theme: ResolvedThemeMode) {
  return EditorView.theme(
    {
      "&": {
        height: "100%",
        backgroundColor: "var(--bg-panel)",
        color: "var(--text-primary)",
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-scroller": {
        fontFamily: "var(--font-mono)",
        fontSize: "13px",
        lineHeight: "1.5",
      },
      ".cm-content": {
        caretColor: "var(--editor-caret)",
        padding: "12px 14px",
      },
      ".cm-line": {
        padding: "0 2px",
      },
      ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
        backgroundColor: "var(--editor-selection)",
      },
      ".cm-activeLine": {
        backgroundColor: "var(--editor-line-active)",
      },
      ".cm-gutters": {
        backgroundColor: "var(--bg-panel)",
        color: "var(--text-muted)",
        borderRight: "1px solid var(--border)",
      },
      ".cm-lineNumbers .cm-gutterElement": {
        padding: "0 10px 0 12px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "var(--editor-line-active)",
        color: "var(--text-secondary)",
      },
      ".cm-placeholder": {
        color: "var(--text-muted)",
      },
    },
    { dark: theme === "dark" },
  );
}

export function Editor({
  value,
  onChange,
  language = "plain",
  theme,
  readOnly = false,
  placeholderText,
  className = "",
  ariaLabel,
}: EditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!hostRef.current) return;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChangeRef.current?.(update.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        languageExtension(language),
        nativeEditorTheme(theme),
        EditorView.contentAttributes.of({
          ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
          // Tabbable content also makes the editor's scroll region accessible.
          tabindex: "0",
        }),
        readOnly ? EditorView.editable.of(false) : [],
        placeholderText ? placeholder(placeholderText) : [],
        updateListener,
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // value is synced in the effect below; omit here to avoid remounting on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ariaLabel, language, placeholderText, readOnly, theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className={`h-full min-h-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] ${className}`}
    />
  );
}
