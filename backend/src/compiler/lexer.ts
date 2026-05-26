import { Token, TokenType, CompilerError, Phase } from "./types";

export class Lexer {
  private input: string;
  private position: number = 0;
  private line: number = 1;
  private column: number = 1;
  private errors: CompilerError[] = [];

  constructor(input: string) {
    this.input = input;
  }

  public tokenize(): { tokens: Token[]; errors: CompilerError[] } {
    const tokens: Token[] = [];
    while (this.position < this.input.length) {
      const char = this.currentChar();

      if (this.isWhitespace(char)) {
        this.advance();
        continue;
      }

      if (this.isAlpha(char)) {
        tokens.push(this.readIdentifierOrKeyword());
        continue;
      }

      if (this.isDigit(char)) {
        tokens.push(this.readNumber());
        continue;
      }

      if (char === '"') {
        const strToken = this.readString();
        if (strToken) tokens.push(strToken);
        continue;
      }

      if (this.isOperatorChar(char)) {
        tokens.push(this.readOperator());
        continue;
      }

      if (this.isPunctuationChar(char)) {
        tokens.push({
          type: TokenType.Punctuation,
          value: char,
          line: this.line,
          column: this.column,
        });
        this.advance();
        continue;
      }

      // Unrecognized character
      this.errors.push({
        phase: Phase.Lexical,
        message: `Unexpected character: '${char}'`,
        line: this.line,
        column: this.column,
        suggestion: "Remove this character or check for a typo.",
        length: 1,
      });
      this.advance();
    }

    tokens.push({
      type: TokenType.EOF,
      value: "EOF",
      line: this.line,
      column: this.column,
    });

    return { tokens, errors: this.errors };
  }

  private currentChar(): string {
    return this.input[this.position];
  }

  private peek(): string {
    return this.position + 1 < this.input.length ? this.input[this.position + 1] : "";
  }

  private advance(): string {
    const char = this.input[this.position];
    this.position++;
    if (char === "\n") {
      this.line++;
      this.column = 1;
    } else {
      this.column++;
    }
    return char;
  }

  private isWhitespace(char: string): boolean {
    return char === " " || char === "\r" || char === "\n" || char === "\t";
  }

  private isAlpha(char: string): boolean {
    return /[a-zA-Z_]/.test(char);
  }

  private isDigit(char: string): boolean {
    return /[0-9]/.test(char);
  }

  private isOperatorChar(char: string): boolean {
    return /[+\-*/=><!]/.test(char);
  }

  private isPunctuationChar(char: string): boolean {
    return /[(){}\[\];,.]/.test(char);
  }

  private readIdentifierOrKeyword(): Token {
    const startColumn = this.column;
    let value = "";
    while (this.position < this.input.length && (this.isAlpha(this.currentChar()) || this.isDigit(this.currentChar()))) {
      value += this.advance();
    }

    const keywords = ["int", "string", "if", "else", "while", "return", "print", "true", "false", "bool"];
    const type = keywords.includes(value) ? TokenType.Keyword : TokenType.Identifier;

    return { type, value, line: this.line, column: startColumn };
  }

  private readNumber(): Token {
    const startColumn = this.column;
    let value = "";
    while (this.position < this.input.length && this.isDigit(this.currentChar())) {
      value += this.advance();
    }

    // Checking if someone accidentally added a letter to a number
    if (this.position < this.input.length && this.isAlpha(this.currentChar())) {
      this.errors.push({
        phase: Phase.Lexical,
        message: `Invalid number format starting with '${value}${this.currentChar()}'`,
        line: this.line,
        column: startColumn,
        suggestion: "Separate numbers and letters with a space or valid operator.",
        length: value.length + 1,
      });
      while (this.position < this.input.length && (this.isAlpha(this.currentChar()) || this.isDigit(this.currentChar()))) {
        this.advance();
      }
      return { type: TokenType.Number, value: "0", line: this.line, column: startColumn };
    }

    return { type: TokenType.Number, value, line: this.line, column: startColumn };
  }

  private readString(): Token | null {
    const startColumn = this.column;
    let value = "";
    this.advance(); // consume opening quote

    while (this.position < this.input.length && this.currentChar() !== '"' && this.currentChar() !== '\n') {
      value += this.advance();
    }

    if (this.currentChar() !== '"') {
      this.errors.push({
        phase: Phase.Lexical,
        message: "Unterminated string literal",
        line: this.line,
        column: startColumn,
        suggestion: "Add a closing quote '\"' to the end of the string.",
        length: value.length + 1,
      });
      return null;
    }

    this.advance(); // consume closing quote
    return { type: TokenType.String, value, line: this.line, column: startColumn };
  }

  private readOperator(): Token {
    const startColumn = this.column;
    let value = this.advance();
    const nextChar = this.currentChar();

    if ((value === "=" || value === "!" || value === ">" || value === "<") && nextChar === "=") {
      value += this.advance();
    }

    return { type: TokenType.Operator, value, line: this.line, column: startColumn };
  }
}
