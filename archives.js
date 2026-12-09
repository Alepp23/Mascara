import { fetchArchivePage, ownsMask, removeMask } from "./archive-data.mjs?v=guest-1";

const section = document.querySelector("#archives");
const grid = section.querySelector("#archives-grid");
const status = section.querySelector("#archives-status");
const refresh = section.querySelector("#refresh-archives");
const more = section.querySelector("#more-archives");
const detail = document.querySelector("#archive-detail");
let cursor = null;
let activeMask;
let reloadAfter = false;
let busy = false;
let loaded = false;
const seen = new Set();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function imageFor(mask) {
  const frame = element("span", "archive-image");
  const image = element("img");
  image.src = mask.image;
  image.alt = mask.name;
  image.width = image.height = 1024;
  image.loading = "lazy";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => {
    image.hidden = true;
    frame.append(element("span", "archive-image-missing", "Image unavailable"));
  }, { once: true });
  frame.append(image);
  return frame;
}

function showMask(mask) {
  activeMask = mask;
  const image = detail.querySelector("#archive-detail-image");
  image.src = mask.image;
  image.alt = mask.name;
  detail.querySelector("#archive-detail-title").textContent = mask.name;
  detail.querySelector("#archive-detail-creator").textContent = `CREATED BY ${mask.author}`;
  detail.querySelector("#archive-detail-description").textContent = mask.description;
  detail.querySelector("#remove-my-mask").hidden = !ownsMask(mask.id);
  detail.querySelector("#archive-detail-status").textContent = "";
  detail.showModal();
}

function card(mask) {
  const item = element("li");
  const button = element("button", "archive-card");
  button.type = "button";
  button.setAttribute("aria-label", `View ${mask.name} by ${mask.author}`);
  const caption = element("span", "archive-caption");
  caption.append(element("strong", "", mask.name), element("span", "", `BY ${mask.author}`), element("span", "archive-arrow", "↗"));
  button.append(imageFor(mask), caption);
  button.addEventListener("click", () => showMask(mask));
  item.append(button);
  return item;
}

async function load(reset = false) {
  if (busy) { if (reset) reloadAfter = true; return; }
  busy = true;
  refresh.disabled = more.disabled = true;
  grid.setAttribute("aria-busy", "true");
  status.textContent = "Loading community masks…";
  const targetCursor = reset ? null : cursor;
  try {
    const result = await fetchArchivePage(targetCursor);
    if (reset) { grid.replaceChildren(); seen.clear(); }
    for (const mask of result.masks) {
      if (seen.has(mask.id)) continue;
      seen.add(mask.id);
      grid.append(card(mask));
    }
    loaded = true;
    cursor = result.nextCursor;
    more.hidden = !cursor;
    status.textContent = seen.size ? `${seen.size} community ${seen.size === 1 ? "mask" : "masks"} · Newest first` :
      "The collection starts with you. Create a mask and share it as a guest.";
  } catch (error) {
    status.textContent = "Couldn't load the collection. Check your connection and try Refresh.";
  } finally {
    busy = false;
    refresh.disabled = more.disabled = false;
    grid.removeAttribute("aria-busy");
    if (reloadAfter) { reloadAfter = false; load(true); }
  }
}

refresh.addEventListener("click", () => load(true));
more.addEventListener("click", () => load());
document.addEventListener("mask-published", () => load(true));
detail.querySelector("#remove-my-mask").addEventListener("click", async event => {
  event.currentTarget.disabled = true;
  const message = detail.querySelector("#archive-detail-status");
  message.textContent = "Removing your mask…";
  try { await removeMask(activeMask.id); detail.close(); load(true); }
  catch (error) { message.textContent = error.message || "Couldn't remove the mask. Try again."; }
  finally { detail.querySelector("#remove-my-mask").disabled = false; }
});
section.querySelector("[data-create-mask]").addEventListener("click", () => {
  document.querySelector("#create-tab").click();
});
const observer = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  observer.disconnect();
  if (!loaded) load();
}, { rootMargin: "200px" });
observer.observe(section);

for (const dialog of document.querySelectorAll(".archive-dialog")) {
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
