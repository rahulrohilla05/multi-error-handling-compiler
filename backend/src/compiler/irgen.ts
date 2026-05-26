import { ASTNode } from "./types";

export class IRGenerator {
  private ast: ASTNode;
  private instructions: string[] = [];
  private tempVarCounter: number = 0;
  private labelCounter: number = 0;

  constructor(ast: ASTNode) {
    this.ast = ast;
  }

  public generate(): string {
    if (this.ast.type !== "Program") return "";
    
    this.instructions.push("; --- START OF IR CODE ---");
    this.visitBlock(this.ast.body);
    this.instructions.push("HALT");
    return this.instructions.join("\n");
  }

  private visitBlock(statements: ASTNode[]) {
    for (const stmt of statements) {
      this.visitStatement(stmt);
    }
  }

  private visitStatement(node: ASTNode) {
    if (node.type === "VariableDeclaration") {
      if (node.initializer) {
        const valSpace = this.visitExpression(node.initializer);
        this.emit(`STORE ${valSpace} -> ${node.name}`);
      } else {
        this.emit(`ALLOC ${node.name}`);
      }
    } else if (node.type === "ExpressionStatement") {
      this.visitExpression(node.expression);
    } else if (node.type === "PrintStatement") {
      const val = this.visitExpression(node.expression);
      this.emit(`PRINT ${val}`);
    } else if (node.type === "IfStatement") {
       const cond = this.visitExpression(node.condition);
       const endLabel = this.newLabel("END_IF");
       const elseLabel = node.alternate && node.alternate.length > 0 ? this.newLabel("ELSE") : endLabel;

       this.emit(`JMP_IF_FALSE ${cond} ${elseLabel}`);
       this.visitBlock(node.consequent);
       
       if (elseLabel !== endLabel) {
         this.emit(`JMP ${endLabel}`);
         this.emit(`${elseLabel}:`);
         this.visitBlock(node.alternate);
       }
       
       this.emit(`${endLabel}:`);
    }
  }

  private visitExpression(node: ASTNode): string {
    if (node.type === "Literal") {
      return String(node.raw || node.value);
    }
    if (node.type === "Identifier") {
      return node.value;
    }
    if (node.type === "AssignmentExpression") {
      const val = this.visitExpression(node.value);
      this.emit(`STORE ${val} -> ${node.name}`);
      return node.name;
    }
    if (node.type === "BinaryExpression") {
      const left = this.visitExpression(node.left);
      const right = this.visitExpression(node.right);
      const temp = this.newTemp();
      
      let op = "OP";
      switch(node.operator) {
        case "+": op = "ADD"; break;
        case "-": op = "SUB"; break;
        case "*": op = "MUL"; break;
        case "/": op = "DIV"; break;
        case ">": op = "GT"; break;
        case "<": op = "LT"; break;
        case "==": op = "EQ"; break;
        case "!=": op = "NEQ"; break;
      }
      
      this.emit(`${op} ${left}, ${right} -> ${temp}`);
      return temp;
    }
    return "UNKNOWN_EXPR";
  }

  private newTemp(): string {
    return `t${this.tempVarCounter++}`;
  }

  private newLabel(prefix: string): string {
    return `L_${prefix}_${this.labelCounter++}`;
  }

  private emit(instruction: string) {
    this.instructions.push(instruction);
  }
}
