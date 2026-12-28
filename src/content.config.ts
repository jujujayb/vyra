import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const collections = {
  /** One file per episode, named by its number. The pages build themselves from it. */
  episodes: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/episodes' }),
    schema: ({ image }) =>
      z.object({
        title: z.string(),
        duration: z.string(),
        summary: z.string(),
        image: image(),
        /** Focal point of the image, as CSS object-position. Keeps the subject in frame when cropped. */
        focus: z.string(),
        /** Cards to show, by their key in Cast.astro. */
        characters: z.array(z.string()),
        scenes: z.array(z.object({ title: z.string(), text: z.string(), image: image() })),
        wallpapers: z.array(z.object({ title: z.string(), image: image() })),
      }),
  }),
};
