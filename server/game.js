const words = require('./words.json');

class Game {
  constructor(roomCode) {
    this.roomCode = roomCode;
    this.players = {}; // socketId -> player data
    this.playerOrder = []; // [socketId1, socketId2]
    this.currentRound = 1;
    this.currentTurnIndex = 0;
    this.scores = {}; // socketId -> score
    this.totalRevealed = {}; // socketId -> count (for tiebreaker)
    this.roundInProgress = false;
    this.waitingForLetterSelection = null; // socketId of player who needs to select a letter
    this.guessHistory = {}; // socketId -> [{ guess, correct }]
  }

  addPlayer(socketId) {
    if (this.playerOrder.length >= 2) {
      return false;
    }

    const playerNum = this.playerOrder.length + 1;
    this.players[socketId] = {
      id: socketId,
      playerNum: playerNum,
      word: null,
      revealedIndices: [],
      ready: false
    };
    this.playerOrder.push(socketId);
    this.scores[socketId] = 0;
    this.totalRevealed[socketId] = 0;
    this.guessHistory[socketId] = [];

    return true;
  }

  removePlayer(socketId) {
    delete this.players[socketId];
    this.playerOrder = this.playerOrder.filter(id => id !== socketId);
    delete this.scores[socketId];
    delete this.totalRevealed[socketId];
  }

  isFull() {
    return this.playerOrder.length === 2;
  }

  isEmpty() {
    return this.playerOrder.length === 0;
  }

  getOpponentId(socketId) {
    return this.playerOrder.find(id => id !== socketId);
  }

  startRound() {
    const wordList = this.getWordListForRound(this.currentRound);

    // Assign random words to each player
    for (const socketId of this.playerOrder) {
      const randomIndex = Math.floor(Math.random() * wordList.length);
      this.players[socketId].word = wordList[randomIndex].toUpperCase();
      this.players[socketId].revealedIndices = [];
    }

    // Reset guess history for the round
    for (const socketId of this.playerOrder) {
      this.guessHistory[socketId] = [];
    }

    // Randomly decide who goes first
    this.currentTurnIndex = Math.floor(Math.random() * 2);
    this.roundInProgress = true;
    this.waitingForLetterSelection = null;
  }

  getWordListForRound(round) {
    switch (round) {
      case 1: return words.round1;
      case 2: return words.round2;
      case 3: return words.round3;
      default: return words.round1;
    }
  }

  getCurrentTurnPlayerId() {
    return this.playerOrder[this.currentTurnIndex];
  }

  makeGuess(socketId, guess) {
    if (!this.roundInProgress) {
      return { valid: false, error: 'Round not in progress' };
    }

    if (this.waitingForLetterSelection) {
      return { valid: false, error: 'Waiting for letter selection' };
    }

    if (this.getCurrentTurnPlayerId() !== socketId) {
      return { valid: false, error: 'Not your turn' };
    }

    const opponentId = this.getOpponentId(socketId);
    const opponentWord = this.players[opponentId].word;
    const normalizedGuess = guess.toUpperCase().trim();

    this.guessHistory[socketId].push({ guess: normalizedGuess, correct: normalizedGuess === opponentWord });

    if (normalizedGuess === opponentWord) {
      // Correct guess - win the round
      this.scores[socketId]++;
      this.roundInProgress = false;

      return {
        valid: true,
        correct: true,
        word: opponentWord,
        winnerId: socketId
      };
    } else {
      // Wrong guess - opponent chooses which letter to reveal
      this.waitingForLetterSelection = opponentId;

      return {
        valid: true,
        correct: false,
        waitingForSelection: opponentId,
        guesserId: socketId
      };
    }
  }

  selectLetterToReveal(socketId, letterIndex) {
    // Only the player waiting to select can do this
    if (this.waitingForLetterSelection !== socketId) {
      return { valid: false, error: 'Not your turn to select a letter' };
    }

    const player = this.players[socketId];
    const word = player.word;

    // Validate the index
    if (letterIndex < 0 || letterIndex >= word.length) {
      return { valid: false, error: 'Invalid letter index' };
    }

    // Check if already revealed
    if (player.revealedIndices.includes(letterIndex)) {
      return { valid: false, error: 'Letter already revealed' };
    }

    // Reveal the letter
    player.revealedIndices.push(letterIndex);
    this.totalRevealed[socketId]++;

    // Clear waiting state and switch turns
    this.waitingForLetterSelection = null;
    this.currentTurnIndex = (this.currentTurnIndex + 1) % 2;

    return {
      valid: true,
      index: letterIndex,
      letter: word[letterIndex],
      nextTurnPlayerId: this.getCurrentTurnPlayerId()
    };
  }

