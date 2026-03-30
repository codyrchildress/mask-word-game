// Connect to Socket.io server
const socket = io();

// DOM Elements
const screens = {
  menu: document.getElementById('menu-screen'),
  waiting: document.getElementById('waiting-screen'),
  game: document.getElementById('game-screen'),
  roundEnd: document.getElementById('round-end-screen'),
  gameEnd: document.getElementById('game-end-screen'),
  disconnect: document.getElementById('disconnect-screen')
};

// Menu elements
const createRoomBtn = document.getElementById('create-room-btn');
const roomCodeInput = document.getElementById('room-code-input');
const joinRoomBtn = document.getElementById('join-room-btn');
const menuError = document.getElementById('menu-error');

// Waiting elements
const displayRoomCode = document.getElementById('display-room-code');
const copyCodeBtn = document.getElementById('copy-code-btn');

// Game elements
const currentRoundEl = document.getElementById('current-round');
const yourScoreEl = document.getElementById('your-score');
const opponentScoreEl = document.getElementById('opponent-score');
const opponentWordEl = document.getElementById('opponent-word');
const yourWordEl = document.getElementById('your-word');
const yourWordHint = document.getElementById('your-word-hint');
const yourSection = document.querySelector('.your-section');
const turnIndicator = document.getElementById('turn-indicator');
const guessInput = document.getElementById('guess-input');
const guessBtn = document.getElementById('guess-btn');
const guessFeedback = document.getElementById('guess-feedback');
const yourGuessesList = document.getElementById('your-guesses');
const opponentGuessesList = document.getElementById('opponent-guesses');

// Round end elements
const roundResultTitle = document.getElementById('round-result-title');
const roundResultText = document.getElementById('round-result-text');
const roundWordReveal = document.getElementById('round-word-reveal');
const roundYourScore = document.getElementById('round-your-score');
const roundOpponentScore = document.getElementById('round-opponent-score');
const nextRoundBtn = document.getElementById('next-round-btn');

// Game end elements
const gameResultTitle = document.getElementById('game-result-title');
const gameResultText = document.getElementById('game-result-text');
const finalYourScore = document.getElementById('final-your-score');
const finalOpponentScore = document.getElementById('final-opponent-score');
const playAgainBtn = document.getElementById('play-again-btn');

// Disconnect elements
const backToMenuBtn = document.getElementById('back-to-menu-btn');

// Game state
let gameState = null;

// Screen management
function showScreen(screenName) {
  Object.values(screens).forEach(screen => screen.classList.remove('active'));
  screens[screenName].classList.add('active');
}

// Update game UI
function updateGameUI(state) {
  gameState = state;

  // Update round and score
  currentRoundEl.textContent = state.currentRound;
  yourScoreEl.textContent = state.yourScore;
  opponentScoreEl.textContent = state.opponentScore;

  // Update opponent's word (masked)
  opponentWordEl.textContent = state.opponentWordMasked || '_ '.repeat(state.opponentWordLength).trim();

  // Update your word display
  renderYourWord(state);

  // Update turn indicator and controls
  if (state.mustSelectLetter) {
    // Player needs to select a letter to reveal
    turnIndicator.textContent = 'Select a letter to reveal!';
    turnIndicator.className = 'turn-indicator select-letter';
    guessInput.disabled = true;
    guessBtn.disabled = true;
    yourSection.classList.add('selecting');
    yourWordHint.textContent = 'Click a letter to reveal it to your opponent';
    yourWordHint.classList.add('highlight');
  } else if (state.isYourTurn) {
    turnIndicator.textContent = 'Your turn - make a guess!';
    turnIndicator.className = 'turn-indicator your-turn';
    guessInput.disabled = false;
    guessBtn.disabled = false;
    guessInput.focus();
    yourSection.classList.remove('selecting');
    yourWordHint.textContent = 'You choose which letter to reveal when opponent guesses wrong';
    yourWordHint.classList.remove('highlight');
  } else {
    turnIndicator.textContent = "Opponent's turn - wait...";
    turnIndicator.className = 'turn-indicator opponent-turn';
    guessInput.disabled = true;
    guessBtn.disabled = true;
    yourSection.classList.remove('selecting');
    yourWordHint.textContent = 'You choose which letter to reveal when opponent guesses wrong';
    yourWordHint.classList.remove('highlight');
  }

  // Update guess history
  renderGuessHistory(yourGuessesList, state.yourGuesses || []);
  renderGuessHistory(opponentGuessesList, state.opponentGuesses || []);
}

