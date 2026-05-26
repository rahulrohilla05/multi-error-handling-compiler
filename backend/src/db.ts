import { randomBytes } from "crypto";

const snippets = new Map<string, string>();

export function saveSnippet(code: string): Promise<string> {
  return new Promise((resolve) => {
    const id = randomBytes(4).toString("hex");
    snippets.set(id, code);
    resolve(id);
  });
}

export function getSnippet(id: string): Promise<string | null> {
  return new Promise((resolve) => {
     resolve(snippets.get(id) || null);
  });
}
