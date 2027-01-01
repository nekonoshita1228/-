// シーツ交換成功時の会話
const SHEET_SUCCESS_TALK = [
  "荼毘「……この部屋、物の位置が動いたな」",
  "ホークス「俺じゃないよ。お前の部下じゃない？」"
];

/*
 * 群訝山荘 / 謎解き進行スクリプト
 *
 * 下の PUZZLES の answer を実際の答えに変更してください。
 * 問題数を増減するときは、PUZZLES の行を追加・削除するだけで大丈夫です。
 * answer は文字列でも、別解を含む配列でも設定できます。
 :小文字、大文字OK（※途中が大文字とかまではやってない……）12/22確認済み
 */

const PUZZLES = [
  { id: "puzzle-1", label: "第一パスワード", answer: ["circle"] },
  { id: "puzzle-2", label: "第二パスワード", answer: ["Villain"] },
  { id: "puzzle-3", label: "第三パスワード", answer: ["light"] },
  { id: "puzzle-4", label: "第四パスワード", answer: ["angel"] }
];

const SHEET_CLEAR_KEY = "gungaSansoSheetClear_v1";
const STORAGE_KEY = "gungaSansoProgress_v1";
const innSite = document.getElementById("inn-site");
const liberationSite = document.getElementById("liberation-site");
const puzzleList = document.getElementById("puzzle-list");
const progressLabel = document.getElementById("progress-label");
const progressBar = document.getElementById("progress-bar");
const formStatus = document.getElementById("form-status");
const transitionScreen = document.getElementById("transition-screen");
const menuToggle = document.getElementById("menu-toggle");
const mainNav = document.getElementById("main-nav");
const clockModal = document.getElementById("clock-modal");
const openClockButton = document.getElementById("open-clock");
const hourButton = document.getElementById("clock-hour");
const minuteButton = document.getElementById("clock-minute");
const clockOkButton = document.getElementById("clock-ok");
const clockFeedback = document.getElementById("clock-feedback");
const CLOCK_PUZZLE = { answerHour: 4, answerMinute: 0, answerText: "circle" };
const FINAL_STORAGE_KEY = "gungaSansoFinalClear_v1";
let clockHour = 8;
let clockMinute = 0;
let lastClockTrigger = null;

let solvedIds = new Set();
let transitionTimer = null;

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.solved)) {
      solvedIds = new Set(saved.solved.filter((id) => PUZZLES.some((puzzle) => puzzle.id === id)));
    }
  } catch (error) {
    // 保存データが読めない場合は、新しい進行状況として開始します。
    console.warn("群訝山荘：保存データを読み込めませんでした。", error);
    solvedIds = new Set();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ solved: [...solvedIds] }));
    return true;
  } catch (error) {
    formStatus.textContent = "このブラウザでは進行状況を保存できません。ページを閉じずにお進みください。";
    console.warn("群訝山荘：進行状況を保存できませんでした。", error);
    return false;
  }
}

function normalizeAnswer(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "")
    .trim();
}

function getAcceptedAnswers(puzzle) {
  const values = Array.isArray(puzzle.answer) ? puzzle.answer : [puzzle.answer];
  return values.map(normalizeAnswer).filter(Boolean);
}

function updateProgress() {
  const total = PUZZLES.length;
  const count = solvedIds.size;
  progressLabel.textContent = `確認済み ${count} / ${total}`;
  progressBar.style.width = total > 0 ? `${(count / total) * 100}%` : "0%";
}

function createPuzzleRow(puzzle, index) {
  const row = document.createElement("div");
  row.className = "puzzle-row";
  row.dataset.puzzleId = puzzle.id;

  const label = document.createElement("label");
  label.className = "puzzle-label";
  label.htmlFor = `${puzzle.id}-input`;
  label.textContent = puzzle.label || `確認事項 ${String(index + 1).padStart(2, "0")}`;

  const input = document.createElement("input");
  input.className = "puzzle-input";
  input.id = `${puzzle.id}-input`;
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "答えを入力";
  input.setAttribute("aria-label", `${label.textContent}の答え`);

  const button = document.createElement("button");
  button.className = "puzzle-submit";
  button.type = "button";
  button.textContent = "OK";

  const feedback = document.createElement("p");
  feedback.className = "puzzle-feedback";
  feedback.id = `${puzzle.id}-feedback`;
  feedback.setAttribute("aria-live", "polite");
  input.setAttribute("aria-describedby", feedback.id);

  const alreadySolved = solvedIds.has(puzzle.id);
  if (alreadySolved) {
    row.classList.add("is-solved");
    input.disabled = true;
    button.disabled = true;
    button.textContent = "確認済み";
    feedback.textContent = "確認しました。";
  }

  function checkAnswer() {
    if (solvedIds.has(puzzle.id)) return;
    const entered = normalizeAnswer(input.value);
    if (!entered) {
      feedback.textContent = "答えを入力してください。";
      input.focus();
      return;
    }

    const accepted = getAcceptedAnswers(puzzle);
    if (accepted.length === 0 || accepted.some((answer) => answer.startsWith("仮の答え"))) {
      feedback.textContent = "この確認事項は現在準備中です。";
      return;
    }

    if (accepted.includes(entered)) {
      solvedIds.add(puzzle.id);
      gungaEvent("puzzle_" + (index + 1) + "_clear");
      row.classList.add("is-solved");
      input.disabled = true;
      button.disabled = true;
      button.textContent = "確認済み";
      feedback.textContent = "確認しました。";
      updateProgress();
      saveProgress();
      formStatus.textContent = "Clear";

      if (solvedIds.size === PUZZLES.length && PUZZLES.length > 0) {
        formStatus.textContent = "すべての確認が完了しました。";
        pendingFinal = window.setTimeout(showLiberationSite, 900);
      }
    } else {
      feedback.textContent = "入力内容をご確認ください。";
      input.setAttribute("aria-invalid", "true");
      input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true });
      input.focus();
    }
  }

  button.addEventListener("click", checkAnswer);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") checkAnswer();
  });

  row.append(label, input, button, feedback);
  return row;
}

