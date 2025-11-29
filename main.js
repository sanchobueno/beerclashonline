// ========================================
// main.js NOVO — 100% reescrito
// ========================================

/* ===========================
     POPUP BONITÃO
=========================== */

function showPopup(message, callback = null) {
    const overlay = document.getElementById("popup-overlay");
    const msg = document.getElementById("popup-message");
    const okBtn = document.getElementById("popup-ok");

    msg.textContent = message;
    overlay.classList.remove("popup-hidden");

    okBtn.onclick = () => {
        overlay.classList.add("popup-hidden");
        if (callback) callback();
    };
}

function showSacrificeOverlay() {
    document.getElementById("sacrifice-overlay")
        .classList.remove("popup-hidden");
}

function hideSacrificeOverlay() {
    document.getElementById("sacrifice-overlay")
        .classList.add("popup-hidden");
}

function finishBoardSacrificeIfNeeded() {
    if (game.player.board.length > game.player.boardLimit) return;

    game.boardSacrificeMode = false;
    hideSacrificeOverlay();
}

/* ------------------ carregar cartas ------------------ */
async function loadCards() {
    try {
        const res = await fetch("cards/cards.json");
        const data = await res.json();
        return data;
    } catch (err) {
        console.error("Erro ao carregar cards/cards.json:", err);
        return [];
    }
}

/* ------------------ estado do jogo ------------------ */
let game = {
    player: {
        deck: [],
        hand: [],
        board: [],
        graveyard: [],
        exile: []
    },
    turn: {
        currentPhase: "draw",
        phaseOrder: ["draw", "service", "assign", "combat", "end"],
        servicePlays: 0
    },
    boardLimit: 6,
    boardSacrificeMode: false
};

/* ------------------ inicialização ------------------ */
window.addEventListener("DOMContentLoaded", () => {
    startGame();
});

/* ------------------ startGame ------------------ */
async function startGame() {
    const allCards = await loadCards();

    game.player.deck = shuffle(allCards).slice(0, 20);

    for (let i = 0; i < 5; i++) {
        drawCard();
    }

    const nextBtn = document.getElementById("next-phase-btn");
    if (nextBtn) nextBtn.addEventListener("click", nextPhase);

    renderAllZones();
    setupDropZones();
    updateTurnUI();
}

/* ------------------ utils ------------------ */
function shuffle(array) {
    return array
        .map(v => ({ v, k: Math.random() }))
        .sort((a, b) => a.k - b.k)
        .map(x => x.v);
}

/* ------------------ compra ------------------ */
function drawCard() {
    if (game.player.deck.length === 0) return;
    game.player.hand.push(game.player.deck.pop());
    renderAllZones();
}

/* ------------------ renderização ------------------ */
function renderZone(arr, id) {
    const zone = document.getElementById(id);
    if (!zone) return;

    zone.innerHTML = "";

    arr.forEach((card, index) => {
        const div = document.createElement("div");
        div.className = "card";

        div.innerHTML = `
            <h3>${card.name}</h3>
            <small>${card.type}</small>
            <p>ABV: ${card.abv ?? "-"}</p>
            <p>IBU: ${card.ibu ?? "-"}</p>
            <p>EBC: ${card.ebc ?? "-"}</p>
            <p>DRK: ${card.drk ?? "-"}</p>
            <small>${card.description ?? ""}</small>
        `;

        if (id === "player-hand") {
            div.draggable = true;

            div.addEventListener("dragstart", (e) => {
                e.dataTransfer.setData("fromZone", id);
                e.dataTransfer.setData("index", index);
            });

            div.addEventListener("click", () => {
                attemptPlayFromHand(index);
            });
        }

        if (game.boardSacrificeMode && id === "player-board") {
            div.classList.add("highlight-sacrifice");

            div.addEventListener("click", () => {
                handleBoardSacrifice(index);
            }, { once: true });
        }

        zone.appendChild(div);
    });
}

function renderAllZones() {
    renderZone(game.player.board, "player-board");
    renderZone(game.player.hand, "player-hand");
    renderZone(game.player.graveyard, "player-graveyard");
    renderZone(game.player.exile, "player-exile");
    updateTurnUI();
}

