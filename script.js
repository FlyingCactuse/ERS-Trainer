// ERS Online
// Uses plain browser JavaScript. No Node, React, or npm needed.

// -----------------------------
// Cards
// -----------------------------

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const SUITS = [
  { symbol: "♠", color: "black", name: "spades" },
  { symbol: "♥", color: "red", name: "hearts" },
  { symbol: "♦", color: "red", name: "diamonds" },
  { symbol: "♣", color: "black", name: "clubs" }
];

const FACE_VALUES = {
  J: 1,
  Q: 2,
  K: 3,
  A: 4
};

// -----------------------------
// DOM elements
// -----------------------------

const cardImage = document.getElementById("cardImage");
const gameMessage = document.getElementById("gameMessage");
const turnBadge = document.getElementById("turnBadge");

const playerCount = document.getElementById("playerCount");
const cpuCount = document.getElementById("cpuCount");
const pileCount = document.getElementById("pileCount");

const slapBtn = document.getElementById("slapBtn");
const playPauseBtn = document.getElementById("playPauseBtn");
const newGameBtn = document.getElementById("newGameBtn");
const resetStatsBtn = document.getElementById("resetStatsBtn");

const timePlayed = document.getElementById("timePlayed");
const correctSlaps = document.getElementById("correctSlaps");
const falseSlaps = document.getElementById("falseSlaps");
const averageReaction = document.getElementById("averageReaction");
const bestReaction = document.getElementById("bestReaction");

const recentPile = document.getElementById("recentPile");

// -----------------------------
// Game state
// -----------------------------

let playerHand = [];
let cpuHand = [];
let pile = [];

let currentTurn = "you";
let running = false;
let gameOver = false;

let dealTimer = null;
let cpuSlapTimer = null;

let pendingSlap = null;
let challenge = null;

let sessionStartedAt = null;

let stats = loadStats();

// -----------------------------
// Setup
// -----------------------------

newGame();
setInterval(updateStatsDisplay, 1000);

// -----------------------------
// Main controls
// -----------------------------

function newGame() {
  pauseGame();

  const deck = shuffle(makeDeck());

  playerHand = deck.slice(0, 26);
  cpuHand = deck.slice(26);
  pile = [];

  currentTurn = "you";
  pendingSlap = null;
  challenge = null;
  gameOver = false;

  cardImage.src = createCardBackImage();
  cardImage.alt = "Card back";

  gameMessage.textContent = "Press Play to start.";
  turnBadge.textContent = "Your turn";
  playPauseBtn.textContent = "Play";

  updateDisplay();
}

function playGame() {
  if (gameOver) {
    newGame();
  }

  if (running) {
    return;
  }

  running = true;
  sessionStartedAt = Date.now();
  playPauseBtn.textContent = "Pause";

  gameMessage.textContent = "Game running. Slap sevens and sandwiches.";
  scheduleNextDeal(450);
}

function pauseGame() {
  if (!running) {
    return;
  }

  running = false;
  playPauseBtn.textContent = "Play";

  clearTimeout(dealTimer);
  clearTimeout(cpuSlapTimer);

  saveSessionTime();

  gameMessage.textContent = "Paused.";
  updateStatsDisplay();
}

function togglePlayPause() {
  if (running) {
    pauseGame();
  } else {
    playGame();
  }
}

// -----------------------------
// Dealing logic
// -----------------------------

function scheduleNextDeal(delay) {
  clearTimeout(dealTimer);

  dealTimer = setTimeout(function () {
    dealOneCard();

    if (running && !gameOver) {
      scheduleNextDeal(950);
    }
  }, delay);
}

function dealOneCard() {
  if (!running || gameOver) {
    return;
  }

  pendingSlap = null;
  clearTimeout(cpuSlapTimer);

  const hand = currentTurn === "you" ? playerHand : cpuHand;

  if (hand.length === 0) {
    endGame(otherPlayer(currentTurn));
    return;
  }

  const card = hand.shift();

  pile.push({
    ...card,
    playedBy: currentTurn
  });

  showCard(card);

  const slapRule = getSlapRule();

  if (slapRule) {
    createSlapOpportunity(slapRule);
  }

  handleChallengeAfterCard(card);

  updateDisplay();
}

