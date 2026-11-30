"use client";

import { javascript } from "@codemirror/lang-javascript";
import { syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { useEffect, useRef, useState } from "react";
import type { Language } from "../core/content-schema";
import { MAX_CODE_LENGTH } from "../core/limits";

export default function CodeEditor({
  value,
  language,
  onChange,
  readOnly,
}: {
  value: string;
  language: Language;
  onChange: (value: string) => void;
  readOnly: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  const initialValue = useRef(value);
  const [editability] = useState(() => new Compartment());
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!container.current) return;
    const view = new EditorView({
      doc: initialValue.current,
      parent: container.current,
      extensions: [
        basicSetup,
        syntaxHighlighting(classHighlighter),
        EditorState.transactionFilter.of((transaction) =>
          transaction.newDoc.length > MAX_CODE_LENGTH ? [] : transaction,
        ),
        editability.of([]),
        javascript({ typescript: language === "typescript" }),
        EditorView.contentAttributes.of({
          "aria-label": `${language === "typescript" ? "TypeScript" : "JavaScript"} 程式碼編輯器`,
          spellcheck: "false",
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) change.current(update.state.doc.toString());
        }),
        EditorView.theme({
          "&": {
            fontSize: "14px",
            background: "var(--paper)",
            color: "var(--ink)",
          },
          ".cm-scroller": {
            fontFamily:
              "'Cascadia Code', 'SFMono-Regular', Consolas, monospace",
            overflow: "auto",
            minHeight: "240px",
            maxHeight: "500px",
          },
          ".cm-content": { padding: "18px 0", caretColor: "var(--ink)" },
          ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--ink)" },
          ".cm-activeLine, .cm-activeLineGutter": {
            background: "var(--subtle)",
          },
          "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
            background: "var(--selection)",
          },
          ".cm-selectionMatch, .cm-matchingBracket, .cm-searchMatch": {
            backgroundColor: "var(--selection)",
            color: "var(--ink)",
          },
          ".cm-panels, .cm-tooltip": {
            background: "var(--surface-alt)",
            color: "var(--ink)",
            borderColor: "var(--control-line)",
          },
          ".cm-tooltip-autocomplete ul li[aria-selected]": {
            background: "var(--primary)",
            color: "var(--on-accent)",
          },
          ".tok-keyword, .tok-typeName": {
            color: "light-dark(#6839a5, #d8b6ff)",
          },
          ".tok-string, .tok-string2": { color: "var(--teal)" },
          ".tok-number, .tok-bool, .tok-atom": {
            color: "light-dark(#874219, #f8be8e)",
          },
          ".tok-definition, .tok-variableName2": { color: "var(--blue)" },
          ".tok-comment": { color: "var(--muted)", fontStyle: "italic" },
          ".cm-gutters": {
            background: "var(--surface-alt)",
            color: "var(--muted)",
            border: "none",
            paddingRight: "10px",
          },
          "&.cm-focused": {
            outline: "2px solid var(--blue)",
            outlineOffset: "-2px",
          },
        }),
      ],
    });
    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [language, editability]);
  useEffect(() => {
    editor.current?.dispatch({
      effects: editability.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [editability, readOnly]);
  useEffect(() => {
    const view = editor.current;
    if (view && view.state.doc.toString() !== value)
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
  }, [value]);
  return <div className="code-editor" ref={container} />;
}
