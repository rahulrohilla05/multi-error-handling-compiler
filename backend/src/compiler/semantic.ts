import { ASTNode, CompilerError, Phase } from "./types";

export class SemanticAnalyzer {
  private ast: ASTNode | null;
  private errors: CompilerError[] = [];
  private symbolMap: Map<string, string> = new Map(); // Variable Name -> Type

  constructor(ast: ASTNode | null) {
    this.ast = ast;
  }

  public analyze(): CompilerError[] {
    if (!this.ast || this.ast.type !== "Program") return this.errors;

    for (const stmt of this.ast.body) {
      this.visitStatement(stmt);
    }

    return this.errors;
  }

  private visitStatement(node: ASTNode) {
    if (node.type === "VariableDeclaration") {
      this.visitVariableDeclaration(node);
    } else if (node.type === "ExpressionStatement") {
      this.visitExpression(node.expression);
    } else if (node.type === "PrintStatement") {
      this.visitExpression(node.expression);
    } else if (node.type === "IfStatement") {
      this.visitIfStatement(node);
    }
  }

  private visitVariableDeclaration(node: ASTNode) {
    if (this.symbolMap.has(node.name)) {
      this.addError(`Variable '${node.name}' is already declared.`, node.line, node.column, "Rename this variable or remove the second declaration.");
    }

    this.symbolMap.set(node.name, node.varType);

    if (node.initializer) {
      const initType = this.visitExpression(node.initializer);
      if (initType && initType !== "unknown" && initType !== node.varType) {
        this.addError(`Type mismatch: cannot assign type '${initType}' to variable of type '${node.varType}'.`, node.initializer.line, node.initializer.column, `Ensure that the value assigned to '${node.name}' is of type '${node.varType}'.`);
      }
    }
  }

  private visitIfStatement(node: ASTNode) {
    const conditionType = this.visitExpression(node.condition);
    if (conditionType !== "bool" && conditionType !== "unknown") {
      this.addError(`If condition must be a boolean expression, received '${conditionType}'.`, node.condition.line, node.condition.column, "Ensure the condition inside if(...) evaluates to true or false.");
    }

    for (const stmt of node.consequent) {
       this.visitStatement(stmt);
    }

    if (node.alternate) {
      for (const stmt of node.alternate) {
        this.visitStatement(stmt);
      }
    }
  }

  private visitExpression(node: ASTNode): string {
    if (node.type === "Literal") {
      if (typeof node.value === "number") return "int";
      if (typeof node.value === "string") return "string";
      if (typeof node.value === "boolean") return "bool";
    }

    if (node.type === "Identifier") {
      if (!this.symbolMap.has(node.value)) {
        this.addError(`Variable '${node.value}' is not declared.`, node.line, node.column, `Did you mean to declare '${node.value}'? Try: int ${node.value} = ...;`);
        return "unknown"; // Return unknown to cascade gracefully
      }
      return this.symbolMap.get(node.value)!;
    }

    if (node.type === "AssignmentExpression") {
      if (!this.symbolMap.has(node.name)) {
        this.addError(`Cannot assign to undeclared variable '${node.name}'.`, node.line, node.column, `Declare '${node.name}' before assigning to it.`);
      } else {
        const expectedType = this.symbolMap.get(node.name);
        const actualType = this.visitExpression(node.value);
        if (actualType !== "unknown" && expectedType !== actualType) {
           this.addError(`Type mismatch: cannot assign type '${actualType}' to variable of type '${expectedType}'.`, node.value.line, node.value.column, "Make sure the types match.");
        }
      }
      return this.symbolMap.get(node.name) || "unknown";
    }

    if (node.type === "BinaryExpression") {
      const leftType = this.visitExpression(node.left);
      const rightType = this.visitExpression(node.right);

      const operators = ["+", "-", "*", "/"];
      const comparisons = [">", "<", ">=", "<="];
      const equalities = ["==", "!="];

      if (operators.includes(node.operator)) {
        if (leftType !== "int" || rightType !== "int") {
           if (leftType !== "unknown" && rightType !== "unknown") {
              this.addError(`Operator '${node.operator}' cannot be applied to types '${leftType}' and '${rightType}'.`, node.line, node.column, "Both sides of this mathematical operator must be 'int'.");
           }
        }
        return "int";
      }

      if (comparisons.includes(node.operator)) {
        if (leftType !== "int" || rightType !== "int") {
            if (leftType !== "unknown" && rightType !== "unknown") {
               this.addError(`Operator '${node.operator}' cannot be applied to types '${leftType}' and '${rightType}'.`, node.line, node.column, "Both sides of a comparison operator must be 'int'.");
            }
        }
        return "bool";
      }

      if (equalities.includes(node.operator)) {
        if (leftType !== "unknown" && rightType !== "unknown" && leftType !== rightType) {
            this.addError(`Cannot compare unrelated types '${leftType}' and '${rightType}'.`, node.line, node.column, "Ensure both sides of an equality check match or are cast properly.");
        }
        return "bool";
      }
    }

    return "unknown";
  }

  private addError(message: string, line: number, column: number, suggestion: string) {
    this.errors.push({
        phase: Phase.Semantic,
        message,
        line,
        column,
        suggestion,
        length: 1,
    });
  }
}
