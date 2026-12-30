# Inside my head / Dans ma tête

An interactive 3D story about a child's experience of ADHD: Amir, age 7, and his mom, one morning at 7:43.
Built with Next.js, React and Three.js. French by default, English at `/?lang=en`.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

- `app/` holds the page, the story UI, the 3D scene and the sound.
- `app/copy.js` and `app/lessons.js` hold all the French and English text.
- `public/` holds the models, stills, fonts and take-home PDFs.
- `npm run build:cast` regenerates `public/amir.glb` and `public/mom.glb`.

The page is marked `noindex` in `app/page.js`. Remove that line when it should appear in search.

See [CREDITS.md](CREDITS.md) for attribution.
