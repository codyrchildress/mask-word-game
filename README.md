# Mask Word

A real-time 2-player online word guessing game built with Node.js, Express, and Socket.io.

## How It Works

Two players connect via a shared room code. Each round, both players are assigned a secret word. Players take turns guessing their opponent's word — a wrong guess forces the opponent to reveal one letter, giving the guesser more information. The first to guess correctly wins the round.

## Features

- Real-time multiplayer via WebSockets
- 3 rounds with increasing word difficulty
- Turn-based guessing with progressive letter reveals
- Tiebreaker system based on defensive play
- Responsive design for desktop and mobile
- No account or database required

## Quick Start

```bash
npm install
npm start
```

The server starts on `http://localhost:3000` (or the port set via the `PORT` environment variable).

## How to Play

1. **Create a room** — share the 6-character code with a friend
2. **Join a room** — enter the code to start the game
3. **Guess your opponent's word** — type a full word guess on your turn
4. **Wrong guess?** — your opponent picks a letter to reveal to you
5. **Correct guess!** — you win the round and score a point
6. **Best of 3 rounds** — words get longer each round

### Scoring

| Criteria | Details |
|----------|---------|
| Round win | 1 point per correct guess |
| Tiebreaker | Fewest letters revealed across all rounds |
| Final tie | Game ends in a draw |

## Tech Stack

- **Server**: Node.js, Express, Socket.io
- **Client**: Vanilla HTML/CSS/JavaScript, Socket.io client
- **State**: In-memory (no database)

## Project Structure

```
mask-word-game/
├── server/
│   ├── index.js        # Express + Socket.io server
│   ├── game.js         # Game and GameManager classes
│   └── words.json      # Word lists by round difficulty
├── public/
│   ├── index.html      # Game UI
│   ├── game.js         # Client-side game logic
│   └── style.css       # Styling and animations
├── docs/               # Documentation website
│   ├── index.html
│   ├── game-design.html
│   ├── technical.html
│   └── style.css
└── package.json
```

## Documentation

Full documentation is available in the [docs/](docs/) folder:

- [Game Design Document](docs/game-design.html) — concept, mechanics, rules, scoring, and UX
- [Technical Documentation](docs/technical.html) — architecture, API, data models, and deployment

## License

MIT
