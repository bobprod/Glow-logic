import type { CommandOrigin } from "./commands";

// Journal des commandes exécutées par le bus : tampon borné en mémoire (pas de SQLite
// sur le chemin DMX à 40 Hz). Sert au diagnostic et à la traçabilité des actions.

export interface JournalEntry {
  at: string;
  origine: CommandOrigin;
  type: string;
  success: boolean;
  blocked: boolean;
  reason?: string;
}

const DEFAULT_LIMIT = 500;

export class Journal {
  private entries: JournalEntry[] = [];

  constructor(private readonly limit = DEFAULT_LIMIT) {}

  record(entry: Omit<JournalEntry, "at">): void {
    this.entries.push({ ...entry, at: new Date().toISOString() });
    if (this.entries.length > this.limit) {
      this.entries.splice(0, this.entries.length - this.limit);
    }
  }

  /** Les `count` dernières entrées, la plus récente en premier. */
  recent(count = 50): JournalEntry[] {
    return this.entries.slice(-count).reverse();
  }

  clear(): void {
    this.entries = [];
  }
}

export const journal = new Journal();
