export function readLyrics() {
  function visibleText(element) {
    if (!element || !element.getClientRects().length) {
      return "";
    }
    if (element.checkVisibility && !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      return "";
    }

    return element.innerText
      .replace(/\r\n?/g, "\n")
      .replace(/\u00a0/g, " ")
      .split("\n")
      .map(line => line.trim())
      .join("\n")
      .trim();
  }

  const { hostname, pathname, search } = location;
  let result;

  if (hostname === "music.bugs.co.kr" && /^\/track\/\d+\/?$/.test(pathname)) {
    const artistRow = Array.from(document.querySelectorAll("#container .basicInfo table.info tr"))
      .find(row => visibleText(row.querySelector("th")) === "아티스트");

    result = {
      lyrics: visibleText(document.querySelector("#container .lyricsContainer xmp")),
      title: visibleText(document.querySelector("#container .pgTitle h1")),
      artist: visibleText(artistRow?.querySelector("td")),
      source: "벅스"
    };
  } else if (hostname === "www.genie.co.kr" && pathname.toLowerCase() === "/detail/songinfo" &&
      /^\d+$/.test(new URLSearchParams(search).get("xgnm") ?? "")) {
    const title = visibleText(document.querySelector(".info-zone h2.name"));
    const titleTag = document.querySelector('meta[property="og:title"]')?.content ?? "";
    const artist = titleTag.startsWith(title + " / ")
      ? titleTag.slice(title.length + 3).replace(/\s+-\s+genie\s*$/i, "").trim()
      : visibleText(document.querySelector(".info-zone .info-data > li:first-child .value"));

    result = {
      lyrics: Array.from(document.querySelectorAll(".lyrics-area #pLyrics > p"))
        .map(visibleText)
        .filter(Boolean)
        .join("\n\n"),
      title,
      artist,
      source: "지니"
    };
  }

  return result?.lyrics && result.title ? result : null;
}
