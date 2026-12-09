export const repository = "Alepp23/Mascara";
export const issueEndpoint = `https://api.github.com/repos/${repository}/issues`;

function field(body, heading) {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex(line => line.trim() === `### ${heading}`);
  if (start < 0) return "";
  const end = lines.findIndex((line, index) => index > start && /^### /.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n").trim();
}

export function attachmentURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const current = url.hostname === "github.com" && /^\/user-attachments\/assets\/[a-f\d-]+$/i.test(url.pathname);
    const legacy = url.hostname === "user-images.githubusercontent.com" && /^\/\d+\/[\w.-]+\.(?:jpe?g|png|webp)$/i.test(url.pathname);
    return current || legacy ? url.href : null;
  } catch {
    return null;
  }
}

export function parseSubmission(issue) {
  if (!issue || issue.pull_request || issue.state !== "open" || !Number.isSafeInteger(issue.number) || issue.number < 1 ||
    typeof issue.title !== "string" || !issue.title.startsWith("[Mask] ") || typeof issue.body !== "string") return null;
  const name = field(issue.body, "Mask name").slice(0, 60);
  const imageField = field(issue.body, "Mask image");
  const markdown = /!\[[^\]]*\]\((https:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g;
  const html = /<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["'][^>]*>/gi;
  const candidates = [...imageField.matchAll(markdown), ...imageField.matchAll(html)];
  const image = candidates.map(match => attachmentURL(match[1])).find(Boolean);
  const author = issue.user?.login;
  if (!name || name === "_No response_" || !image || typeof author !== "string" || !/^[a-z\d-]{1,39}$/i.test(author)) return null;
  const description = field(issue.body, "About your mask");
  return {
    id: issue.number,
    name,
    author,
    image,
    description: description === "_No response_" ? "" : description.slice(0, 500),
    source: `https://github.com/${repository}/issues/${issue.number}`,
  };
}

export async function fetchArchivePage(page = 1, fetcher = fetch) {
  const url = new URL(issueEndpoint);
  url.search = new URLSearchParams({ state: "open", sort: "created", direction: "desc", per_page: "100", page: String(page) });
  const response = await fetcher(url.href, {
    headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    throw new Error(response.status === 403 || response.status === 429 ? "rate-limit" : "unavailable");
  }
  const issues = await response.json();
  if (!Array.isArray(issues)) throw new Error("unavailable");
  return { masks: issues.map(parseSubmission).filter(Boolean), hasMore: issues.length === 100 };
}
