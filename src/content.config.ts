import { defineCollection, reference, type SchemaContext } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const from = (name: string) => glob({ pattern: '**/*.md', base: `./src/content/${name}` });

/** Fields every entry shares, whatever its type. */
const base = ({ image }: SchemaContext) => ({
  title: z.string(),
  /** One sentence, used in galleries and search results. */
  summary: z.string(),
  image: image(),
  /** Focal point of the image, as CSS object-position. Keeps faces in frame when cropped. */
  focus: z.string().default('50% 50%'),
  /** Lower numbers come first. */
  order: z.number().default(100),
  /** True while the official name is not decided. */
  workingTitle: z.boolean().default(false),
});

const facts = z.array(z.object({ label: z.string(), value: z.string() })).default([]);

export const collections = {
  worlds: defineCollection({
    loader: from('worlds'),
    schema: (c) =>
      z.object({
        ...base(c),
        loop: z.string().optional(),
        /** How the world is modelled on the multiverse map. */
        planet: z.enum(['ice']).default('ice'),
        environments: z
          .array(z.object({ title: z.string(), text: z.string(), image: c.image(), focus: z.string().default('50% 50%') }))
          .default([]),
      }),
  }),
  characters: defineCollection({
    loader: from('characters'),
    schema: (c) =>
      z.object({
        ...base(c),
        role: z.enum(['Hero', 'Villain', 'Companion', 'Secondary']),
        species: reference('species').optional(),
        origin: reference('worlds').optional(),
        affiliations: z.array(reference('civilizations')).default([]),
        personality: z.string(),
        abilities: z.array(z.string()).default([]),
        /** Declare a relationship once: it appears on both profiles. */
        relationships: z.array(z.object({ with: reference('characters'), nature: z.string() })).default([]),
        gallery: z.array(c.image()).default([]),
      }),
  }),
  species: defineCollection({
    loader: from('species'),
    schema: (c) =>
      z.object({
        ...base(c),
        kind: z.enum(['Creature', 'Monster', 'Animal', 'Intelligent species']),
        worlds: z.array(reference('worlds')).default([]),
        facts,
      }),
  }),
  civilizations: defineCollection({
    loader: from('civilizations'),
    schema: (c) =>
      z.object({
        ...base(c),
        worlds: z.array(reference('worlds')).default([]),
        species: z.array(reference('species')).default([]),
        facts,
      }),
  }),
  archives: defineCollection({
    loader: from('archives'),
    schema: (c) =>
      z.object({
        ...base(c),
        kind: z.enum(['Event', 'Legend', 'Artifact', 'Mystery', 'History']),
        worlds: z.array(reference('worlds')).default([]),
        characters: z.array(reference('characters')).default([]),
        species: z.array(reference('species')).default([]),
        civilizations: z.array(reference('civilizations')).default([]),
      }),
  }),
  stories: defineCollection({
    loader: from('stories'),
    schema: (c) =>
      z.object({
        ...base(c),
        format: z.enum(['Film', 'Episode', 'Short film', 'Narrative project']),
        duration: z.string().optional(),
        video: z.string().optional(),
        scenes: z.array(z.object({ time: z.number(), caption: z.string(), image: c.image() })).default([]),
        worlds: z.array(reference('worlds')).default([]),
        characters: z.array(reference('characters')).default([]),
        species: z.array(reference('species')).default([]),
        civilizations: z.array(reference('civilizations')).default([]),
        archives: z.array(reference('archives')).default([]),
      }),
  }),
};
