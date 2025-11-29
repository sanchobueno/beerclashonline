// ========================================
// main.js — versão corrigida e funcional
// ========================================

/* ===========================
     POPUP / OVERLAY HELPERS
   =========================== */

function showPopup(message, callback = null) {
    const overlay = document.getElementById("popup-overlay");
    const msg = document.getElementById("popup-message");
    const okBtn = document.getElementById("popup-ok");

    if (!overlay || !msg || !okBtn) {
        // fallback simples
        alert(message);
        if (callback) callback();
        return;
    }

    msg.textContent = message;
    overlay.classList.remove("popup-hidden");

    okBtn.onclick = () => {
        overlay.classList.add("popup-hidden");
        okBtn.onclick = null;
        if (callback) callback();
    };
}

function showSacrificeOverlay() {
    const el = document.getElementById("sacrifice-overlay");
    if (el) el.classList.remove("popup-hidden");
}

function hideSacrificeOverlay() {
    const el = document.getElementById("sacrifice-overlay");
    if (el) el.classList.add("popup-hidden");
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

    // compra inicial
    for (let i = 0; i < 5; i++) drawCard();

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

/* ------------------ renderização (corrigida) ------------------ */
function renderZone(arr, id) {
    const zone = document.getElementById(id);
    if (!zone) return;

    zone.innerHTML = "";

    arr.forEach((card, index) => {

        // --- CARTA EXTERNA (responsável pelo hover scale) ---
        const div = document.createElement("div");
        div.className = "card";

        // --- WRAPPER INTERNO QUE GIRA (mantém sua rotação funcionando) ---
        const inner = document.createElement("div");
        inner.className = "card-rotate";

        // --- IMAGEM DA CARTA ---
        const img = document.createElement("img");
        img.src = card.imageUrl;
        img.alt = card.name;
        img.className = "card-img";

        inner.appendChild(img);
        div.appendChild(inner);

        // aplica rotação visual (0 = top, 1 = right, 2 = down, 3 = left)
        const rotationClass = "rot" + (card.rotation ?? 0);
        div.classList.add(rotationClass);

        // se estiver em modo de sacrifício remove a interação normal
        if (id === "player-board") {
            if (!game.boardSacrificeMode) {
                div.addEventListener("click", () => rotateCard(index));
            } else {
                div.classList.add("highlight-choice");
                div.addEventListener("click", () => handleBoardSacrifice(index), { once: true });
            }
        }

        // se estiver na mão: drag + clique para jogar
        if (id === "player-hand") {
            div.draggable = true;

            div.addEventListener("dragstart", (e) => {
                e.dataTransfer.setData("fromZone", id);
                e.dataTransfer.setData("index", index);
            });

            div.addEventListener("click", () => attemptPlayFromHand(index));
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
    card.rotation = 0; // define rotação inicial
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

    // mostrar overlay
    showSacrificeOverlay();

    const boardZone = document.getElementById("player-board");
    if (boardZone) boardZone.classList.add("sacrifice-mode");

    // re-renderiza para aplicar handlers de clique específicos de sacrifício
    renderAllZones();
}

function handleBoardSacrifice(boardIndex) {
    // valida
    if (boardIndex < 0 || boardIndex >= game.player.board.length) return;

    const card = game.player.board.splice(boardIndex, 1)[0];
    game.player.graveyard.push(card);

    renderAllZones();

    // se ainda excede limite, continua modo sacrifício
    if (game.player.board.length > game.boardLimit) {
        startBoardSacrificeMode();
    } else {
        endBoardSacrificeMode();
    }
}

function endBoardSacrificeMode() {
    game.boardSacrificeMode = false;

    const boardZone = document.getElementById("player-board");
    if (boardZone) boardZone.classList.remove("sacrifice-mode");

    // esconder overlay
    hideSacrificeOverlay();

    renderAllZones();
}

/* ------------------ fases ------------------ */
function nextPhase() {
    // bloquear avanço se sacrifício pendente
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
    if (phase === "service") {
        // garante que overlay esteja escondido ao entrar em service
        endBoardSacrificeMode();
    }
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
            e.preventDefault();

            // ler payload
            let from = e.dataTransfer.getData("fromZone");
            let index = parseInt(e.dataTransfer.getData("index"));

            // fallback: se não vier via keys, tente text/plain (compat)
            if ((!from || isNaN(index)) && e.dataTransfer.getData("text/plain")) {
                try {
                    const p = JSON.parse(e.dataTransfer.getData("text/plain"));
                    from = p.fromZone;
                    index = parseInt(p.index);
                } catch (err) { /* ignore */ }
            }

            if (!from || isNaN(index)) {
                console.warn("Drop sem dados válidos.");
                return;
            }

            moveCard(from, id, index);
        });
    });
}

/* =========================
   rotação de cartas (assign)
   ========================= */

function getActiveStat(card) {
    // mapping: 0 -> abv, 1 -> ebc, 2 -> drk, 3 -> ibu
    const mapping = ["abv", "ebc", "drk", "ibu"];
    const r = (card.rotation % 4 + 4) % 4;
    return mapping[r];
}

function rotateCard(index) {
    if (game.turn.currentPhase !== "assign") {
        showPopup("Você só pode virar cartas na fase de atribuição.");
        return;
    }

    // valida index
    if (index < 0 || index >= game.player.board.length) return;

    const card = game.player.board[index];
    card.rotation = ((card.rotation ?? 0) + 1) % 4;

    renderAllZones();
}

function rotateCardToStat(index, stat) {
    const card = game.player.board[index];
    const target = {
        abv: 0,
        ebc: 1,
        drk: 2,
        ibu: 3
    }[stat];

    if (target === undefined) return;

    card.rotation = target;
    renderAllZones();
}

/* ------------------ fim do arquivo ------------------ */
