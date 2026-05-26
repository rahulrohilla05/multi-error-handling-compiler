import { ASTNode, CompilerError, Phase } from "./types";

export class Linter {
  private ast: ASTNode;
  private smells: CompilerError[] = [];
  
  constructor(ast: ASTNode) {
    this.ast = ast;
  }

  public lint(): CompilerError[] {
    if (this.ast.type !== "Program") return this.smells;
    
    // Check dead code (anything after return in blocks, or simple program root check)
    let hasReturned = false;
    for (const stmt of this.ast.body) {
      if (hasReturned) {
        this.addWarning("Dead code detected. This code will never execute because it follows a return/break path.", stmt.line, stmt.column, "Remove unreachable code.");
      }
      if (stmt.type === "ReturnStatement") {
        hasReturned = true;
      }
    }

    // Pass 1: Gather declarations & Pass 2: Check usages
    const declared: Set<string> = new Set();
    const used: Set<string> = new Set();

    this.traverse(this.ast, declared, used);

    declared.forEach((varName) => {
      if (!used.has(varName)) {
        // Find line/col. This is a bit hacky but works for demo 
        // We really should attach line/col to the symbol map
        this.addWarning(`Variable '${varName}' is declared but never read.`, 1, 1, `Remove unused variable '${varName}'.`); 
        // Note: For a robust implementation, we would extract the line/col from the VariableDeclaration node.
      }
    });

    return this.smells;
  }

  private traverse(node: ASTNode, declared: Set<string>, used: Set<string>) {
      if (!node) return;
      
      if (node.type === "VariableDeclaration") {
         declared.add(node.name);
         if (node.initializer) this.traverse(node.initializer, declared, used);
      } else if (node.type === "Identifier") {
         used.add(node.value);
      } else if (node.type === "AssignmentExpression") {
         used.add(node.name); // LHS is a 'usage' logic wise for this simple language
         this.traverse(node.value, declared, used);
      } else if (node.type === "BinaryExpression") {
         this.traverse(node.left, declared, used);
         this.traverse(node.right, declared, used);
      } else if (node.type === "IfStatement") {
         this.traverse(node.condition, declared, used);
         node.consequent.forEach((s: any) => this.traverse(s, declared, used));
         node.alternate?.forEach((s: any) => this.traverse(s, declared, used));
      } else if (node.type === "PrintStatement") {
         this.traverse(node.expression, declared, used);
      } else if (node.type === "ExpressionStatement") {
         this.traverse(node.expression, declared, used);
      } else if (node.type === "Program") {
         node.body.forEach((s: any) => this.traverse(s, declared, used));
      }
  }

  private addWarning(message: string, line: number, column: number, suggestion: string) {
    this.smells.push({
      phase: Phase.Linter,
      message,
      line,
      column,
      suggestion,
      length: 1,
      isWarning: true
    });
  }
}