function renderGuessHistory(listEl, guesses) {
  listEl.innerHTML = guesses.map(g =>
    `<li class="${g.correct ? 'correct' : 'wrong'}">${g.guess}</li>`
  ).join('') || '<li class="empty">No guesses yet</li>';
}

// Render the player's word with clickable letters when selecting
function renderYourWord(state) {
  if (!state.yourWord) {
    yourWordEl.innerHTML = '? ? ? ? ?';
    return;
  }

  const letters = state.yourWord.split('');
  const revealedIndices = state.yourRevealedIndices || [];
  const mustSelect = state.mustSelectLetter;

  yourWordEl.innerHTML = letters.map((letter, index) => {
    const isRevealed = revealedIndices.includes(index);

    if (isRevealed) {
      return `<span class="letter-box revealed">${letter}</span>`;
    } else if (mustSelect) {
      // Letter is selectable
      return `<span class="letter-box selectable" data-index="${index}">${letter}</span>`;
    } else {
      // Letter is hidden (shown as the letter but not revealed to opponent)
      return `<span class="letter-box hidden">${letter}</span>`;
    }
  }).join('');

  // Add click handlers for selectable letters
  if (mustSelect) {
    const selectableLetters = yourWordEl.querySelectorAll('.letter-box.selectable');
    selectableLetters.forEach(letterEl => {
      letterEl.addEventListener('click', () => {
        const index = parseInt(letterEl.dataset.index);
        socket.emit('select-letter', index);
      });
    });
  }
}

// Event Listeners

// Create room
createRoomBtn.addEventListener('click', () => {
  socket.emit('create-room');
  menuError.textContent = '';
});

// Join room
joinRoomBtn.addEventListener('click', () => {
  const code = roomCodeInput.value.trim().toUpperCase();
  if (code.length !== 6) {
    menuError.textContent = 'Please enter a 6-character room code';
    return;
  }
  socket.emit('join-room', code);
  menuError.textContent = '';
});

// Allow Enter key to join room
roomCodeInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    joinRoomBtn.click();
  }
});

// Copy room code
copyCodeBtn.addEventListener('click', () => {
  const code = displayRoomCode.textContent;
  navigator.clipboard.writeText(code).then(() => {
    copyCodeBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyCodeBtn.textContent = 'Copy Code';
    }, 2000);
  });
});

// Submit guess
guessBtn.addEventListener('click', () => {
  const guess = guessInput.value.trim();
  if (!guess) {
    guessFeedback.textContent = 'Please enter a guess';
    guessFeedback.className = 'feedback wrong';
    return;
  }
  socket.emit('submit-guess', guess);
  guessInput.value = '';
});

// Allow Enter key to submit guess
guessInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !guessBtn.disabled) {
    guessBtn.click();
  }
});

// Next round
nextRoundBtn.addEventListener('click', () => {
  socket.emit('next-round');
});

// Play again
playAgainBtn.addEventListener('click', () => {
  location.reload();
});

// Back to menu
backToMenuBtn.addEventListener('click', () => {
  location.reload();
});

// Socket Events

// Room created
socket.on('room-created', ({ roomCode }) => {
  displayRoomCode.textContent = roomCode;
  showScreen('waiting');

  // Generate QR code with join URL
  const joinUrl = `${window.location.origin}?code=${roomCode}`;
  const canvas = document.getElementById('qr-canvas');
  QRCode.toCanvas(canvas, joinUrl, {
    width: 180,
    margin: 1,
    color: { dark: '#1a1a2e', light: '#ffffff' }
  });
});