function handleChallengeAfterCard(card) {
  const cardFaceValue = FACE_VALUES[card.rank];

  if (cardFaceValue) {
    const challengedPlayer = otherPlayer(currentTurn);

    challenge = {
      faceOwner: currentTurn,
      challengedPlayer: challengedPlayer,
      cardsLeft: cardFaceValue
    };

    currentTurn = challengedPlayer;

    gameMessage.textContent =
      playerName(challenge.faceOwner) +
      " played " +
      card.rank +
      ". " +
      playerName(challengedPlayer) +
      " has " +
      cardFaceValue +
      " chance" +
      (cardFaceValue === 1 ? "" : "s") +
      " to answer.";

    return;
  }

  if (challenge && currentTurn === challenge.challengedPlayer) {
    challenge.cardsLeft--;

    if (challenge.cardsLeft <= 0) {
      const winner = challenge.faceOwner;

      takePile(winner);

      gameMessage.textContent =
        playerName(winner) + " takes the pile from the face-card challenge.";

      challenge = null;
      currentTurn = winner;

      return;
    }

    gameMessage.textContent =
      playerName(challenge.challengedPlayer) +
      " has " +
      challenge.cardsLeft +
      " chance" +
      (challenge.cardsLeft === 1 ? "" : "s") +
      " left.";
  } else if (!challenge) {
    currentTurn = otherPlayer(currentTurn);
  }
}

// -----------------------------
// Slap rules
// -----------------------------

function getSlapRule() {
  const newest = pile[pile.length - 1];
  const thirdNewest = pile[pile.length - 3];

  if (!newest) {
    return null;
  }

  // Sevens rule
  if (newest.rank === "7") {
    return "Seven";
  }

  // Sandwich rule
  // Example: 4, Q, 4
  if (thirdNewest && newest.rank === thirdNewest.rank) {
    return "Sandwich";
  }

  return null;
}

function createSlapOpportunity(ruleName) {
  pendingSlap = {
    ruleName: ruleName,
    shownAt: performance.now(),
    resolved: false
  };

  gameMessage.textContent = ruleName + "! Slap!";

  const cpuDelay = randomNumber(520, 920);

  cpuSlapTimer = setTimeout(function () {
    if (!pendingSlap || pendingSlap.resolved || !running) {
      return;
    }

    pendingSlap.resolved = true;

    stats.cpuSlaps++;
    saveStats();

    takePile("cpu");
    gameMessage.textContent = "Computer slapped the " + ruleName + " first.";
    updateDisplay();
  }, cpuDelay);
}

function slap() {
  if (!running || gameOver) {
    return;
  }

  if (pendingSlap && !pendingSlap.resolved) {
    pendingSlap.resolved = true;

    clearTimeout(cpuSlapTimer);

    const reaction = Math.round(performance.now() - pendingSlap.shownAt);

    stats.correctSlaps++;
    stats.totalReactionMs += reaction;

    if (stats.bestReactionMs === null || reaction < stats.bestReactionMs) {
      stats.bestReactionMs = reaction;
    }

    saveStats();

    takePile("you");

    gameMessage.textContent =
      "You slapped the " +
      pendingSlap.ruleName +
      " in " +
      reaction +
      " ms.";

    pendingSlap = null;
    updateDisplay();
    return;
  }

  falseSlapPenalty();
}

function falseSlapPenalty() {
  stats.falseSlaps++;
  saveStats();

  if (playerHand.length > 0) {
    const burnedCard = playerHand.shift();

    pile.push({
      ...burnedCard,
      playedBy: "you"
    });

    gameMessage.textContent = "False slap. You burned one card to the pile.";
  } else {
    gameMessage.textContent = "False slap.";
  }

  updateDisplay();
}

// -----------------------------
// Pile and winning
// -----------------------------

