import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";

type MonacoWorkerEnvironment = typeof globalThis & {
  MonacoEnvironment?: {
    getWorker: (_moduleId: string, _label: string) => Worker;
  };
};

const globalScope = globalThis as MonacoWorkerEnvironment;

globalScope.MonacoEnvironment = {
  getWorker() {
    return new editorWorker();
  },
};

loader.config({ monaco });

monaco.editor.defineTheme("bubble-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "6F8BB6", fontStyle: "italic" },
    { token: "keyword", foreground: "70C8FF" },
    { token: "type", foreground: "9BB7FF" },
    { token: "number", foreground: "FFD166" },
    { token: "string", foreground: "8FE3CF" },
    { token: "operator", foreground: "FFB86B" },
    { token: "delimiter", foreground: "C7D4EF" },
    { token: "identifier", foreground: "E7EEFF" },
  ],
  colors: {
    "editor.background": "#0E1A33",
    "editor.foreground": "#E7EEFF",
    "editorLineNumber.foreground": "#6F83AA",
    "editorLineNumber.activeForeground": "#FFD166",
    "editorGutter.background": "#0E1A33",
    "editor.lineHighlightBackground": "#182B4B",
    "editor.selectionBackground": "#26436C",
    "editorIndentGuide.background1": "#1A2B49",
    "editorIndentGuide.activeBackground1": "#31527D",
    "editorWhitespace.foreground": "#253A5C",
    "scrollbarSlider.background": "#314A73AA",
    "scrollbarSlider.hoverBackground": "#446496CC",
    "scrollbarSlider.activeBackground": "#5A7EB4DD",
  },
});

monaco.editor.defineTheme("bubble-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "comment", foreground: "7083A4", fontStyle: "italic" },
    { token: "keyword", foreground: "1358B4" },
    { token: "type", foreground: "245EBA" },
    { token: "number", foreground: "996000" },
    { token: "string", foreground: "087A67" },
    { token: "operator", foreground: "9E5500" },
    { token: "delimiter", foreground: "3E4A62" },
    { token: "identifier", foreground: "17233F" },
  ],
  colors: {
    "editor.background": "#F8FAFF",
    "editor.foreground": "#17233F",
    "editorLineNumber.foreground": "#8390A8",
    "editorLineNumber.activeForeground": "#996000",
    "editorGutter.background": "#F8FAFF",
    "editor.lineHighlightBackground": "#FFF4BF",
    "editor.selectionBackground": "#DCE8FA",
    "editorIndentGuide.background1": "#E2E8F5",
    "editorIndentGuide.activeBackground1": "#B6C8E3",
    "editorWhitespace.foreground": "#D5DEED",
    "scrollbarSlider.background": "#AABAD2AA",
    "scrollbarSlider.hoverBackground": "#8FA5C5CC",
    "scrollbarSlider.activeBackground": "#718CB5DD",
  },
});
