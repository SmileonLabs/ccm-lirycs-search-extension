"use strict";

const form = document.querySelector("#search-form");
const query = document.querySelector("#query");
const searchButton = document.querySelector("#search");
const status = document.querySelector("#status");
const lyrics = document.querySelector("#lyrics");
const copy = document.querySelector("#copy");
const copyStatus = document.querySelector("#copy-status");
const source = document.querySelector("#source");
const details = document.querySelector("#song-details");
const title = document.querySelector("#song-title");
const artist = document.querySelector("#artist");
const extensionReady = location.protocol === "chrome-extension:"
  && typeof globalThis.chrome?.runtime?.sendMessage === "function";

if (extensionReady) {
  document.querySelector("#install-help").hidden = true;
  document.querySelector("#lyrics-panel").hidden = false;
  form.hidden = false;
  status.hidden = false;
  query.focus();
}

const messages = {
  invalid: "찬양 제목을 입력하세요.",
  "no-pages": "이 제목으로 가사를 제공하는 곡 페이지를 찾지 못했어요. 제목을 확인해 주세요.",
  "no-lyrics": "검색 결과는 찾았지만, 제목이 일치하는 페이지에서 가사를 가져오지 못했어요.",
  unavailable: "웹 검색에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 검색해 주세요.",
  timeout: "웹 페이지가 오래 걸려 검색을 마쳤어요. 다시 검색해 주세요."
};

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!extensionReady || searchButton.disabled) {
    return;
  }
  const term = query.value.trim();
  if (!term) {
    status.textContent = messages.invalid;
    query.focus();
    return;
  }
  searchButton.disabled = true;
  details.hidden = true;
  source.hidden = true;
  lyrics.value = "";
  lyrics.readOnly = true;
  copy.disabled = true;
  copyStatus.textContent = "";
  status.textContent = "웹에서 곡을 찾고 가사를 가져오는 중이에요.";

  try {
    const result = await chrome.runtime.sendMessage({ type: "find-lyrics", term });
    if (result?.status !== "found") {
      status.textContent = messages[result?.status] ?? messages.unavailable;
      return;
    }

    title.textContent = result.song.title;
    artist.textContent = result.song.artist;
    details.hidden = false;
    lyrics.value = result.song.lyrics;
    lyrics.readOnly = false;
    source.href = result.song.url;
    source.textContent = result.song.source + " 원문";
    source.hidden = false;
    copy.disabled = false;
    status.textContent = "가사를 찾았어요. 확인한 뒤 복사하세요.";
  } catch {
    status.textContent = "확장 프로그램 연결이 끊겼어요. 크롬 상단 확장 프로그램 메뉴에서 다시 열어주세요.";
  } finally {
    searchButton.disabled = false;
  }
});

lyrics.addEventListener("input", () => {
  copy.disabled = !lyrics.value.trim();
  copyStatus.textContent = "";
});

copy.addEventListener("click", async () => {
  if (!lyrics.value.trim()) {
    return;
  }

  try {
    await navigator.clipboard.writeText(lyrics.value);
    copyStatus.textContent = "가사를 복사했어요. PowerPoint에서 붙여넣으세요.";
  } catch {
    lyrics.focus();
    lyrics.select();
    copyStatus.textContent = document.execCommand("copy")
      ? "가사를 복사했어요. PowerPoint에서 붙여넣으세요."
      : "가사를 선택했어요. Ctrl+C로 복사하세요.";
  }
});
