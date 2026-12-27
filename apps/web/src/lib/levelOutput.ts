// Niveaux envoyés au serveur : ils ne partent que lorsqu'ils changent, jamais parce qu'un écran s'ouvre.
// Un niveau gardé d'une soirée précédente ne doit pas allumer le parc tout seul.

export type Level = {
  /** Le curseur, pas la zone : deux groupes peuvent piloter la même zone du serveur. */
  key: string;
  zone: string;
  value: number;
};

export class LevelOutput {
  private last = new Map<string, Level>();
  private emitted = new Set<string>();

  /** Niveaux à envoyer : ceux qui diffèrent de la dernière fois. Un niveau vu pour la première fois est seulement retenu. */
  changed(levels: Level[]): Level[] {
    const next = levels.filter(({ key, value }) => this.last.has(key) && this.last.get(key)!.value !== value);
    levels.forEach((level) => this.last.set(level.key, level));
    next.forEach(({ key }) => this.emitted.add(key));
    return next;
  }

  /** Niveaux déjà envoyés, à leur valeur actuelle : à renvoyer si le serveur redémarre. */
  sent(): Level[] {
    return [...this.emitted].map((key) => this.last.get(key)!);
  }
}
