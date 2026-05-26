import { ASTNode, ExecutionTrace } from "./types";

export class CodeGenerator {
  private ast: ASTNode | null;
  private environment: Map<string, any> = new Map();
  private output: string[] = [];
  public traces: ExecutionTrace[] = [];

  constructor(ast: ASTNode | null) {
    this.ast = ast;
  }

  public execute(): { output: string, traces: ExecutionTrace[] } {
    if (!this.ast || this.ast.type !== "Program") return { output: "", traces: [] };
    
    // Initial state
    this.recordTrace(1);

    try {
      this.executeBlock(this.ast.body);
    } catch (e: any) {
      this.output.push(`Runtime Error: ${e.message}`);
      this.recordTrace(this.ast.line); // record error state
    }

    return { output: this.output.join("\n"), traces: this.traces };
  }
  
  private recordTrace(line: number) {
     const envObject: Record<string, any> = {};
     this.environment.forEach((value, key) => {
        envObject[key] = value;
     });
     
     this.traces.push({
         line,
         environment: envObject,
         output: [...this.output] // snapshot array
     });
  }

  private executeBlock(statements: ASTNode[]) {
      for (const stmt of statements) {
          this.executeStatement(stmt);
      }
  }

  private executeStatement(node: ASTNode) {
    if (node.type === "VariableDeclaration") {
      let value = null;
      if (node.initializer) {
         value = this.evaluateExpression(node.initializer);
      }
      if (value === null) {
         if (node.varType === "int") value = 0;
         else if (node.varType === "string") value = "";
         else if (node.varType === "bool") value = false;
      }
      this.environment.set(node.name, value);
      this.recordTrace(node.line);
    } else if (node.type === "ExpressionStatement") {
       this.evaluateExpression(node.expression);
       this.recordTrace(node.line);
    } else if (node.type === "PrintStatement") {
       const value = this.evaluateExpression(node.expression);
       this.output.push(String(value));
       this.recordTrace(node.line);
    } else if (node.type === "IfStatement") {
       this.recordTrace(node.line);
       const condition = this.evaluateExpression(node.condition);
       if (condition) {
           this.executeBlock(node.consequent);
       } else if (node.alternate) {
           this.executeBlock(node.alternate);
       }
    }
  }

  private evaluateExpression(node: ASTNode): any {
    if (node.type === "Literal") {
      return node.value;
    }
    if (node.type === "Identifier") {
      if (!this.environment.has(node.value)) {
          throw new Error(`Variable ${node.value} not initialized`);
      }
      return this.environment.get(node.value);
    }
    if (node.type === "AssignmentExpression") {
      const value = this.evaluateExpression(node.value);
      this.environment.set(node.name, value);
      return value;
    }
    if (node.type === "BinaryExpression") {
      const left = this.evaluateExpression(node.left);
      const right = this.evaluateExpression(node.right);
      
      switch (node.operator) {
        case "+": return left + right;
        case "-": return left - right;
        case "*": return left * right;
        case "/": return Math.floor(left / right);
        case ">": return left > right;
        case "<": return left < right;
        case ">=": return left >= right;
        case "<=": return left <= right;
        case "==": return left === right;
        case "!=": return left !== right;
        default: throw new Error("Unknown operator " + node.operator);
      }
    }
    return null;
  }
}