function renderPuzzleFields() {
  puzzleList.replaceChildren();
  if (PUZZLES.length === 0) {
    const note = document.createElement("p");
    note.className = "loading-note";
    note.textContent = "確認事項は現在準備中です。";
    puzzleList.append(note);
    updateProgress();
    return;
  }
  PUZZLES.forEach((puzzle, index) => puzzleList.append(createPuzzleRow(puzzle, index)));
  updateProgress();
}

function showLiberationSite(withTransition = true) {
  if (!innSite || !liberationSite) return;
  if (transitionTimer) window.clearTimeout(transitionTimer);

  const reveal = () => {
    innSite.hidden = true;
    liberationSite.hidden = false;
    rememberArrival();
    gungaEvent("final_open");
    document.body.classList.add("is-liberation");
    document.title = "異能解放軍 | INTERNAL NETWORK";
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute("content", "#080909");
    window.scrollTo(0, 0);
    transitionScreen.classList.remove("is-active");
    const filmScene = document.getElementById("final-film");
    if (filmScene && !filmScene.hidden) openFinalEnding(filmScene);
  };

  if (withTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    transitionScreen.classList.add("is-active");
    transitionTimer = window.setTimeout(reveal, 1100);
  } else {
    reveal();
  }
}

function setupMobileMenu() {
  if (!menuToggle || !mainNav) return;
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    mainNav.classList.toggle("is-open", !isOpen);
  });
  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuToggle.setAttribute("aria-expanded", "false");
      mainNav.classList.remove("is-open");
    });
  });
}

// GA4: 固定のイベント名とゲーム内の数値のみ。入力内容は送らない。
// タグが無効でもゲームを続行する。集計は gunga_ で検索。
function gungaEvent(name, params = {}) {
  try {
    if (typeof window.gtag === "function") window.gtag("event", "gunga_" + name, params);
  } catch (_) { /* 計測失敗時も進行を止めない */ }
}

// HTML側のアイスは完成後の再描画と新規成功を区別する。
function setupKitchenStats() {
  const panel = document.getElementById("kitchen");
  const area = document.getElementById("k-content");
  if (!panel || !area) return;
  const complete = () => !!area.querySelector('[data-do="desk"], .love-spoon');
  let done = complete();
  document.getElementById("k-open")?.addEventListener("click", () => {
    if (!panel.open) return;
    gungaEvent("ice_open");
    if (!complete()) gungaEvent("ice_start");
  });
  document.getElementById("k-reset")?.addEventListener("click", () => {
    if (!panel.open || complete()) return;
    done = false;
    gungaEvent("ice_start");
  });
  area.addEventListener("click", event => {
    if (panel.open && !done && event.target.closest('[data-do="serve"]') && complete()) {
      done = true;
      gungaEvent("ice_clear");
    }
  });
}

function initialize() {
  setupKitchenStats();
  // 旧版で保存した進行状況を引き継ぐ
  try {
    for (const key of [STORAGE_KEY, FINAL_STORAGE_KEY]) {
      const oldKey = key.replace("gungaSanso", "gunkenSanso");
      const value = localStorage.getItem(oldKey);
      if (value !== null) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
        localStorage.removeItem(oldKey);
      }
    }
  } catch (error) { console.warn(error); }
  readProgress();
  try {
    reachedFinal = localStorage.getItem(PLF_VISITED) === "1";
    visitComplete = localStorage.getItem(FINAL_STORAGE_KEY) === "cleared";
    endingAvailable = visitComplete || localStorage.getItem(GUNGA_ARCHIVE) === "1";
  } catch {}
  // 旧版では全問正解後に自動転送されていたため正解記録を引き継ぐ。
  if (endingAvailable || (PUZZLES.length && solvedIds.size === PUZZLES.length)) rememberArrival();
  if (visitComplete) rememberEnding();
  else installGuestMenu();
  renderPuzzleFields();
  setupMobileMenu();
  setupClockPuzzle();
  setupInnGames();
  document.getElementById("final-ending").addEventListener("cancel", (event) => event.preventDefault());

  for (const id of ["liberation-top", "final-feedback"]) {
    const anchor = document.getElementById(id);
    if (!anchor) continue;
    const row = document.createElement("div");
    row.style.cssText = "display:flex;justify-content:center;padding:12px;background:#101314;color:#eee7da";
    row.append(guestButton("群訝山荘に戻る", backToInn));
    if (id === "liberation-top") anchor.prepend(row);
    else anchor.after(row);
  }
  setupFinalPuzzle();
  const ending = document.getElementById("final-ending");
  ending.addEventListener("cancel", () => {
    if (!document.getElementById("final-film").hidden) backToInn();
  });
}


function renderClock() {
  hourButton.textContent = String(clockHour).padStart(2, "0");
  minuteButton.textContent = String(clockMinute).padStart(2, "0");
  hourButton.setAttribute("aria-label", `時を進める。現在 ${clockHour} 時`);
  minuteButton.setAttribute("aria-label", `分を進める。現在 ${clockMinute} 分`);
}

let clockReported = false;
function openClock() {
  clockReported = false;
  gungaEvent("clock_start");
  if (!clockModal) return;
  lastClockTrigger = document.activeElement;
  clockHour = 8;
  clockMinute = 0;
  clockFeedback.textContent = "";
  clockFeedback.classList.remove("is-success");
  renderClock();
  clockModal.hidden = false;
  clockModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("clock-open");
  hourButton.focus();
}

function closeClock() {
  if (!clockModal || clockModal.hidden) return;
  clockModal.hidden = true;
  clockModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("clock-open");
  if (lastClockTrigger && typeof lastClockTrigger.focus === "function") lastClockTrigger.focus();
}

function setupClockPuzzle() {
  if (!clockModal || !openClockButton) return;
  openClockButton.addEventListener("click", openClock);
  hourButton.addEventListener("click", () => {
    clockHour = (clockHour + 1) % 24;
    clockFeedback.textContent = "";
    clockFeedback.classList.remove("is-success");
    renderClock();
  });
  minuteButton.addEventListener("click", () => {
    clockMinute = (clockMinute + 1) % 60;
    clockFeedback.textContent = "";
    clockFeedback.classList.remove("is-success");
    renderClock();
  });
  clockOkButton.addEventListener("click", () => {
    const isConfigured = Number.isInteger(CLOCK_PUZZLE.answerHour) && Number.isInteger(CLOCK_PUZZLE.answerMinute);
    const isCorrect = isConfigured && clockHour === CLOCK_PUZZLE.answerHour && clockMinute === CLOCK_PUZZLE.answerMinute;
    if (isCorrect) {
      if (!clockReported) gungaEvent("clock_clear");
      clockReported = true;
      clockFeedback.textContent = CLOCK_PUZZLE.answerText || "確認しました。";
      clockFeedback.classList.add("is-success");
    } else {
      clockFeedback.textContent = "時刻が一致しません。";
      clockFeedback.classList.remove("is-success");
    }
  });
  clockModal.querySelectorAll("[data-clock-close]").forEach((element) => element.addEventListener("click", closeClock));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeClock();
  });
}


