export const searchSources = [
  {
    name: "네이버",
    buildUrl(term) {
      const url = new URL("https://search.naver.com/search.naver");
      url.searchParams.set("where", "web");
      url.searchParams.set("query", /\s가사$/.test(term) ? term : `${term} 가사`);
      return url.href;
    }
  }
];

export function readSearchResults() {
  const bodyText = document.body?.innerText.slice(0, 1500) ?? "";
  const blocked = Boolean(document.querySelector("form[action*='captcha']"))
    || /비정상적인 트래픽|자동입력 방지문자|자동입력방지 문자|로봇이 아닙니다/i.test(bodyText);
  if (blocked) {
    return { links: [], blocked: true };
  }

  function candidateUrl(raw) {
    try {
      let url = new URL(raw, location.href);
      if (url.origin === location.origin) {
        const target = url.searchParams.get("url") || url.searchParams.get("q") || url.searchParams.get("u");
        if (!target || !target.startsWith("https://")) {
          return "";
        }
        url = new URL(target);
      }

      if (url.protocol !== "https:") {
        return "";
      }
      if (url.hostname === "music.bugs.co.kr" && /^\/track\/\d+\/?$/.test(url.pathname)) {
        return `https://music.bugs.co.kr${url.pathname.replace(/\/$/, "")}`;
      }
      if (url.hostname === "www.genie.co.kr" && url.pathname === "/detail/songInfo" && /^\d+$/.test(url.searchParams.get("xgnm") ?? "")) {
        return `https://www.genie.co.kr/detail/songInfo?xgnm=${url.searchParams.get("xgnm")}`;
      }
      return "";
    } catch {
      return "";
    }
  }

  const links = new Map();
  for (const anchor of document.querySelectorAll("a[href]")) {
    const url = candidateUrl(anchor.getAttribute("href"));
    if (!url || (!links.has(url) && links.size === 25)) {
      continue;
    }

    const title = (anchor.querySelector("h3")?.textContent || anchor.innerText || anchor.title || "")
      .replace(/새 창 열림/g, "").trim();
    const score = title && title.length <= 100 && !/[›\n]/.test(title) ? 1 : 0;
    if (!links.has(url) || links.get(url).score < score) {
      links.set(url, { url, title: score ? title : "", score });
    }
  }

  return { links: Array.from(links.values(), ({ url, title }) => ({ url, title })), blocked: false };
}

function canonicalSongUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") {
      return "";
    }
    if (url.hostname === "music.bugs.co.kr" && /^\/track\/\d+\/?$/.test(url.pathname)) {
      return `https://music.bugs.co.kr${url.pathname.replace(/\/$/, "")}`;
    }
    if (url.hostname === "www.genie.co.kr" && url.pathname === "/detail/songInfo") {
      const id = url.searchParams.get("xgnm");
      return /^\d+$/.test(id ?? "") ? `https://www.genie.co.kr/detail/songInfo?xgnm=${id}` : "";
    }
    return "";
  } catch {
    return "";
  }
}

function searchKey(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function rankCandidates(links, term) {
  const titleQuery = term.replace(/\s+(?:가사|lyrics)\s*$/i, "").trim();
  const queryKey = searchKey(titleQuery);
  const words = titleQuery.split(/\s+/).map(searchKey).filter(Boolean);
  const bestByUrl = new Map();

  for (const { url: rawUrl, title: rawTitle } of links) {
    const url = canonicalSongUrl(rawUrl);
    if (!url) {
      continue;
    }

    const title = typeof rawTitle === "string" ? rawTitle : "";
    const titleKey = searchKey(title);
    let relevance = Number(Boolean(queryKey && titleKey.includes(queryKey))) * 20;
    relevance += words.filter(word => titleKey.includes(word)).length;
    const current = bestByUrl.get(url);
    if (!current || current.relevance < relevance) {
      bestByUrl.set(url, { url, title, relevance });
    }
  }

  return Array.from(bestByUrl.values()).sort((a, b) => b.relevance - a.relevance);
}
