const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { GameManager } = require('./game');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const gameManager = new GameManager();

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Create a new room
  socket.on('create-room', () => {
    const roomCode = gameManager.createRoom(socket.id);
    socket.join(roomCode);
    socket.emit('room-created', { roomCode });
    console.log(`Room created: ${roomCode} by ${socket.id}`);
  });

  // Join an existing room
  socket.on('join-room', (roomCode) => {
    const result = gameManager.joinRoom(socket.id, roomCode);

    if (!result.success) {
      socket.emit('join-error', { error: result.error });
      return;
    }

    const game = result.game;
    socket.join(game.roomCode);
    socket.emit('room-joined', { roomCode: game.roomCode });
    console.log(`Player ${socket.id} joined room ${game.roomCode}`);

    // If room is full, start the game
    if (game.isFull()) {
      game.startRound();

      // Send game state to each player
      for (const playerId of game.playerOrder) {
        io.to(playerId).emit('game-start', game.getGameState(playerId));
      }
    }
  });

  // Handle guess submission
  socket.on('submit-guess', (guess) => {
    const game = gameManager.getGame(socket.id);
    if (!game) {
      socket.emit('guess-error', { error: 'Not in a game' });
      return;
    }

    const result = game.makeGuess(socket.id, guess);

    if (!result.valid) {
      socket.emit('guess-error', { error: result.error });
      return;
    }

    if (result.correct) {
      // Round won
      const winnerId = result.winnerId;

      // Check if game is over
      if (game.isGameOver()) {
        const finalWinner = game.getWinner();

        for (const playerId of game.playerOrder) {
          io.to(playerId).emit('game-end', {
            winnerId: finalWinner,
            isWinner: playerId === finalWinner,
            isTie: finalWinner === null,
            yourScore: game.scores[playerId],
            opponentScore: game.scores[game.getOpponentId(playerId)],
            correctWord: result.word
          });
        }
      } else {
        // Send round-end to both players
        for (const playerId of game.playerOrder) {
          io.to(playerId).emit('round-end', {
            winnerId: winnerId,
            isWinner: playerId === winnerId,
            correctWord: result.word,
            currentRound: game.currentRound,
            yourScore: game.scores[playerId],
            opponentScore: game.scores[game.getOpponentId(playerId)]
          });
        }
      }
    } else {
      // Wrong guess - opponent must select a letter to reveal
      const guesserId = result.guesserId;
      const selectingPlayerId = result.waitingForSelection;

      // Notify guesser to wait
      io.to(guesserId).emit('wrong-guess-wait', {
        message: 'Wrong guess! Opponent is choosing a letter to reveal...',
        gameState: game.getGameState(guesserId)
      });

      // Notify opponent to select a letter
      io.to(selectingPlayerId).emit('select-letter-prompt', {
        message: 'Opponent guessed wrong! Choose a letter of your word to reveal.',
        gameState: game.getGameState(selectingPlayerId)
      });
    }
  });

  // Handle letter selection
  socket.on('select-letter', (letterIndex) => {
    const game = gameManager.getGame(socket.id);
    if (!game) {
      socket.emit('select-error', { error: 'Not in a game' });
      return;
    }

    const result = game.selectLetterToReveal(socket.id, letterIndex);

    if (!result.valid) {
      socket.emit('select-error', { error: result.error });
      return;
    }

    const opponentId = game.getOpponentId(socket.id);

    // Notify the player who selected (it's now their turn to guess)
    io.to(socket.id).emit('letter-selected', {
      index: result.index,
      letter: result.letter,
      gameState: game.getGameState(socket.id)
    });

    // Notify the opponent (they see the revealed letter)
    io.to(opponentId).emit('opponent-revealed-letter', {
      index: result.index,
      letter: result.letter,
      gameState: game.getGameState(opponentId)
    });
  });

  // Request to start next round
  socket.on('next-round', () => {
    const game = gameManager.getGame(socket.id);
    if (!game) return;

    if (game.nextRound()) {
      for (const playerId of game.playerOrder) {
        io.to(playerId).emit('round-start', game.getGameState(playerId));
      }
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    const game = gameManager.getGame(socket.id);

    if (game) {
      const opponentId = game.getOpponentId(socket.id);
      gameManager.leaveRoom(socket.id);

      if (opponentId) {
        io.to(opponentId).emit('opponent-disconnected');
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
