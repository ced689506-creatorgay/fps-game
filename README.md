# NEON STRIKE

A browser FPS with a neon ray-cast arena, solo waves, and online room-based PvP. It includes 11 arenas, 10 original foam-dart blasters, and 12 cosmetic skins.

## Play

The site is published at [ced689506-creatorgay.github.io/fps-game](https://ced689506-creatorgay.github.io/fps-game/). The first Pages deployment runs from the `main` branch.

## Controls

- **WASD** — move
- **Mouse** — aim
- **Left click** — shoot
- **R** — reload
- **Shift** — sprint
- **1 / 2** or mouse wheel — swap between your two equipped blasters

## Enable online multiplayer

GitHub Pages hosts the game client; multiplayer uses a separate WebSocket server.

1. In Render, create a new **Blueprint** from this repository and deploy `render.yaml`.
2. Wait for the `neon-strike-server` service to become healthy.
3. If Render assigns a hostname other than `neon-strike-server.onrender.com`, update `window.MULTIPLAYER_SERVER_URL` in `index.html` to `wss://<your-service-hostname>/ws`, then push the change.
4. Open the Pages site, choose **HOST MULTIPLAYER**, and share the displayed room code. Other players choose **JOIN** and enter that code.

The server supports up to eight players per room. Hosts choose the arena; it is shared with everyone who joins. Rooms are stored in memory, so they close when everyone leaves or when the service restarts.

Run the game-data checks with `npm test` from the `server` directory.
