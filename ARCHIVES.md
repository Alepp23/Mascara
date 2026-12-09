# Community Archives

The site stays on GitHub Pages. Archives reads public, open submissions from this repository using GitHub's public Issues API. No access token is shipped to the browser. Viewing needs no account; publishing a mask requires a GitHub account.

## Share a mask

1. In **Try On → Create your own**, finish the design and optionally name it.
2. Choose **Save JPG** for a 1024 × 1024 image of the 3D mask on a dark background. The export uses a separate render and never includes webcam frames. If WebGL is unavailable, it exports the flat artwork instead.
3. Choose **Share to Archives → Open submission form**. Attach the downloaded JPG in **Mask image**, enter the name, and submit.
4. Refresh the site's **Archives**. All visitors see the same published collection.

The gallery starts empty until people share actual designs. It has no fabricated community entries. Newest submissions appear first, with pagination and a link back to the original submission.

## Manage the collection

- The issue form lives in `.github/ISSUE_TEMPLATE/community-mask.yml`.
- Keep the `[Mask] ` title prefix and the **Mask name**, **Mask image**, and **About your mask** headings: the reader uses these to identify submissions.
- Close a submission to remove it from Archives. Reopen it to restore it. Refresh the gallery after changing a submission.
- GitHub attachments are the only accepted image sources. Text is inserted using `textContent`, never rendered as HTML.
- GitHub public API limits or connection errors show a retry state and a direct link to submissions; they never pretend the collection is empty.

## Verify

Run `node --test tests/archive-data.test.mjs`. Browser checks should also cover JPG download and dimensions, the sharing dialog, populated/empty/error archive states, keyboard access, and a narrow viewport.