/* =========================
   FINAL PUZZLE
========================= */

function setupFinalPuzzle() {
  const section = document.getElementById("final-puzzle");
  const slotsContainer = document.getElementById("final-slots");
  const bank = document.getElementById("final-letter-bank");
  const checkButton = document.getElementById("final-check");
  const resetButton = document.getElementById("final-reset");
  const feedback = document.getElementById("final-feedback");

  if (!section || !slotsContainer || !bank || !checkButton || !resetButton) return;

  const slots = [...slotsContainer.querySelectorAll(".final-slot")];
  const tiles = [...bank.querySelectorAll(".final-letter")];

  let selectedTile = null;
  let draggedTile = null;

  function clearSelection() {
    tiles.forEach((tile) => tile.classList.remove("is-selected"));
    selectedTile = null;
  }

  function returnTile(slot) {
    const tileId = slot.dataset.tileId;
    if (tileId === undefined) return;

    const tile = tiles.find((item) => item.dataset.tileId === tileId);
    if (tile) {
      tile.hidden = false;
      tile.classList.remove("is-used");
    }

    delete slot.dataset.tileId;
    slot.textContent = "";
    slot.classList.remove("is-filled");
  }

  function placeTile(tile, slot) {
    if (!tile || !slot || tile.hidden) return;

    // すでに文字が入っている枠なら、前の文字を戻す
    returnTile(slot);

    // 同じ文字を別の枠に置いていた場合は、元の枠を空にする
    slots.forEach((otherSlot) => {
      if (otherSlot.dataset.tileId === tile.dataset.tileId) {
        delete otherSlot.dataset.tileId;
        otherSlot.textContent = "";
        otherSlot.classList.remove("is-filled");
      }
    });

    slot.dataset.tileId = tile.dataset.tileId;
    slot.textContent = tile.textContent;
    slot.classList.add("is-filled");

    tile.hidden = true;
    tile.classList.add("is-used");
    clearSelection();
    feedback.textContent = "";
  }

  // 文字タイルの初期設定
  tiles.forEach((tile, index) => {
    tile.dataset.tileId = String(index);

    tile.addEventListener("click", () => {
      if (tile.hidden) return;

      if (selectedTile === tile) {
        clearSelection();
        return;
      }

      clearSelection();
      selectedTile = tile;
      tile.classList.add("is-selected");
      feedback.textContent = "配置する枠を選んでください。";
    });

    tile.addEventListener("dragstart", (event) => {
      if (tile.hidden) {
        event.preventDefault();
        return;
      }

      draggedTile = tile;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", tile.dataset.tileId);
    });

    tile.addEventListener("dragend", () => {
      draggedTile = null;
    });
  });

  // 文字を入れる枠の設定
  slots.forEach((slot) => {
    slot.addEventListener("click", () => {
      if (slot.dataset.tileId !== undefined) {
        returnTile(slot);
        feedback.textContent = "文字を取り除きました。";
        return;
      }

      if (selectedTile) {
        placeTile(selectedTile, slot);
      }
    });

    slot.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    });

    slot.addEventListener("drop", (event) => {
      event.preventDefault();

      const tileId = event.dataTransfer.getData("text/plain");
      const tile = tiles.find((item) => item.dataset.tileId === tileId) || draggedTile;

      if (tile) placeTile(tile, slot);
    });
  });

  // CLEARボタン
  resetButton.addEventListener("click", () => {
    slots.forEach(returnTile);
    clearSelection();
    feedback.textContent = "";
  });

  let finalReported = false;
  // 認証
  checkButton.addEventListener("click", () => {
    const answer = slots.map((slot) => {
      if (slot.dataset.tileId === undefined) return "";
      return slot.textContent;
    }).join("");

    if (answer.length !== 8) {
      feedback.textContent = "すべての枠に文字を配置してください。";
      return;
    }

    if (answer.toUpperCase() === "CIVILIAN") {
      try {
        localStorage.setItem(FINAL_STORAGE_KEY, "cleared");
      } catch (error) {
        console.warn("FINALのクリア状態を保存できませんでした。", error);
      }

      if (!finalReported) gungaEvent("final_clear");
      finalReported = true;
      visitComplete = true;
      rememberEnding();
      feedback.textContent = "";
      showFinalSequence();
    } else {
      feedback.textContent = "認証に失敗しました。配置を確認してください。";
    }
  });

  finalReported = visitComplete;
}

function showFinalSequence() {
  const puzzle = document.getElementById("final-puzzle");
  const clearScreen = document.getElementById("final-clear-screen");
  const dabiScreen = document.getElementById("final-dabi-screen");

  if (!clearScreen || !dabiScreen) return;

  if (puzzle) puzzle.hidden = true;

  clearScreen.hidden = false;
  dabiScreen.hidden = true;
  openFinalEnding(clearScreen);
  const film = document.querySelector(".final-film-main");
  film.preload = "auto";
  film.load();

  window.setTimeout(() => {
    clearScreen.hidden = true;
    dabiScreen.hidden = false;
    openFinalEnding(dabiScreen);
  }, 3000);

  window.setTimeout(() => {
    dabiScreen.hidden = true;
    showFinalFilm();
  }, 8500);
}

function showFinalFilm() {
  const puzzle = document.getElementById("final-puzzle");
  const clearScreen = document.getElementById("final-clear-screen");
  const dabiScreen = document.getElementById("final-dabi-screen");
  const filmScene = document.getElementById("final-film");

  if (puzzle) puzzle.hidden = true;
  if (clearScreen) clearScreen.hidden = true;
  if (dabiScreen) dabiScreen.hidden = true;
  if (filmScene) {
    filmScene.hidden = false;
    if (!liberationSite.hidden) openFinalEnding(filmScene);
  }
}