function takePile(winner) {
  clearTimeout(cpuSlapTimer);

  const cardsOnly = pile.map(function (card) {
    return {
      rank: card.rank,
      suit: card.suit,
      color: card.color,
      label: card.label
    };
  });

  if (winner === "you") {
    playerHand.push(...cardsOnly);
  } else {
    cpuHand.push(...cardsOnly);
  }

  pile = [];
  pendingSlap = null;
  challenge = null;
  currentTurn = winner;

  if (playerHand.length === 52) {
    endGame("you");
  }

  if (cpuHand.length === 52) {
    endGame("cpu");
  }
}

function endGame(winner) {
  gameOver = true;
  running = false;

  clearTimeout(dealTimer);
  clearTimeout(cpuSlapTimer);

  saveSessionTime();

  playPauseBtn.textContent = "Play";

  if (winner === "you") {
    gameMessage.textContent = "You win the game.";
  } else {
    gameMessage.textContent = "Computer wins the game.";
  }

  updateDisplay();
}

// -----------------------------
// Display
// -----------------------------

function showCard(card) {
  cardImage.src = createCardImage(card);
  cardImage.alt = card.label;

  cardImage.classList.remove("pop");

  requestAnimationFrame(function () {
    cardImage.classList.add("pop");
  });
}

function updateDisplay() {
  playerCount.textContent = playerHand.length;
  cpuCount.textContent = cpuHand.length;
  pileCount.textContent = pile.length;

  turnBadge.textContent = currentTurn === "you" ? "Your turn" : "Computer turn";

  recentPile.innerHTML = "";

  const lastCards = pile.slice(-8);

  for (const card of lastCards) {
    const image = document.createElement("img");

    image.src = createMiniCardImage(card);
    image.alt = card.label;
    image.className = "mini-card";

    recentPile.appendChild(image);
  }

  updateStatsDisplay();
}

function updateStatsDisplay() {
  const totalTime = getTotalTimePlayed();

  timePlayed.textContent = formatLongTime(totalTime);
  correctSlaps.textContent = stats.correctSlaps;
  falseSlaps.textContent = stats.falseSlaps;

  if (stats.correctSlaps > 0) {
    averageReaction.textContent =
      Math.round(stats.totalReactionMs / stats.correctSlaps) + " ms";
  } else {
    averageReaction.textContent = "—";
  }

  if (stats.bestReactionMs === null) {
    bestReaction.textContent = "—";
  } else {
    bestReaction.textContent = stats.bestReactionMs + " ms";
  }
}

// -----------------------------
// Card images
// -----------------------------

function createCardImage(card) {
  const suitColor = card.color === "red" ? "#dc2626" : "#020617";
  const label = card.rank + card.suit;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="330" height="462" viewBox="0 0 330 462">
      <defs>
        <linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#e2e8f0"/>
        </linearGradient>
      </defs>

      <rect x="8" y="8" width="314" height="446" rx="28" fill="url(#cardBg)" stroke="#cbd5e1" stroke-width="4"/>

      <text x="32" y="54" font-family="Arial" font-size="36" font-weight="900" fill="${suitColor}">
        ${escapeSvg(label)}
      </text>

      <text x="298" y="410" font-family="Arial" font-size="36" font-weight="900" text-anchor="end" fill="${suitColor}" transform="rotate(180 298 410)">
        ${escapeSvg(label)}
      </text>

      <text x="165" y="200" font-family="Arial" font-size="125" font-weight="900" text-anchor="middle" fill="${suitColor}">
        ${escapeSvg(card.suit)}
      </text>

      <text x="165" y="302" font-family="Arial" font-size="82" font-weight="900" text-anchor="middle" fill="${suitColor}">
        ${escapeSvg(card.rank)}
      </text>
    </svg>
  `;

  return svgToDataUrl(svg);
}

function createMiniCardImage(card) {
  const suitColor = card.color === "red" ? "#dc2626" : "#020617";
  const label = card.rank + card.suit;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="80" height="112" viewBox="0 0 80 112">
      <rect x="3" y="3" width="74" height="106" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <text x="40" y="43" font-family="Arial" font-size="24" font-weight="900" text-anchor="middle" fill="${suitColor}">
        ${escapeSvg(card.suit)}
      </text>
      <text x="40" y="76" font-family="Arial" font-size="24" font-weight="900" text-anchor="middle" fill="${suitColor}">
        ${escapeSvg(card.rank)}
      </text>
    </svg>
  `;

  return svgToDataUrl(svg);
}

