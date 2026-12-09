import { fetchArchivePage } from "./archive-data.mjs";

const section = document.querySelector("#archives");
const grid = section.querySelector("#archives-grid");
const status = section.querySelector("#archives-status");
const refresh = section.querySelector("#refresh-archives");
const more = section.querySelector("#more-archives");
const detail = document.querySelector("#archive-detail");
let page = 1;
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
    frame.append(element("span", "archive-image-missing", "Image unavailable · View submission"));
  }, { once: true });
  frame.append(image);
  return frame;
}

function showMask(mask) {
  const image = detail.querySelector("#archive-detail-image");
  image.src = mask.image;
  image.alt = mask.name;
  detail.querySelector("#archive-detail-title").textContent = mask.name;
  detail.querySelector("#archive-detail-creator").textContent = `CREATED BY @${mask.author}`;
  detail.querySelector("#archive-detail-description").textContent = mask.description;
  detail.querySelector("#archive-detail-source").href = mask.source;
  detail.showModal();
}

function card(mask) {
  const item = element("li");
  const button = element("button", "archive-card");
  button.type = "button";
  button.setAttribute("aria-label", `View ${mask.name} by ${mask.author}`);
  const caption = element("span", "archive-caption");
  caption.append(element("strong", "", mask.name), element("span", "", `BY @${mask.author}`), element("span", "archive-arrow", "↗"));
  button.append(imageFor(mask), caption);
  button.addEventListener("click", () => showMask(mask));
  item.append(button);
  return item;
}

async function load(reset = false) {
  if (busy) return;
  busy = true;
  refresh.disabled = more.disabled = true;
  grid.setAttribute("aria-busy", "true");
  status.textContent = "Loading community masks…";
  const targetPage = reset ? 1 : page;
  try {
    const result = await fetchArchivePage(targetPage);
    if (reset) { grid.replaceChildren(); seen.clear(); }
    for (const mask of result.masks) {
      if (seen.has(mask.id)) continue;
      seen.add(mask.id);
      grid.append(card(mask));
    }
    loaded = true;
    page = targetPage + 1;
    more.hidden = !result.hasMore;
    status.textContent = seen.size ? `${seen.size} community ${seen.size === 1 ? "mask" : "masks"} · Newest first` :
      "The collection starts with you. Create a mask, save your JPG, and share it to the Archives.";
    if (!seen.size && result.hasMore) status.textContent = "No masks on this page yet. Load more to explore older submissions.";
  } catch (error) {
    status.textContent = error.message === "rate-limit" ?
      "The collection is busy right now. Try again shortly, or browse submissions on GitHub." :
      "Couldn't load the collection. Check your connection and try Refresh.";
    if (!status.querySelector("a")) {
      const source = element("a", "", "Browse submissions ↗");
      source.href = "https://github.com/Alepp23/Mascara/issues?q=is%3Aissue+is%3Aopen+%22%5BMask%5D%22+in%3Atitle";
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      status.append(" ", source);
    }
  } finally {
    busy = false;
    refresh.disabled = more.disabled = false;
    grid.removeAttribute("aria-busy");
  }
}

refresh.addEventListener("click", () => load(true));
more.addEventListener("click", () => load());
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
