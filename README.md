# Policy Builder

Policy Builder is hosted as a split-source static site and can also be built into a single-file offline artifact.

## Source Layout

- `index.html`: GitHub Pages entrypoint.
- `policybuilder.css`: styles for the app.
- `policybuilder.js`: application logic.

GitHub Pages should serve from the repository root so `index.html` is the default page.

## Offline Build

Generate the minified single-file offline artifact:

```bash
npm run build:offline
```

Output file:

- `dist/policybuilder.offline.min.html`

The `dist/` artifact is generated on demand and is not committed.

## Local Development

Edit only these source files during development:

- `index.html`
- `policybuilder.css`
- `policybuilder.js`

Then run `npm run build:offline` whenever you need a downloadable air-gapped/offline file.
