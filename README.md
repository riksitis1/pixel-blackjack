# Pixel Blackjack Royal

A mobile-first, real-time multiplayer pixel-art Blackjack game designed for playing with friends on phones and hosting on Render as a single Web Service.

## Features
- **Zero-friction login**: Pick any username and passcode (in-memory hashed accounts + auto-reconnecting sessions).
- **Lobbies & Host Controls**: Create or join via 6-letter code or open table list, configure starting money (default `€500`) and win target (default `€2,000`), choose from 8 animated pixel-art characters, and kick players.
- **Full Blackjack (`€` EUR)**: 6-deck shoe, Hit, Stand, Double Down, Split, 3:2 natural Blackjack, Dealer stands on all 17s.
- **Subtle Bounded House Edge**: Smoothly scales up with high/all-in bets (capped at 22%, 0% on small bets, auto-disabled after 3 consecutive losses, 100% card conservation).
- **Private Balances & Social Table Play**:
  - You always sit bottom-center with friends curved around the casino table.
  - Balances stay private (`€???`) — tap any friend's character to **Give Money** (bail out bankrupt friends too!) or **Ask to Show Money** (rate-limited request popup).
- **Pixel Animations & Procedural Web Audio**: Animated dealer bot & player characters (cheer/clap/jump on wins, tiered loss reactions), floating `+€X` / `-€X` numbers, crisp SFX, and toggleable retro casino lounge music.

## Local Development
```bash
npm install
npm run dev
```
- Client: `http://localhost:5173`
- Server: `http://localhost:3001`

## Tests & Production Build
```bash
npm test
npm run typecheck
npm run build
npm start
```

## Deploy on Render (Free Tier)
1. Go to [Render Dashboard](https://dashboard.render.com/) → **New +** → **Blueprint** (or **Web Service**).
2. Connect this GitHub repository — Render automatically detects `render.yaml`:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
3. Deploy and share the Render URL with your friends!
