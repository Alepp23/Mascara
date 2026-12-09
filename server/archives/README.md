# Máscara Guest Archives API

Public API: https://mascara-guest-archives.alifshahmi56.chatgpt.site

This source mirrors the deployed Sites Worker. The main website remains on GitHub Pages. Guest records and rate limits use the D1 binding `DB`; mask JPGs use the R2 binding `BUCKET`. The hosting manifest records the deployed project's identity. No server credentials are needed in the frontend.

From this directory, run `npm test` (Node 24+) and `npm run build`. The build copies the Worker entry point, hosting manifest, and ordered schema migrations into `dist/`. Publish backend updates through the Sites workflow using the same project ID. GitHub Pages deploys frontend changes only; it cannot execute this server.

Routes:

- `POST /api/guest`: creates an anonymous guest session.
- `GET /api/masks?cursor=…`: returns public masks, newest first.
- `POST /api/masks`: accepts a 1024 × 1024 JPEG plus name, optional creator name, and description; requires the guest session token.
- `GET /api/masks/:id/image`: serves the stored JPEG.
- `DELETE /api/masks/:id`: removes a mask owned by that guest session.

Browser publishing is restricted to the website's origin. The server checks session ownership, upload byte limits, JPEG dimensions, and rate limits. Tokens stay in the visitor's browser; the database stores only their hashes. Images and display names intentionally enter the public collection when the visitor chooses Publish.
