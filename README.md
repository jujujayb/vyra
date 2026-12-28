# VYRA

The official website of the VYRA multiverse. Built with [Astro](https://astro.build): static pages, no server or database.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # checks every entry and link, then writes dist/
```

## Pages

The home page (opening with countdown, what VYRA is, who makes it, how to support it) and the episodes. `/project` was merged into the home page and redirects there (`astro.config.mjs`).

- **Episodes**: one file per episode in `src/content/episodes/`, named by its number. `/episodes` and `/episodes/1` build themselves from it: texts, characters, scenes in order, wallpapers (`src/assets/wallpapers/`). Every episode still plays the same film: give `src/components/Film.astro` its own file before adding a second one.

- **Release date**: set `premiere` in `src/lib/premiere.ts`. In development, `/?release` simulates it a few seconds later.
- **Earlier pages** (map, characters, species, archives, stories, collect) are kept in the local git branch `parked-pages`, not in this one.
- **The film** is `public/media/film.mp4`. When the countdown ends, its button appears on the episode page (`src/components/Film.astro`) and the home page links there. The under-ice loop waits in `parked/`, so it is not published.

## Design system

`/design` shows colours, type, spacing, controls and cards with the real code. It is published but unlisted: no page links to it and search engines are told to skip it.

- `src/styles/tokens.css`: every colour, size, radius and speed. Change a value here and the whole site follows. Use a variable rather than a new value; a new one must be clearly different from its neighbours.
- `src/styles/global.css`: shared pieces (`.btn`, `.link`, `.rim`, `.frame`, `.slides`, `.split`, `.screen`). The opening is `Hero.astro`.

## Video

`public/media/` holds web versions only (the film is 1080p). Keep masters out of the repository. Some hosts refuse files over 25 MB, so longer films should go on a video host.

## Going live

Every push to `main` builds and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). The address comes from the repository's Pages settings: after changing the custom domain there, run the workflow again.

Internal links written by hand go through `url()` from `src/lib/url.ts`, so they work on any address.
