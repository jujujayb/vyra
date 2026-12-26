import { getCollection, type CollectionEntry } from 'astro:content';
import { url } from './url';

export const sections = {
  worlds: { path: '/multiverse', label: 'Worlds' },
  characters: { path: '/characters', label: 'Characters' },
  species: { path: '/species', label: 'Creatures and species' },
  civilizations: { path: '/civilizations', label: 'Civilizations' },
  archives: { path: '/archives', label: 'Archives' },
  stories: { path: '/stories', label: 'Films and stories' },
} as const;

export type Kind = keyof typeof sections;
export type Entry = CollectionEntry<Kind>;

const kinds = Object.keys(sections) as Kind[];
const key = (e: { collection: string; id: string }) => `${e.collection}/${e.id}`;

export const href = (e: { collection: string; id: string }) => url(`${sections[e.collection as Kind].path}/${e.id}`);

export async function list<K extends Kind>(kind: K): Promise<CollectionEntry<K>[]> {
  const all = (await getCollection(kind)) as CollectionEntry<K>[];
  return all.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}

/** Every { collection, id } reference found anywhere inside an entry's data. */
function refs(value: unknown): { collection: string; id: string }[] {
  if (Array.isArray(value)) return value.flatMap(refs);
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.collection === 'string' && typeof v.id === 'string') return [{ collection: v.collection, id: v.id }];
    return Object.values(v).flatMap(refs);
  }
  return [];
}

async function build() {
  const entries = new Map<string, Entry>();
  for (const kind of kinds) for (const e of await list(kind)) entries.set(key(e), e as Entry);

  const links = new Map<string, Set<string>>([...entries.keys()].map((k) => [k, new Set<string>()]));
  for (const [from, entry] of entries) {
    for (const ref of refs(entry.data)) {
      const to = key(ref);
      if (!entries.has(to)) throw new Error(`"${from}" points to "${to}", which does not exist. Check the id in its frontmatter.`);
      if (to === from) continue;
      links.get(from)!.add(to);
      links.get(to)!.add(from);
    }
  }
  return { entries, links };
}

let cache: ReturnType<typeof build> | undefined;
const graph = () => (import.meta.env.DEV ? build() : (cache ??= build()));

/** Entries linked to this one in either direction, grouped by section. */
export async function connections(entry: Entry, omit: Kind[] = []) {
  const { entries, links } = await graph();
  const linked = [...links.get(key(entry))!].map((k) => entries.get(k)!);
  return kinds
    .filter((k) => !omit.includes(k))
    .map((kind) => ({
      kind,
      label: sections[kind].label,
      entries: linked.filter((e) => e.collection === kind).sort((a, b) => a.data.order - b.data.order),
    }))
    .filter((g) => g.entries.length);
}

/** Relationships declared on either side, seen from this character. */
export async function relationships(character: CollectionEntry<'characters'>) {
  const all = await list('characters');
  const found = new Map<string, { character: CollectionEntry<'characters'>; nature: string }>();
  for (const other of all) {
    const nature =
      character.data.relationships.find((r) => r.with.id === other.id)?.nature ??
      other.data.relationships.find((r) => r.with.id === character.id)?.nature;
    if (nature && other.id !== character.id) found.set(other.id, { character: other, nature });
  }
  return [...found.values()];
}