  getHiddenIndices(socketId) {
    const player = this.players[socketId];
    if (!player || !player.word) return [];

    const hidden = [];
    for (let i = 0; i < player.word.length; i++) {
      if (!player.revealedIndices.includes(i)) {
        hidden.push(i);
      }
    }
    return hidden;
  }

  getMaskedWord(socketId, forOpponent = false) {
    const player = this.players[socketId];
    if (!player || !player.word) return null;

    if (forOpponent) {
      // Opponent sees revealed letters and blanks
      return player.word.split('').map((letter, index) => {
        return player.revealedIndices.includes(index) ? letter : '_';
      }).join(' ');
    } else {
      // Player sees their own word with revealed letters highlighted
      return player.word.split('').map((letter, index) => {
        return {
          letter: letter,
          revealed: player.revealedIndices.includes(index)
        };
      });
    }
  }

  getWordLength(socketId) {
    const player = this.players[socketId];
    return player && player.word ? player.word.length : 0;
  }

  nextRound() {
    if (this.currentRound >= 3) {
      return false;
    }
    this.currentRound++;
    this.startRound();
    return true;
  }

  isGameOver() {
    return this.currentRound >= 3 && !this.roundInProgress;
  }

  getWinner() {
    const [p1, p2] = this.playerOrder;
    const score1 = this.scores[p1];
    const score2 = this.scores[p2];

    if (score1 > score2) return p1;
    if (score2 > score1) return p2;

    // Tiebreaker: fewer letters revealed wins
    const revealed1 = this.totalRevealed[p1];
    const revealed2 = this.totalRevealed[p2];

    if (revealed1 < revealed2) return p1;
    if (revealed2 < revealed1) return p2;

    return null; // True tie
  }

  getGameState(forSocketId) {
    const opponentId = this.getOpponentId(forSocketId);

    return {
      roomCode: this.roomCode,
      currentRound: this.currentRound,
      isYourTurn: this.getCurrentTurnPlayerId() === forSocketId && !this.waitingForLetterSelection,
      mustSelectLetter: this.waitingForLetterSelection === forSocketId,
      yourScore: this.scores[forSocketId],
      opponentScore: this.scores[opponentId],
      yourWord: this.players[forSocketId]?.word || null,
      yourRevealedIndices: this.players[forSocketId]?.revealedIndices || [],
      opponentWordMasked: opponentId ? this.getMaskedWord(opponentId, true) : null,
      opponentWordLength: opponentId ? this.getWordLength(opponentId) : 0,
      roundInProgress: this.roundInProgress,
      playerNum: this.players[forSocketId]?.playerNum,
      hiddenIndices: this.getHiddenIndices(forSocketId),
      yourGuesses: this.guessHistory[forSocketId] || [],
      opponentGuesses: opponentId ? (this.guessHistory[opponentId] || []) : []
    };
  }
}

class GameManager {
  constructor() {
    this.games = {}; // roomCode -> Game
    this.playerRooms = {}; // socketId -> roomCode
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Removed confusing chars
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  createRoom(socketId) {
    let roomCode;
    do {
      roomCode = this.generateRoomCode();
    } while (this.games[roomCode]);

    const game = new Game(roomCode);
    game.addPlayer(socketId);
    this.games[roomCode] = game;
    this.playerRooms[socketId] = roomCode;

    return roomCode;
  }

  joinRoom(socketId, roomCode) {
    const code = roomCode.toUpperCase();
    const game = this.games[code];

    if (!game) {
      return { success: false, error: 'Room not found' };
    }

    if (game.isFull()) {
      return { success: false, error: 'Room is full' };
    }

    game.addPlayer(socketId);
    this.playerRooms[socketId] = code;

    return { success: true, game };
  }

  getGame(socketId) {
    const roomCode = this.playerRooms[socketId];
    return roomCode ? this.games[roomCode] : null;
  }

  leaveRoom(socketId) {
    const roomCode = this.playerRooms[socketId];
    if (!roomCode) return;

    const game = this.games[roomCode];
    if (game) {
      game.removePlayer(socketId);
      if (game.isEmpty()) {
        delete this.games[roomCode];
      }
    }

    delete this.playerRooms[socketId];
    return roomCode;
  }
}

module.exports = { Game, GameManager };