function openFinalEnding(screen) {
  const ending = document.getElementById("final-ending");
  if (!ending.open) ending.showModal();
  screen.querySelector("[tabindex='-1']").focus({ preventScroll: true });
  if (screen.id === "final-film") startFinalFilm(screen);
}

function startFinalFilm(scene) {
  if (scene.dataset.started) { scene.restartFilm(); return; }
  scene.restartFilm = installFilmMenu(scene);
  scene.dataset.started = "true";

  const share = scene.querySelector(".final-share");
  const film = scene.querySelector(".final-film-main");
  const backdrop = scene.querySelector(".final-film-backdrop");
  const playButton = scene.querySelector(".final-film-play");
  backdrop.src = film.src;
  backdrop.muted = true;
  film.muted = true;

  function playFilm() {
    film.play().then(() => {
      playButton.hidden = true;
      backdrop.play().catch(() => { backdrop.hidden = true; });
    }).catch(() => {
      playButton.hidden = Boolean(film.error);
    });
  }

  playButton.addEventListener("click", playFilm);
  film.addEventListener("error", () => { playButton.hidden = true; });
  window.setTimeout(() => { share.hidden = false; }, 2000);
  playFilm();
}


// 管理者用：ブラウザの開発者コンソールで resetGungaSanso() を実行すると、進行状況を消去できます。
window.resetGungaSanso = function resetGungaSanso() {
  try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(SHEET_CLEAR_KEY); } catch (error) { console.warn(error); }
  window.location.reload();
};

function setupInnGames() {
  const sheetGame = document.getElementById("sheet-game");
  const cardGame = document.getElementById("card-game");
  if (!sheetGame || !cardGame) return;

  const startSheetGame = setupSheetGame(sheetGame);
  const resumeCardGame = setupCardGame(cardGame);
  document.querySelectorAll("[data-inn-game]").forEach((trigger) => {
    const dialog = document.getElementById(trigger.dataset.innGame);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.addEventListener("click", () => {
      dialog.showModal();
      gungaEvent(dialog === sheetGame ? "sheet_open" : "card_open");
      if (dialog === sheetGame) startSheetGame();
      else resumeCardGame();
    });
  });
}

