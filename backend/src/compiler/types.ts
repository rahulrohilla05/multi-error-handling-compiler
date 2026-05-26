export enum TokenType {
  Keyword = "Keyword",
  Identifier = "Identifier",
  Number = "Number",
  String = "String",
  Operator = "Operator",
  Punctuation = "Punctuation",
  EOF = "EOF",
}

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

export enum Phase {
  Lexical = "Lexical",
  Syntax = "Syntax",
  Semantic = "Semantic",
  Linter = "Linter",
  CodeGen = "CodeGen",
}

export interface CompilerError {
  phase: Phase;
  message: string;
  line: number;
  column: number;
  suggestion?: string;
  length?: number;
  isWarning?: boolean;
}

export interface ExecutionTrace {
  line: number;
  environment: Record<string, string | number | boolean | null>;
  output: string[];
}

export interface ASTNode {
  type: string;
  line: number;
  column: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface CompilerResult {
  tokens: Token[];
  ast: ASTNode | null;
  output: string | null;
  errors: CompilerError[];
  success: boolean;
  smells: CompilerError[];
  irCode: string;
  traces: ExecutionTrace[];
}