// Room joined
socket.on('room-joined', ({ roomCode }) => {
  displayRoomCode.textContent = roomCode;
  // Will immediately get game-start if room is full
});

// Join error
socket.on('join-error', ({ error }) => {
  menuError.textContent = error;
});

// Game start
socket.on('game-start', (state) => {
  updateGameUI(state);
  showScreen('game');
  guessFeedback.textContent = '';
});

// Round start (for rounds 2 and 3)
socket.on('round-start', (state) => {
  updateGameUI(state);
  showScreen('game');
  guessFeedback.textContent = '';
});

// Wrong guess - wait for opponent to select letter
socket.on('wrong-guess-wait', ({ message, gameState: state }) => {
  guessFeedback.textContent = message;
  guessFeedback.className = 'feedback wrong';
  updateGameUI(state);
});

// Opponent guessed wrong - select a letter to reveal
socket.on('select-letter-prompt', ({ message, gameState: state }) => {
  guessFeedback.textContent = message;
  guessFeedback.className = 'feedback';
  updateGameUI(state);
});

// Letter was selected by you
socket.on('letter-selected', ({ index, letter, gameState: state }) => {
  guessFeedback.textContent = `You revealed "${letter}". Your turn to guess!`;
  guessFeedback.className = 'feedback';
  updateGameUI(state);
});

// Opponent revealed a letter (you see new letter in their word)
socket.on('opponent-revealed-letter', ({ index, letter, gameState: state }) => {
  guessFeedback.textContent = `Opponent revealed "${letter}". Waiting for their guess...`;
  guessFeedback.className = 'feedback';
  updateGameUI(state);
});

// Round end
socket.on('round-end', ({ winnerId, isWinner, correctWord, currentRound, yourScore, opponentScore }) => {
  if (isWinner) {
    roundResultTitle.textContent = 'You Won the Round!';
    roundResultTitle.className = 'win';
    roundResultText.textContent = 'You guessed the word correctly!';
  } else {
    roundResultTitle.textContent = 'Round Lost';
    roundResultTitle.className = 'lose';
    roundResultText.textContent = 'Your opponent guessed your word!';
  }

  roundWordReveal.textContent = `The word was: ${correctWord}`;
  roundYourScore.textContent = yourScore;
  roundOpponentScore.textContent = opponentScore;

  showScreen('roundEnd');
});

// Game end
socket.on('game-end', ({ winnerId, isWinner, isTie, yourScore, opponentScore, correctWord }) => {
  if (isTie) {
    gameResultTitle.textContent = "It's a Tie!";
    gameResultTitle.className = 'tie';
    gameResultText.textContent = 'Both players performed equally well!';
  } else if (isWinner) {
    gameResultTitle.textContent = 'You Win!';
    gameResultTitle.className = 'win';
    gameResultText.textContent = 'Congratulations! You won the game!';
  } else {
    gameResultTitle.textContent = 'You Lose';
    gameResultTitle.className = 'lose';
    gameResultText.textContent = 'Better luck next time!';
  }

  finalYourScore.textContent = yourScore;
  finalOpponentScore.textContent = opponentScore;

  showScreen('gameEnd');
});

// Guess error
socket.on('guess-error', ({ error }) => {
  guessFeedback.textContent = error;
  guessFeedback.className = 'feedback wrong';
});

// Select error
socket.on('select-error', ({ error }) => {
  guessFeedback.textContent = error;
  guessFeedback.className = 'feedback wrong';
});

// Opponent disconnected
socket.on('opponent-disconnected', () => {
  showScreen('disconnect');
});

// Auto-join from URL parameter (e.g. scanned QR code)
const urlParams = new URLSearchParams(window.location.search);
const autoJoinCode = urlParams.get('code');
if (autoJoinCode && autoJoinCode.length === 6) {
  window.history.replaceState({}, '', window.location.pathname);
  roomCodeInput.value = autoJoinCode.toUpperCase();
  socket.emit('join-room', autoJoinCode.toUpperCase());
}