/* ------------------ movimentos permitidos ------------------ */
function zoneToArray(id) {
    switch (id) {
        case "player-hand": return game.player.hand;
        case "player-board": return game.player.board;
        case "player-graveyard": return game.player.graveyard;
        case "player-exile": return game.player.exile;
    }
    return null;
}

function attemptPlayFromHand(handIndex) {
    moveCard("player-hand", "player-board", handIndex);
}

function moveCard(from, to, index) {
    if (from !== "player-hand" || to !== "player-board") return;

    if (game.turn.currentPhase !== "service") {
        showPopup("Você só pode baixar cartas na fase de Serviço!");
        return;
    }

    if (game.turn.servicePlays >= 1) {
        showPopup("Você só pode baixar 1 carta por turno!");
        return;
    }

    const hand = game.player.hand;
    const board = game.player.board;

    if (!hand[index]) return;

    const card = hand.splice(index, 1)[0];
    board.push(card);
    game.turn.servicePlays++;

    renderAllZones();

    checkBoardLimit();
}

/* ------------------ nova mecânica: sacrifício pós-limite ------------------ */
function checkBoardLimit() {
    if (game.player.board.length > game.boardLimit) {
        startBoardSacrificeMode();
    }
}

function startBoardSacrificeMode() {
    game.boardSacrificeMode = true;

    const boardZone = document.getElementById("player-board");
    if (boardZone) boardZone.classList.add("sacrifice-mode");

    renderAllZones();
}

function handleBoardSacrifice(boardIndex) {
    const card = game.player.board.splice(boardIndex, 1)[0];
    game.player.graveyard.push(card);

    renderAllZones();

    if (game.player.board.length > game.boardLimit) {
        startBoardSacrificeMode(); // continua sacrificando
    } else {
        endBoardSacrificeMode();
    }
}

function endBoardSacrificeMode() {
    game.boardSacrificeMode = false;

    const boardZone = document.getElementById("player-board");
    if (boardZone) boardZone.classList.remove("sacrifice-mode");

    renderAllZones();
}

/* ------------------ fases ------------------ */
function nextPhase() {
    // 🔒 NÃO DEIXA AVANÇAR ENQUANTO HOUVER SACRIFÍCIO PENDENTE
    if (game.boardSacrificeMode) {
        showPopup("Você precisa sacrificar cartas até a mesa voltar ao limite permitido.");
        return;
    }

    const order = game.turn.phaseOrder;
    const current = game.turn.currentPhase;
    const idx = order.indexOf(current);

    if (current === "service" && game.turn.servicePlays === 0) {
        showPopup("Você precisa baixar 1 carta por turno na fase de Serviço.");
        return;
    }

    if (idx < order.length - 1) {
        game.turn.currentPhase = order[idx + 1];
    } else {
        startNewTurn();
        return;
    }

    handlePhaseStart();
    updateTurnUI();
}

function startNewTurn() {
    game.turn.servicePlays = 0;
    game.turn.currentPhase = "draw";

    handlePhaseStart();
    updateTurnUI();
}

function handlePhaseStart() {
    const phase = game.turn.currentPhase;

    if (phase === "draw") drawCard();
    if (phase === "service") endBoardSacrificeMode();
}

function updateTurnUI() {
    const el = document.getElementById("current-phase-display");
    if (el) el.textContent = "Fase atual: " + game.turn.currentPhase;
}

/* ------------------ DnD ------------------ */
function setupDropZones() {
    const zones = ["player-hand", "player-board", "player-graveyard", "player-exile"];

    zones.forEach(id => {
        const zone = document.getElementById(id);
        if (!zone) return;

        zone.addEventListener("dragover", (e) => {
            e.preventDefault();
        });

        zone.addEventListener("drop", (e) => {
            const from = e.dataTransfer.getData("fromZone");
            const index = parseInt(e.dataTransfer.getData("index"));
            moveCard(from, id, index);
        });
    });
}
