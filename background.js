import { rankCandidates, readSearchResults, searchSources } from "./search.js";
import { readLyrics } from "./lyrics.js";

const searchBudgetMs = 26000;
const pageTimeoutMs = 6500;

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
});

function waitForPage(id, timeout) {
  return new Promise((resolve, reject) => {
    let timer;

    function finish(error) {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    }

    function onUpdated(updatedId, info) {
      if (updatedId === id && info.status === "complete") {
        finish();
      }
    }

    function onRemoved(removedId) {
      if (removedId === id) {
        finish(new Error("Tab closed"));
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    timer = setTimeout(() => finish(new Error("Page load timed out")), timeout);
    chrome.tabs.get(id).then(tab => {
      if (tab.status === "complete") {
        finish();
      }
    }, finish);
  });
}

async function inspectPage(url, reader, windowId, deadline) {
  const timeout = Math.min(pageTimeoutMs, deadline - Date.now());
  if (timeout <= 0) {
    return null;
  }

  let tab;
  try {
    tab = await chrome.tabs.create({ url, windowId, active: false });
    await waitForPage(tab.id, timeout);
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: reader
    });
    return frame?.result ?? null;
  } catch {
    return null;
  } finally {
    if (tab?.id !== undefined) {
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
}

function searchKey(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function matchesSong(song, term) {
  const title = searchKey(song.title);
  const wanted = searchKey(term);
  const withoutEdition = searchKey(song.title.replace(/\s*[([（][^\])）]*[\])）]\s*$/, ""));
  const artist = searchKey(song.artist || "");

  if (title === wanted || withoutEdition === wanted) {
    return true;
  }
  if (!artist || !withoutEdition || !wanted.startsWith(withoutEdition)) {
    return false;
  }

  const credit = wanted.slice(withoutEdition.length);
  return Boolean(credit && artist.includes(credit));
}

async function findLyrics(term, windowId) {
  let usableSearch = false;
  let sawCandidates = false;
  const visited = new Set();
  const deadline = Date.now() + searchBudgetMs;

  for (const provider of searchSources) {
    const page = await inspectPage(provider.buildUrl(term), readSearchResults, windowId, deadline);
    if (!page || page.blocked || !Array.isArray(page.links)) {
      continue;
    }

    usableSearch = true;
    const candidates = rankCandidates(page.links, term)
      .filter(candidate => !visited.has(candidate.url))
      .slice(0, 4);
    sawCandidates ||= candidates.length > 0;

    for (const candidate of candidates) {
      visited.add(candidate.url);
      const song = await inspectPage(candidate.url, readLyrics, windowId, deadline);
      if (song?.lyrics && song.title && matchesSong(song, term)) {
        return { status: "found", song: { ...song, url: candidate.url } };
      }
      if (Date.now() >= deadline) {
        return { status: "timeout" };
      }
    }
  }

  if (Date.now() >= deadline) {
    return { status: "timeout" };
  }
  if (!usableSearch) {
    return { status: "unavailable" };
  }
  return { status: sawCandidates ? "no-lyrics" : "no-pages" };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "find-lyrics" || sender.url !== chrome.runtime.getURL("index.html")) {
    return false;
  }
  if (typeof message.term !== "string") {
    respond({ status: "invalid" });
    return false;
  }

  const input = message.term.normalize("NFC").trim().replace(/\s+/g, " ");
  const term = input.replace(/\s+(?:가사|lyrics)$/i, "");
  if (!searchKey(term) || input.length > 150) {
    respond({ status: "invalid" });
    return false;
  }

  findLyrics(term, sender.tab?.windowId).then(respond, () => respond({ status: "unavailable" }));
  return true;
});
