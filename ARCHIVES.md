# Community Archives

The website stays on GitHub Pages. Shared masks live in the public Máscara Guest Archives API, hosted with Sites using D1 for records and R2 for JPG images. Viewing and publishing need no account.

## Share a mask

1. In **Try On → Create your own**, finish the design and optionally name it.
2. Choose **Save JPG** for a 1024 × 1024 image of the 3D mask on a dark background. The export uses a separate render and never includes webcam frames. If WebGL is unavailable, it exports the flat artwork instead.
3. Choose **Share to Archives**. Check the preview, name your mask, and optionally add a creator name and a short description.
4. Choose **Publish mask**. The generated JPG is uploaded directly; every visitor sees it in Archives. There is no GitHub upload or login step.

The gallery starts empty until people share actual designs. It has no fabricated community entries. Newest submissions appear first, with cursor pagination. JPG download remains separate from publishing.

## Manage the collection

- Guest sessions are created automatically. The browser keeps its guest token locally so **Remove my mask** works from the same browser. Tokens are stored as hashes on the server and are never exposed in the public collection.
- Open your own mask's detail view and choose **Remove my mask** to remove it. Other guests cannot remove it. Clearing browser data loses that guest session's removal capability.
- The API validates JPEG signature, size, and 1024 × 1024 dimensions, checks guest sessions, bounds upload bodies, and limits guest creation and uploads. Only JPGs rendered from the mask creator are sent; webcam frames are never used.
- All user text is inserted with `textContent`. The server stores plain text. Collection images always come from the archive's own image endpoint.
- Connection errors show a retry state; they never pretend the collection is empty.
- API source, schema migration, build scripts, and tests are mirrored in `server/archives/`. The public API origin is configured in `archive-data.mjs`.

## Verify

Run `node --test tests/archive-data.test.mjs` and, from `server/archives/`, `node --test tests/api.test.mjs` (Node 24+ for built-in SQLite). Verify guest publishing, visibility from another browser session, ownership-based removal, JPG download, keyboard access, and a narrow viewport.