function setupSheetGame(dialog) {
  const lines = [
    "ホークス「【もうひと眠り】とかいうから二度寝しちゃったな。……よし、これでベッドを探ったことは荼毘にバレない。アレ？」",
    "ホークス「違うな。昨夜の状態に戻さないと……クソッ、呼び出しだ」",
    "ホークスは出て行ってしまい、部屋には誰もいません。",
    "あなたは壁に潜んでいる「荼ホのシーツ交換屋さん」です。",
    "まず荼毘のためにシーツを【正しい色】に交換しましょう。",
    "次に、ホークスの隠ぺい工作のためにアイテムを昨夜と同じ位置に置きましょう。",
    "ベッドメイクができたら【完成】ボタンを押してください。"
  ];
  const original = { window: "candle", chest: "glass", "under-bed": "feather" };
  let solution = original;
  let target = "灰色";
  let shift = false;
  let count = 0;
  const openingDuration = 4800;
  const room = dialog.querySelector(".sheet-room");
  const linen = dialog.querySelector(".sheet-linen");
  const dialogue = dialog.querySelector(".sheet-dialogue");
  const line = document.getElementById("sheet-line");
  const next = dialog.querySelector(".sheet-next");
  const controls = dialog.querySelector(".sheet-controls");
  const status = document.getElementById("sheet-status");
  const description = document.getElementById("sheet-opening-description");
  const swatches = [...dialog.querySelectorAll("[data-color]")];
  const items = [...dialog.querySelectorAll("[data-item]")];
  const spots = [...room.querySelectorAll("[data-spot]")];
  const placementControls = dialog.querySelector(".sheet-placement");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const placed = new Map();
  let selected = null;
  let color = "白";
  let lineIndex = 0;
  let openingTimer;
  let sheetAnimation;

  function itemButton(key) {
    return items.find((item) => item.dataset.item === key);
  }

  function itemName(key) {
    return itemButton(key).querySelector("span").textContent;
  }

  const placementButtons = new Map(spots.map((spot) => {
    const button = document.createElement("button");
    const label = document.createElement("span");
    const detail = document.createElement("small");
    button.type = "button";
    label.textContent = spot.dataset.label;
    button.append(label, detail);
    placementControls.append(button);
    button.addEventListener("click", () => placeItem(spot.dataset.spot));
    spot.addEventListener("click", () => placeItem(spot.dataset.spot));
    return [spot.dataset.spot, detail];
  }));

  function showSpotItem(spot, key) {
    spot.querySelector("img")?.remove();
    if (key) spot.prepend(itemButton(key).querySelector("img").cloneNode());
    const detail = key ? itemName(key) : "空";
    spot.setAttribute("aria-label", `${spot.dataset.label}、${detail}`);
    placementButtons.get(spot.dataset.spot).textContent = detail;
  }

  function renderPlacements() {
    spots.forEach((spot) => showSpotItem(spot, placed.get(spot.dataset.spot)));
    const placedItems = [...placed.values()];
    items.forEach((item) => {
      const key = item.dataset.item;
      item.setAttribute("aria-pressed", String(key === selected));
      item.toggleAttribute("data-placed", placedItems.includes(key));
    });
  }

  function placeItem(key) {
    if (room.dataset.mode !== "playing") return;
    const previous = placed.get(key);
    if (selected) {
      for (const [position, item] of placed) {
        if (item === selected) placed.delete(position);
      }
      placed.set(key, selected);
      status.textContent = `${itemName(selected)}を置きました。`;
      selected = null;
    } else if (previous) {
      placed.delete(key);
      status.textContent = `${itemName(previous)}を手元に戻しました。`;
    } else {
      status.textContent = "先に置くアイテムを選んでください。";
    }
    renderPlacements();
  }

  function changeSheet(swatch, animate) {
    color = swatch.dataset.color;
    swatches.forEach((button) => {
      button.setAttribute("aria-pressed", String(button === swatch));
    });
    room.style.setProperty("--linen", swatch.style.getPropertyValue("--swatch"));
    sheetAnimation?.cancel();
    if (animate && !reducedMotion.matches) {
      sheetAnimation = linen.animate([
        { opacity: .35 },
        { opacity: .65 }
      ], { duration: 340, easing: "ease-out" });
    }
  }

  swatches.forEach((swatch) => {
    swatch.addEventListener("click", () => {
      if (color === swatch.dataset.color) return;
      changeSheet(swatch, true);
      status.textContent = `${color}のシーツに替えました。`;
    });
  });

  items.forEach((item) => {
    item.addEventListener("click", () => {
      const key = item.dataset.item;
      selected = selected === key ? null : key;
      items.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.item === selected)));
      status.textContent = selected ? `${itemName(selected)}の設置場所を選んでください。` : "";
    });
  });

  next.addEventListener("click", () => {
    if (shift) return;
    lineIndex += 1;
    line.textContent = lines[lineIndex];
    if (lineIndex !== lines.length - 1) return;
    beginPlay();
  });

  function beginPlay() {
    next.hidden = true;
    controls.hidden = false;
    room.dataset.mode = "playing";
    spots.forEach((spot) => {
      spot.removeAttribute("tabindex");
      spot.removeAttribute("aria-hidden");
    });
    swatches[0].focus({ preventScroll: true });
  }

  const success = dialog.querySelector(".sheet-success");
  const replay = dialog.querySelector(".sheet-replay");
  const heading = dialog.querySelector("h2");
  const normalTitle = heading.textContent;
  let unlocked = false;
  try { unlocked = localStorage.getItem(SHEET_CLEAR_KEY) === "1"; } catch {}
  const legend = controls.querySelector("legend");
  const clue = legend.textContent;
  const over = document.getElementById("sheet-over");
  const exit = over.querySelector("button");
  const title = over.querySelector("strong");
  over.addEventListener("cancel", event => event.preventDefault());
  exit.addEventListener("click", () => {
    over.close();
    dialog.close();
    window.scrollTo({top: 0, behavior: "instant"});
  });

  function gameOver() {
    const eye = over.querySelector(".slit");
    eye.hidden = exit.hidden = title.hidden = true;
    over.classList.remove("broken", "burning");
    over.showModal();
    gungaEvent("sheet_burn");
    // 端末のアニメーション設定に関係なく、目を表示してから炎へ進む。
    window.setTimeout(() => {
      over.classList.add("broken");
      window.setTimeout(() => {
        eye.hidden = false;
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            eye.hidden = true;
            over.classList.add("burning");
            window.setTimeout(() => {
              exit.hidden = title.hidden = false;
              exit.focus();
            }, 2280);
          }, 1400);
        }));
      }, 240);
    }, 3200);
  }

  function pick(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function newRoom() {
    target = pick(swatches.filter(s => s.dataset.color !== target)).dataset.color;
    const pool = items.map(item => item.dataset.item);
    const previous = Object.values(solution);
    // 毎回少なくとも一つは前回と違う小物を使う
    const fresh = pick(pool.filter(key => !previous.includes(key)));
    const position = pick(spots);
    pool.splice(pool.indexOf(fresh), 1);
    solution = {};
    for (const spot of spots) {
      const key = spot === position ? fresh : pick(pool);
      if (key !== fresh) pool.splice(pool.indexOf(key), 1);
      solution[spot.dataset.spot] = key;
    }
    start(true);
  }

  replay.addEventListener("click", () => {
    if (success.hidden) return;
    count = 0;
    gungaEvent("sheet_job_start");
    newRoom();
  });
  dialog.querySelector(".sheet-complete").addEventListener("click", () => {
    if (room.dataset.mode !== "playing") return;
    if (color !== target || !Object.entries(solution).every(([spot, item]) => placed.get(spot) === item)) {
      status.textContent = "昨夜と違うようです。もう一度確認しましょう。";
      return;
    }
    room.dataset.mode = "done";
    if (shift) {
      count++;
      gungaEvent("sheet_job_round_" + count);
      if (count === 3) return gameOver();
      return newRoom();
    }
    gungaEvent("sheet_clear");
    unlocked = true;
    try { localStorage.setItem(SHEET_CLEAR_KEY, "1"); } catch {}
    showClearedRoom();
  });

  function showClearedRoom() {
    window.clearTimeout(openingTimer);
    shift = false;
    count = 0;
    heading.textContent = normalTitle;
    room.dataset.mode = "done";
    selected = null;
    placed.clear();
    for (const [spot, item] of Object.entries(original)) placed.set(spot, item);
    changeSheet(swatches.find(s => s.dataset.color === "灰色"), false);
    renderPlacements();
    spots.forEach(spot => {
      spot.tabIndex = -1;
      spot.setAttribute("aria-hidden", "true");
    });
    dialogue.hidden = true;
    next.hidden = true;
    description.textContent = "昨夜と同じ状態に戻した客室。";
    controls.hidden = false;
    status.textContent = "完成！\n【light】";
    dialog.querySelector(".sheet-talk").textContent = SHEET_SUCCESS_TALK.join("\n");
    success.hidden = false;
    dialog.scrollTop = 0;
    replay.focus({preventScroll:true});
    if (dialog.scrollHeight > dialog.clientHeight) dialog.scrollTop = dialog.scrollHeight;
  }

  dialog.addEventListener("close", () => {
    if (!dialog.open) window.clearTimeout(openingTimer);
  });

  return () => {
    if (unlocked) return showClearedRoom();
    gungaEvent("sheet_start");
    return start(false);
  };
  function start(extra) {
    shift = extra;
    heading.textContent = shift ? "シーツ交換屋さん" : normalTitle;
    if (!shift) {
      target = "灰色";
      solution = original;
      count = 0;
    }
    success.hidden = true;
    legend.textContent = shift ? "覚えた色のシーツを選びましょう" : clue;
    dialog.scrollTop = 0;
    dialog.querySelector("h2").focus({ preventScroll: true });
    window.clearTimeout(openingTimer);
    placed.clear();
    selected = null;
    lineIndex = 0;
    line.textContent = "";
    status.textContent = "";
    dialogue.hidden = true;
    controls.hidden = true;
    next.hidden = false;
    changeSheet(swatches[0], false);
    renderPlacements();

    room.dataset.mode = "opening";
    room.style.setProperty("--opening-duration", `${openingDuration}ms`);
    spots.forEach((spot) => {
      spot.tabIndex = -1;
      spot.setAttribute("aria-hidden", "true");
      showSpotItem(spot, solution[spot.dataset.spot]);
    });
    if (shift) {
      changeSheet(swatches.find(s => s.dataset.color === target), false);
      dialogue.hidden = false;
      next.hidden = true;
      line.textContent = (count ? "交換完了！　" : "") + (count + 1) + "日目　シーツの色と小物の位置を覚えましょう。";
      room.dataset.mode = "preview";
      description.textContent = target + "のシーツ。" + spots.map(s => s.dataset.label + "に" + itemName(solution[s.dataset.spot])).join("、");
    } else description.textContent = "薄暗い部屋。窓際には青い炎のアロマキャンドル、チェストの上には氷の入ったグラス、ベッドの下にはホークスの羽根があります。";
    openingTimer = window.setTimeout(() => {
      if (!dialog.open) return;
      room.dataset.mode = "dialogue";
      renderPlacements();
      dialogue.hidden = false;
      if (shift) {
        changeSheet(swatches[0], false);
        description.textContent = "";
        line.textContent = (count + 1) + "日目　昨夜と同じ状態に戻しましょう。";
        return beginPlay();
      }
      line.textContent = lines[0];
      next.focus({ preventScroll: true });
    }, openingDuration);
  };
}

