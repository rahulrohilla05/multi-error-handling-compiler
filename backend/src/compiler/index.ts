import { Lexer } from "./lexer";
import { Parser } from "./parser";
import { SemanticAnalyzer } from "./semantic";
import { CodeGenerator } from "./codegen";
import { Linter } from "./linter";
import { IRGenerator } from "./irgen";
import { CompilerResult, ExecutionTrace } from "./types";

export function compileCode(source: string): CompilerResult {
  // Phase 1: Lexical
  const lexer = new Lexer(source);
  const { tokens, errors: lexicalErrors } = lexer.tokenize();

  // Phase 2: Syntax
  const parser = new Parser(tokens);
  const { ast, errors: syntaxErrors } = parser.parse();

  // Phase 3: Semantic
  let semanticErrors: import("./types").CompilerError[] = [];
  if (ast) {
    const semanticAnalyzer = new SemanticAnalyzer(ast);
    semanticErrors = semanticAnalyzer.analyze();
  }

  const allErrors = [...lexicalErrors, ...syntaxErrors, ...semanticErrors];
  const success = allErrors.length === 0;

  // Extension Phases
  let smells: import("./types").CompilerError[] = [];
  let irCode = "";
  let output: string | null = null;
  let traces: ExecutionTrace[] = [];

  if (ast) {
    // Phase: Linting (Code Smells)
    const linter = new Linter(ast);
    smells = linter.lint();
    
    // Phase: IR Generation
    if (success) {
      const irgen = new IRGenerator(ast);
      irCode = irgen.generate();
    }
  }

  // Phase: Code Generation / Time-Travel Simulation
  if (success && ast) {
      const codegen = new CodeGenerator(ast);
      const exeResult = codegen.execute();
      output = exeResult.output;
      traces = exeResult.traces;
  }

  return {
    tokens,
    ast,
    output,
    errors: allErrors,
    success,
    smells,
    irCode,
    traces
  };
}
