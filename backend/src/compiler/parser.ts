import { Token, TokenType, CompilerError, Phase, ASTNode } from "./types";

export class Parser {
  private tokens: Token[];
  private position: number = 0;
  private errors: CompilerError[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  public parse(): { ast: ASTNode | null; errors: CompilerError[] } {
    const body: ASTNode[] = [];

    while (!this.isAtEnd()) {
      try {
        const stmt = this.parseStatement();
        if (stmt) body.push(stmt);
      } catch (e) {
        this.synchronize();
      }
    }

    return {
      ast: { type: "Program", body, line: 1, column: 1 },
      errors: this.errors,
    };
  }

  private parseStatement(): ASTNode | null {
    if (this.match(TokenType.Keyword, "int") || this.match(TokenType.Keyword, "string") || this.match(TokenType.Keyword, "bool")) {
      return this.parseVariableDeclaration();
    }
    if (this.match(TokenType.Keyword, "print")) {
      return this.parsePrintStatement();
    }
    if (this.match(TokenType.Keyword, "if")) {
      return this.parseIfStatement();
    }
    
    return this.parseExpressionStatement();
  }

  private parseVariableDeclaration(): ASTNode {
    const typeToken = this.previous();
    
    const nameToken = this.consume(TokenType.Identifier, "Expected variable name.");
    
    let initializer = null;
    if (this.match(TokenType.Operator, "=")) {
      initializer = this.parseExpression();
    }

    this.consumePunctuation(";", "Expected ';' after variable declaration.");

    return {
      type: "VariableDeclaration",
      varType: typeToken.value,
      name: nameToken?.value || "unknown",
      initializer,
      line: typeToken.line,
      column: typeToken.column,
    };
  }

  private parsePrintStatement(): ASTNode {
    const keyword = this.previous();
    this.consumePunctuation("(", "Expected '(' after 'print'.");
    const expression = this.parseExpression();
    this.consumePunctuation(")", "Expected ')' after print argument.");
    this.consumePunctuation(";", "Expected ';' after print statement.");

    return {
      type: "PrintStatement",
      expression,
      line: keyword.line,
      column: keyword.column,
    };
  }

  private parseIfStatement(): ASTNode {
    const keyword = this.previous();
    this.consumePunctuation("(", "Expected '(' after 'if'.");
    const condition = this.parseExpression();
    this.consumePunctuation(")", "Expected ')' after if condition.");
    
    this.consumePunctuation("{", "Expected '{' before if body.");
    const body: ASTNode[] = [];
    while (!this.check(TokenType.Punctuation, "}") && !this.isAtEnd()) {
      const stmt = this.parseStatement();
      if (stmt) body.push(stmt);
    }
    this.consumePunctuation("}", "Expected '}' after if body.");

    let alternate: ASTNode[] = [];
    if (this.match(TokenType.Keyword, "else")) {
      this.consumePunctuation("{", "Expected '{' before else body.");
      while (!this.check(TokenType.Punctuation, "}") && !this.isAtEnd()) {
        const stmt = this.parseStatement();
        if (stmt) alternate.push(stmt);
      }
      this.consumePunctuation("}", "Expected '}' after else body.");
    }

    return {
      type: "IfStatement",
      condition,
      consequent: body,
      alternate,
      line: keyword.line,
      column: keyword.column,
    };
  }

  private parseExpressionStatement(): ASTNode {
    const expr = this.parseExpression();
    this.consumePunctuation(";", "Expected ';' after expression.");
    return {
      type: "ExpressionStatement",
      expression: expr,
      line: expr.line || 1,
      column: expr.column || 1,
    };
  }

  private parseExpression(): ASTNode {
    return this.parseAssignment();
  }

  private parseAssignment(): ASTNode {
    const expr = this.parseEquality();

    if (this.match(TokenType.Operator, "=")) {
      const equals = this.previous();
      const value = this.parseAssignment();

      if (expr.type === "Identifier") {
        return {
          type: "AssignmentExpression",
          name: expr.value,
          value,
          line: equals.line,
          column: equals.column,
        };
      }

      this.addError("Invalid assignment target.", equals.line, equals.column, "Ensure you are assigning to a variable.");
    }

    return expr;
  }

  private parseEquality(): ASTNode {
    let expr = this.parseComparison();

    while (this.match(TokenType.Operator, "==") || this.match(TokenType.Operator, "!=")) {
      const operator = this.previous();
      const right = this.parseComparison();
      expr = {
        type: "BinaryExpression",
        operator: operator.value,
        left: expr,
        right,
        line: operator.line,
        column: operator.column,
      };
    }

    return expr;
  }

  private parseComparison(): ASTNode {
    let expr = this.parseTerm();

    while (this.match(TokenType.Operator, ">") || this.match(TokenType.Operator, ">=") || this.match(TokenType.Operator, "<") || this.match(TokenType.Operator, "<=")) {
      const operator = this.previous();
      const right = this.parseTerm();
      expr = {
        type: "BinaryExpression",
        operator: operator.value,
        left: expr,
        right,
        line: operator.line,
        column: operator.column,
      };
    }

    return expr;
  }

  private parseTerm(): ASTNode {
    let expr = this.parseFactor();

    while (this.match(TokenType.Operator, "-") || this.match(TokenType.Operator, "+")) {
      const operator = this.previous();
      const right = this.parseFactor();
      expr = {
        type: "BinaryExpression",
        operator: operator.value,
        left: expr,
        right,
        line: operator.line,
        column: operator.column,
      };
    }

    return expr;
  }

  private parseFactor(): ASTNode {
    let expr = this.parsePrimary();

    while (this.match(TokenType.Operator, "/") || this.match(TokenType.Operator, "*")) {
        const operator = this.previous();
        const right = this.parsePrimary();
        expr = {
          type: "BinaryExpression",
          operator: operator.value,
          left: expr,
          right,
          line: operator.line,
          column: operator.column,
        };
    }

    return expr;
  }

  private parsePrimary(): ASTNode {
    if (this.match(TokenType.Keyword, "false")) return { type: "Literal", value: false, raw: "false", line: this.previous().line, column: this.previous().column };
    if (this.match(TokenType.Keyword, "true")) return { type: "Literal", value: true, raw: "true", line: this.previous().line, column: this.previous().column };
    
    if (this.match(TokenType.Number)) {
      return { type: "Literal", value: Number(this.previous().value), raw: this.previous().value, line: this.previous().line, column: this.previous().column };
    }
    
    if (this.match(TokenType.String)) {
      return { type: "Literal", value: this.previous().value, raw: this.previous().value, line: this.previous().line, column: this.previous().column };
    }
    
    if (this.match(TokenType.Identifier)) {
      return { type: "Identifier", value: this.previous().value, line: this.previous().line, column: this.previous().column };
    }

    if (this.match(TokenType.Punctuation, "(")) {
      const expr = this.parseExpression();
      this.consumePunctuation(")", "Expected ')' after expression.");
      return expr;
    }

    const currentToken = this.peek();
    this.addError(`Expected expression, found '${currentToken.value}'`, currentToken.line, currentToken.column, "Check for missing variables, values, or unexpected operators.");
    throw new Error("Parse Error");
  }

  // Helpers
  private match(type: TokenType, value?: string): boolean {
    if (this.check(type, value)) {
      this.advance();
      return true;
    }
    return false;
  }

  private check(type: TokenType, value?: string): boolean {
    if (this.isAtEnd()) return false;
    const current = this.peek();
    if (current.type !== type) return false;
    if (value && current.value !== value) return false;
    return true;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.position++;
    return this.previous();
  }

  private isAtEnd(): boolean {
    return this.peek().type === TokenType.EOF;
  }

  private peek(): Token {
    return this.tokens[this.position];
  }

  private previous(): Token {
    return this.tokens[this.position - 1];
  }

  private consume(type: TokenType, message: string): Token | null {
    if (this.check(type)) return this.advance();
    
    const current = this.peek();
    this.addError(message, current.line, current.column, "Please check the syntax around this line.");
    throw new Error("Parse Error");
  }

  private consumePunctuation(char: string, message: string): Token | null {
      if (this.check(TokenType.Punctuation, char)) return this.advance();
      
      const current = this.previous(); // Usually punctuation is expected AFTER the previous token
      this.addError(message, current.line, current.column + current.value.length, `Suggestion: Did you forget a '${char}'?`);
      throw new Error("Parse Error");
  }

  private addError(message: string, line: number, column: number, suggestion: string) {
    this.errors.push({
      phase: Phase.Syntax,
      message,
      line,
      column,
      suggestion,
      length: 1,
    });
  }

  private synchronize() {
    this.advance();
    while (!this.isAtEnd()) {
      if (this.previous().value === ";") return;
      
      const nextValue = this.peek().value;
      if (["int", "string", "bool", "if", "while", "print", "return"].includes(nextValue)) {
        return;
      }
      this.advance();
    }
  }
}
