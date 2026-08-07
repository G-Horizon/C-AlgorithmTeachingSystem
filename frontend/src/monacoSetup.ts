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
    { token: "comment", foreground: "8BA6C8", fontStyle: "italic" },
    { token: "keyword", foreground: "7DD3FC" },
    { token: "type", foreground: "C4B5FD" },
    { token: "number", foreground: "FCD34D" },
    { token: "string", foreground: "86EFAC" },
    { token: "operator", foreground: "FDBA74" },
    { token: "delimiter", foreground: "CBD5E1" },
    { token: "identifier", foreground: "F2F6FF" },
  ],
  colors: {
    "editor.background": "#101C31",
    "editor.foreground": "#EAF2FF",
    "editorLineNumber.foreground": "#7891B4",
    "editorLineNumber.activeForeground": "#F8D778",
    "editorGutter.background": "#0D182B",
    "editor.lineHighlightBackground": "#172A49",
    "editor.selectionBackground": "#27466F",
    "editorIndentGuide.background1": "#1C3152",
    "editorIndentGuide.activeBackground1": "#365B89",
    "editorWhitespace.foreground": "#294568",
    "scrollbarSlider.background": "#35557FAA",
    "scrollbarSlider.hoverBackground": "#4D76A8CC",
    "scrollbarSlider.activeBackground": "#668FBEDE",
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
