import type { ReactNode } from "react";
import type { ResolvedThemeMode } from "./settings";
import type { EditorLanguage } from "../components/Editor";

export interface ToolComponentProps {
  theme: ResolvedThemeMode;
  splitPaneRatio: number;
  onSplitPaneRatioChange: (ratio: number) => void;
  initialInput?: string;
  autoLoadSample?: boolean;
}

export interface ToolErrorInfo {
  message: string;
  line?: number;
  column?: number;
}

export interface ToolShellProps extends ToolComponentProps {
  toolId: string;
  title: string;
  description?: string;
  input: string;
  output: string;
  onInputChange: (value: string) => void;
  onClear?: () => void;
  onRun?: () => void;
  inputLanguage?: EditorLanguage;
  outputLanguage?: EditorLanguage;
  error?: ToolErrorInfo | null;
  options?: ReactNode;
  acceptFiles?: string[];
  showFileDrop?: boolean;
  footer?: ReactNode;
  history?: string[];
}