function setupCardGame(dialog) {
  const play = dialog.querySelector(".inn-card-play");
  const help = dialog.querySelector(".inn-game-help");
  const deck = dialog.querySelector(".inn-deck");
  const instruction = document.getElementById("card-instruction");
  const status = document.getElementById("card-status");
  const score = dialog.querySelector(".inn-card-score");
  const choicePanel = dialog.querySelector(".inn-pair-choice");
  const keep = dialog.querySelector(".inn-pair-up");
  const flipBack = dialog.querySelector(".inn-pair-down");
  const actions = dialog.querySelector(".inn-card-actions");
  const reset = dialog.querySelector(".inn-deck-reset");
  const check = dialog.querySelector(".inn-card-check");
  const scene = dialog.querySelector(".inn-card-scene");
  const sceneLine = dialog.querySelector(".inn-card-scene-line");
  const startDuel = dialog.querySelector(".inn-card-start");
  const retry = dialog.querySelector(".inn-card-retry");
  const retryEasy = dialog.querySelector(".inn-card-retry-easy");
  const keyword = dialog.querySelector(".inn-card-keyword");
  const patterns = [...dialog.querySelectorAll("template[data-card-art]")];
  const arrangeInstruction = "荼毘「そろったペアは表のままにするか、裏返すか選べ」\n　　「俺の【記憶を確かめたい】絵柄だけ表にして見せろ」";
  const remembered = new Map();
  let cards = [];
  let phase = "arrange";
  let memoryLimit = 3;
  let actor = "you";
  let points = { you: 0, dabi: 0 };
  let first = null;
  let choice = null;
  let scheduled = null;
  let timer = null;

  function resume() {
    if (!scheduled || timer !== null || !dialog.open) return;
    timer = window.setTimeout(() => {
      timer = null;
      if (!dialog.open) return;
      const { action } = scheduled;
      scheduled = null;
      action();
    }, scheduled.delay);
  }

  function wait(action, delay) {
    scheduled = { action, delay };
    resume();
  }

  function updateArrangeControls() {
    check.disabled = Boolean(first || choice || scheduled);
    choicePanel.hidden = !choice;
  }

  function showCard(card, state) {
    card.dataset.state = state;
    const label = state === "down" ? "裏向き" : card.dataset.pattern;
    const owner = { kept: "、表に残したペア", you: "、あなたのペア", dabi: "、荼毘のペア" }[state] || "";
    card.setAttribute("aria-label", `カード${card.dataset.position}、${label}${owner}`);
    card.setAttribute("aria-disabled", String(state === "you" || state === "dabi"));
  }

  function samePattern(left, right) {
    return left.dataset.pattern === right.dataset.pattern;
  }

  function revealForChoice(pair) {
    choice = pair;
    pair.forEach((card) => showCard(card, "open"));
    updateArrangeControls();
    status.textContent = pair[0].dataset.pattern;
    keep.focus({ preventScroll: true });
    choicePanel.scrollIntoView({ block: "nearest" });
  }

  function commitChoice(state) {
    if (!choice) return;
    const pair = choice;
    choice = null;
    pair.forEach((card) => showCard(card, state));
    updateArrangeControls();
    pair[0].focus({ preventScroll: true });
  }

  function arrange(card) {
    if (choice || scheduled) return;
    if (instruction.textContent !== arrangeInstruction) instruction.textContent = arrangeInstruction;
    if (card === first) {
      showCard(card, "down");
      first = null;
      status.textContent = "";
    } else if (!first && card.dataset.state === "kept") {
      revealForChoice(cards.filter((other) => samePattern(card, other)));
      return;
    } else if (card.dataset.state === "down") {
      showCard(card, "open");
      status.textContent = card.dataset.pattern;
      if (!first) {
        first = card;
      } else {
        const pair = [first, card];
        first = null;
        if (samePattern(...pair)) {
          revealForChoice(pair);
          return;
        }
        wait(() => {
          pair.forEach((item) => showCard(item, "down"));
          updateArrangeControls();
        }, 900);
      }
    }
    updateArrangeControls();
  }

  function openScene(message) {
    play.hidden = true;
    scene.hidden = false;
    sceneLine.textContent = message;
    sceneLine.focus();
  }

  function renderScore() {
    const turn = actor === "you" ? "あなた" : "荼毘";
    score.textContent = `あなた ${points.you}組　／　荼毘 ${points.dabi}組　｜　${turn}の番`;
  }

  function finishDuel() {
    phase = "result";
    const lost = points.you < points.dabi;
    const mode = memoryLimit === 1 ? "easy" : "normal";
    const outcome = lost ? "dabi_win" : points.you === points.dabi ? "draw" : "player_win";
    gungaEvent("duel_" + mode + "_" + outcome, {player_pairs: points.you, dabi_pairs: points.dabi});
    if (!lost) gungaEvent("duel_clear", {difficulty: mode});
    help.hidden = lost;
    retry.hidden = !lost;
    retryEasy.hidden = !lost;
    openScene(lost ? "GAME OVER" : "強ェな、お前");
    if (!lost) wait(() => { keyword.textContent = "【angel】"; }, 1000);
  }

  function remember(card) {
    // 荼毘が判断に使えるのは、直近で実際に表になった札だけ。
    remembered.delete(card);
    remembered.set(card, card.dataset.pattern);
    if (remembered.size > memoryLimit) remembered.delete(remembered.keys().next().value);
  }

  function turnOver(card) {
    showCard(card, "open");
    remember(card);
  }

  function resolveTurn(left, right) {
    if (samePattern(left, right)) {
      showCard(left, actor);
      showCard(right, actor);
      remembered.delete(left);
      remembered.delete(right);
      points[actor] += 1;
      renderScore();
      if (points.you + points.dabi === patterns.length) {
        wait(finishDuel, 650);
        return;
      }
    } else {
      showCard(left, "down");
      showCard(right, "down");
      actor = actor === "you" ? "dabi" : "you";
      if (actor === "dabi") status.textContent = "";
      renderScore();
    }
    if (actor === "dabi") wait(dabiTurn, 650);
  }

  function playerTurn(card) {
    if (actor !== "you" || scheduled || card.dataset.state !== "down") return;
    turnOver(card);
    status.textContent = card.dataset.pattern;
    if (!first) {
      first = card;
      return;
    }
    const left = first;
    first = null;
    wait(() => resolveTurn(left, card), 850);
  }

  function dabiTurn() {
    const down = () => cards.filter((card) => card.dataset.state === "down");
    const knownMate = (card, available) => {
      const seen = remembered.get(card);
      return seen && available.find((other) => other !== card && remembered.get(other) === seen);
    };
    const explore = (available) => {
      const unknown = available.filter((card) => !remembered.has(card));
      const pool = unknown.length ? unknown : available;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const available = down();
    const left = available.find((card) => knownMate(card, available)) || explore(available);
    turnOver(left);
    wait(() => {
      const remaining = down();
      const right = knownMate(left, remaining) || explore(remaining);
      turnOver(right);
      wait(() => resolveTurn(left, right), 850);
    }, 620);
  }

  function deal(mode) {
    window.clearTimeout(timer);
    timer = null;
    scheduled = null;
    first = null;
    choice = null;
    phase = mode;
    actor = "you";
    points = { you: 0, dabi: 0 };
    remembered.clear();
    const order = [...patterns, ...patterns];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    cards = order.map((pattern, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "inn-playing-card";
      card.dataset.pattern = pattern.dataset.cardArt;
      card.dataset.goal = String(pattern.hasAttribute("data-goal"));
      card.dataset.position = index + 1;
      card.append(pattern.content.cloneNode(true));
      showCard(card, "down");
      card.addEventListener("click", () => {
        if (phase === "arrange") arrange(card);
        else if (phase === "duel") playerTurn(card);
      });
      return card;
    });
    deck.replaceChildren(...cards);
    updateArrangeControls();
    const duel = mode === "duel";
    play.hidden = false;
    help.hidden = false;
    scene.hidden = true;
    startDuel.hidden = true;
    retry.hidden = true;
    retryEasy.hidden = true;
    keyword.textContent = "";
    actions.hidden = duel;
    score.hidden = !duel;
    renderScore();
    instruction.textContent = duel
      ? "同じ柄を2枚そろえろ。ペアを取ったら続けてめくれる。"
      : arrangeInstruction;
    status.textContent = "";
  }

  keep.addEventListener("click", () => commitChoice("kept"));
  flipBack.addEventListener("click", () => commitChoice("down"));
  check.addEventListener("click", () => {
    if (phase !== "arrange" || first || choice || scheduled) return;
    const correct = cards.every((card) =>
      (card.dataset.state === "kept") === (card.dataset.goal === "true"));
    if (!correct) {
      instruction.textContent = "……表にする柄を、もう一度考えてみろ。";
      return;
    }
    phase = "intro";
    gungaEvent("card_clear");
    startDuel.hidden = false;
    openScene("あァお前、覚えてるんだな。じゃあ、もう一度やろうぜ、神経衰弱");
  });
  function beginDuel(easy = false) {
    memoryLimit = easy ? 1 : 3;
    const retrying = phase === "result";
    deal("duel");
    const mode = easy ? "easy" : "normal";
    gungaEvent("duel_" + mode + "_start");
    if (retrying) gungaEvent("duel_" + mode + "_retry");
    if (easy) instruction.textContent = `イージーモード。${instruction.textContent}`;
    cards[0].focus();
  }

  startDuel.addEventListener("click", () => beginDuel());
  retry.addEventListener("click", () => beginDuel());
  retryEasy.addEventListener("click", () => beginDuel(true));
  reset.addEventListener("click", () => {
    deal("arrange");
    gungaEvent("card_start");
    cards[0].focus();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    window.clearTimeout(timer);
    timer = null;
  });
  deal("arrange");
  // 初期配札はページ読込時。実際に開くまで開始として数えない。
  let opened = false;
  return () => {
    if (!opened) gungaEvent("card_start");
    opened = true;
    resume();
  };
}

// 常設版：周回の進み具合とは独立して、鑑賞権を保存する。
const PLF_VISITED = "gungaSansoReachedFinal_v1";
let reachedFinal = false;
function rememberArrival() {
  reachedFinal = true;
  try { localStorage.setItem(PLF_VISITED, "1"); } catch {}
}
const GUNGA_ARCHIVE = "gungaSansoEndingUnlocked_v1";
const innTitle = document.title;
const innTheme = document.querySelector('meta[name="theme-color"]')?.content;
let endingAvailable = false;
let pendingFinal;

function rememberEnding() {
  endingAvailable = true;
  try { localStorage.setItem(GUNGA_ARCHIVE, "1"); } catch {}
  installGuestMenu();
}

function guestButton(label, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.style.cssText = "font:inherit;font-size:14px;letter-spacing:.04em;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:9px 13px;cursor:pointer;min-height:44px";
  b.addEventListener("click", action);
  return b;
}

function restartVisit() {
  if (!confirm("完全に初めからプレイしますか？\n４問の正解、異能解放軍への到達、クリア記録、EDの再生権、シーツ交換屋さんの解放をすべてリセットします。元には戻せません。")) return;
  try {
    for (const key of [STORAGE_KEY, FINAL_STORAGE_KEY, GUNGA_ARCHIVE, PLF_VISITED, SHEET_CLEAR_KEY]) {
      localStorage.removeItem(key);
    }
  } catch {
    alert("保存データを更新できませんでした。ブラウザの保存設定をご確認ください。");
    return;
  }
  window.clearTimeout(pendingFinal);
  window.clearTimeout(transitionTimer);
  history.replaceState(null, "", location.pathname + location.search);
  window.scrollTo(0, 0);
  window.location.reload();
}

function backToInn() {
  const film = document.getElementById("final-film");
  film.querySelectorAll("video").forEach(v => v.pause());
  film.hidden = true;
  const dialog = document.getElementById("final-ending");
  if (dialog.open) dialog.close();
  liberationSite.hidden = true;
  innSite.hidden = false;
  document.body.classList.remove("is-liberation");
  document.title = innTitle;
  if (innTheme != null) document.querySelector('meta[name="theme-color"]').content = innTheme;
  document.getElementById("final-puzzle").hidden = false;
  installGuestMenu();
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  window.scrollTo(0, 0);
  document.querySelector("#gunga-guest-menu button")?.focus({preventScroll:true});
}

function installGuestMenu() {
  if (!reachedFinal) return;
  let menu = document.getElementById("gunga-guest-menu");
  if (!menu) {
    menu = document.createElement("nav");
    menu.id = "gunga-guest-menu";
    menu.setAttribute("aria-label", "謎解きメニュー");
    menu.style.cssText = "display:flex;flex-wrap:wrap;justify-content:center;gap:10px;padding:18px 10px;color:#f9f5e6;background:#193f36";
    document.getElementById("top").after(menu);
  }
  menu.replaceChildren();
  if (endingAvailable) {
    menu.append(guestButton("初めからプレイ", restartVisit),
      guestButton("エンディングを見る", () => {
        window.clearTimeout(pendingFinal);
        window.clearTimeout(transitionTimer);
        transitionScreen.classList.remove("is-active");
        innSite.hidden = true;
        liberationSite.hidden = false;
        document.body.classList.add("is-liberation");
        showFinalFilm();
      }));
  }
  if (reachedFinal) {
    const resume = guestButton(endingAvailable ? "異能解放軍サイトへ" : "最終問題へ進む", () => showLiberationSite(false));
    resume.dataset.resume = "1";
    menu.prepend(resume);
  }
}

function installFilmMenu(scene) {
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;z-index:2147483646;top:0;left:0;right:0;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;background:rgba(8,14,16,.88);color:#fff;padding:calc(6px + env(safe-area-inset-top,0px)) 4px 6px";
  const replay = () => {
    scene.querySelectorAll("video").forEach(v => {
      v.currentTime = 0;
      v.play().catch(() => {scene.querySelector(".final-film-play").hidden = false;});
    });
  };
  bar.append(guestButton("初めからプレイ", restartVisit), guestButton("群訝山荘に戻る", backToInn), guestButton("EDをもう一度見る", replay));
  for (const b of bar.children) b.style.cssText += ";font-size:13px;padding:6px 8px;letter-spacing:0";
  scene.append(bar);
  return replay;
}
let visitComplete = false;

initialize();
// 客室案内から校正ゲームへ
;(() => {
  function installNotice() {
    const rule = Array.from(document.querySelectorAll('li')).find(li =>
      /[8８]階.*スタッフ専用/.test(li.textContent.replace(/\s/g,'')));
    if (!rule || document.getElementById('guest-alert')) return;
    const row = document.createElement('li');
    row.innerHTML = '館内で<button type="button" id="guest-alert-open" aria-haspopup="dialog" aria-controls="guest-alert">不審人物</button>を見かけた際は、速やかにフロントまでお知らせください。';
    const dialog = document.createElement('dialog');
    dialog.id = 'guest-alert';
    dialog.setAttribute('aria-labelledby','guest-alert-title');
    dialog.innerHTML = `<div>
      <h2 id="guest-alert-title">不審人物に関するお知らせ</h2>
      <p>現在、館内にて不審人物の目撃情報が相次いでおります。<br>お客様と大変よく似た姿をしているため、間違えて部屋に招き入れないようご注意ください。</p>
      <a href="./chabi-game.html" target="_blank" rel="noopener">茶毘を捕まえろ ↗</a>
<div style="font-size:12px;color:#777;margin-top:8px;text-align:center;">
  ※別タブで開きます
</div>
      <button type="button" autofocus>閉じる</button>
    </div>`;
    const style = document.createElement('style');
    style.textContent = `
      #guest-alert-open,#guest-alert button{display:inline;appearance:none;background:transparent;color:inherit;border:0;border-radius:0;box-shadow:none;padding:0;margin:0;font:inherit;letter-spacing:inherit;width:auto;min-height:0;cursor:pointer;text-decoration:underline;text-underline-offset:.23em}
      #guest-alert{position:fixed;inset:0;margin:auto;padding:0;border:0;background:#fffaf0;color:#29382f;width:min(90vw,440px);max-height:88vh;overflow:auto;overscroll-behavior:contain;box-shadow:0 16px 54px #0004;text-align:center}
      #guest-alert:not([open]){display:none}
      #guest-alert::backdrop{background:rgba(12,22,22,.68)}
      #guest-alert>div{padding:clamp(20px,6vw,36px);border-top:4px solid #374f47}
      #guest-alert h2{font:600 clamp(17px,4.7vw,21px)/1.6 "Yu Mincho",serif;letter-spacing:.03em;margin:0;color:inherit}
      #guest-alert p{font:16px/1.95 serif;text-align:left;margin:20px 0;color:inherit}
      #guest-alert a{display:block;background:#314f43;color:#fff;padding:14px;text-decoration:none;font:600 17px/1.5 serif;letter-spacing:.08em}
      #guest-alert button{margin-top:12px;font-size:14px;padding:8px}
    `;
    document.head.append(style);
    document.body.append(dialog);
    rule.after(row);
    row.querySelector('button').onclick = () => dialog.showModal();
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.querySelector('a').onclick = () => dialog.close();
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',installNotice,{once:true});
  else installNotice();
})();
