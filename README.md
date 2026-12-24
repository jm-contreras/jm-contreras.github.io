# Juan Manuel Contreras — Personal Website

Static site served from GitHub Pages at [juanma.phd](https://juanma.phd). No build step, but run
`node scripts/render-lists.js` after editing anything in `content/` (see below).

## Structure
- `index.html` — single-scroll homepage with anchored sections (Work, About, Experience, Writing, Speaking, Contact).
- `es/index.html` — Spanish homepage. Same structure as `index.html`; change both together.
- `404.html` — page shown for missing URLs.
- `research/index.html` — publications.
- `writing/index.html` — Writing page (Essays, Creative).
- `writing/<slug>/index.html` — self-hosted blog posts.
- `speaking/index.html` — Speaking page.
- `assets/` — CSS, JS, images, PDFs.
  - `assets/img/posts/<slug>/` — images for individual blog posts.
  - `assets/img/og-card.png`, `og-card-es.png` — images shown when a page is shared (1200×630).
- `content/` — JSON content that `scripts/render-lists.js` writes into the pages:
  - `writing.json` — `medium_posts` (auto-pulled from Medium RSS) + `local_posts` (self-hosted).
  - `speaking.json` — talks and podcast appearances. `featured` puts a talk on the homepage; `"lang": "es"` puts it on the Spanish one.
- `scripts/update-medium-posts.js` — refreshes `medium_posts` from Medium RSS; preserves `local_posts`.
- `scripts/render-lists.js` — writes the Writing and Speaking lists into the HTML between `<!-- list:… -->` markers, so they work without JavaScript. Don't edit between the markers by hand.
- `drafts/` — gitignored; markdown drafts for posts before they're rendered to HTML.
- `CNAME` — `juanma.phd` (custom domain).

## Adding a new self-hosted blog post
1. Draft in `drafts/<slug>.md`.
2. Render to HTML at `writing/<slug>/index.html` (model after the existing post page).
3. Drop images in `assets/img/posts/<slug>/`.
4. Append an entry to `local_posts` in `content/writing.json` (slug, title, url, date, tags, excerpt, image).
5. Add the URL to `sitemap.xml`.
6. Run `node scripts/render-lists.js`. The post appears on `/writing/` by its `tags`, and on the homepage if it is one of the three newest.

## Updating Medium posts
Run `node scripts/update-medium-posts.js` (requires `xml2js`). This refreshes `medium_posts` and preserves `local_posts`. Then run `node scripts/render-lists.js`. A GitHub Action does both daily.

## Homepage figures
The chart values in Selected work are typed into `index.html` and `es/index.html`. Sources: arXiv 2507.14719 (domain means)
and arXiv 2509.07050 (abstract).

## Deploy
Push to `main`. GitHub Pages serves from root.