function createCardBackImage() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="330" height="462" viewBox="0 0 330 462">
      <defs>
        <linearGradient id="back" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1d4ed8"/>
          <stop offset="100%" stop-color="#0f766e"/>
        </linearGradient>
        <pattern id="pattern" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="14" cy="14" r="5" fill="rgba(255,255,255,0.25)" />
        </pattern>
      </defs>

      <rect x="8" y="8" width="314" height="446" rx="28" fill="url(#back)" stroke="#bfdbfe" stroke-width="4"/>
      <rect x="28" y="28" width="274" height="406" rx="22" fill="url(#pattern)" opacity="0.75"/>
      <text x="165" y="235" font-family="Arial" font-size="58" font-weight="900" text-anchor="middle" fill="#ffffff">
        ERS
      </text>
    </svg>
  `;

  return svgToDataUrl(svg);
}

function svgToDataUrl(svg) {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.trim());
}

function escapeSvg(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// -----------------------------
// Helpers
// -----------------------------

function makeDeck() {
  const deck = [];

  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        rank: rank,
        suit: suit.symbol,
        color: suit.color,
        label: rank + suit.symbol
      });
    }
  }

  return deck;
}

function shuffle(cards) {
  const copy = [...cards];

  for (let i = copy.length - 1; i > 0; i--) {
    const randomIndex = Math.floor(Math.random() * (i + 1));
    const oldValue = copy[i];

    copy[i] = copy[randomIndex];
    copy[randomIndex] = oldValue;
  }

  return copy;
}

function otherPlayer(player) {
  return player === "you" ? "cpu" : "you";
}

function playerName(player) {
  return player === "you" ? "You" : "Computer";
}

function randomNumber(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

// -----------------------------
// Time and stats saving
// -----------------------------

function loadStats() {
  const saved = localStorage.getItem("ers-online-stats");

  if (saved) {
    return JSON.parse(saved);
  }

  return {
    totalTimeMs: 0,
    correctSlaps: 0,
    falseSlaps: 0,
    totalReactionMs: 0,
    bestReactionMs: null,
    cpuSlaps: 0
  };
}

function saveStats() {
  localStorage.setItem("ers-online-stats", JSON.stringify(stats));
}

function saveSessionTime() {
  if (!sessionStartedAt) {
    return;
  }

  stats.totalTimeMs += Date.now() - sessionStartedAt;
  sessionStartedAt = null;

  saveStats();
}

function getTotalTimePlayed() {
  let total = stats.totalTimeMs;

  if (running && sessionStartedAt) {
    total += Date.now() - sessionStartedAt;
  }

  return total;
}

function formatLongTime(milliseconds) {
  const totalMinutes = Math.floor(milliseconds / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return hours + "h " + minutes + "m";
  }

  return minutes + "m";
}

function resetStats() {
  const confirmed = confirm("Reset all saved stats?");

  if (!confirmed) {
    return;
  }

  stats = {
    totalTimeMs: 0,
    correctSlaps: 0,
    falseSlaps: 0,
    totalReactionMs: 0,
    bestReactionMs: null,
    cpuSlaps: 0
  };

  saveStats();
  updateStatsDisplay();

  gameMessage.textContent = "Stats reset.";
}

// -----------------------------
// Event listeners
// -----------------------------

playPauseBtn.addEventListener("click", togglePlayPause);
newGameBtn.addEventListener("click", newGame);
slapBtn.addEventListener("click", slap);
resetStatsBtn.addEventListener("click", resetStats);

document.addEventListener("keydown", function (event) {
  if (event.code === "Space") {
    event.preventDefault();
    slap();
  }
});