# VYRA

The official website of the VYRA multiverse. Built with [Astro](https://astro.build): static pages, no server or database.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # checks every entry and link, then writes dist/
```

## Landing only, for now

The site is one page: opening with countdown, characters, stills.

- **Release date**: set `premiere` in `src/lib/premiere.ts`. Until then the public site says the date is not announced; `npm run dev` shows a sample countdown.
- **Parked pages** start with `_` in `src/pages/`, which Astro skips. To bring one back, remove the `_` and add it to `nav` in `src/layouts/Base.astro`.
- **The film** is `public/media/film.mp4`. Its button appears on the home page when the countdown ends (`src/components/Film.astro`). The under-ice loop waits in `parked/`, so it is not published.

## Design system

`/design` shows colours, type, spacing, controls and cards with the real code. It is published but unlisted: no page links to it and search engines are told to skip it.

- `src/styles/tokens.css`: every colour, size, radius and speed. Change a value here and the whole site follows.
- `src/styles/global.css`: shared pieces (`.btn`, `.link`, `.rim`, `.hero`, `.slides`, `.split`, `.screen`).
- `src/styles/entries.css`: only for the parked pages, so the live site does not load it.

## Adding to the universe

Every world, character, species, civilization, record and film is one Markdown file in `src/content/`. Add a file and its page, gallery entry and links are created.

| Folder | Page |
| --- | --- |
| `worlds/` | `/multiverse/...` |
| `characters/` | `/characters/...` |
| `species/` | `/species/...` |
| `civilizations/` | `/civilizations/...` |
| `archives/` (Event, Legend, Artifact, Mystery, History) | `/archives/...` |
| `stories/` (Film, Episode, Short film, Narrative project) | `/stories/...` |

The file name is the id: `characters/red-eye.md` is `red-eye`. Use ids to link entries:

```yaml
origin: frozen-reach
affiliations: [war-band]
relationships:
  - with: the-warlord
    nature: Enemy
```

Declare each link once. It shows on both pages, and the build stops with a clear message if an id does not exist. The fields of each type are in `src/content.config.ts`.

- **Images** go in `src/assets/stills/`. `focus: 60% 40%` sets the point that stays visible when an image is cropped.
- **Renaming**: change `title` and remove `workingTitle: true`. Rename the file too if the address should change, then update the ids that point to it.
- **Planets**: a world's `planet` field picks its 3D model on the map. Only `ice` exists so far; add new ones in `src/lib/planets.ts` and list them in `src/content.config.ts`.

## Video

`public/media/` holds web versions only (the film is 1080p). Keep masters out of the repository. Some hosts refuse files over 25 MB, so longer films should go on a video host, with its URL in the story's `video` field.

## Going live

Every push to `main` builds and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). The address comes from the repository's Pages settings: after changing the custom domain there, run the workflow again.

Internal links written by hand go through `url()` from `src/lib/url.ts`, so they work on any address.
