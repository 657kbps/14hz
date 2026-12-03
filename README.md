# 14Hz

A low-latency **WebRTC + Socket.IO** voice and text room application built as a TypeScript monorepo managed with **[Vite+ (`vp`)](https://viteplus.dev/)** and **pnpm workspaces**. Runs as a web application and compiles to a native desktop client via **Tauri v2**.

## UI Preview

### Start / Connect

![14Hz Start Screen](docs/screenshots/start.png)

### Voice & Chat Room

![14Hz Voice and Chat Room](docs/screenshots/room.png)

## Architecture

```text
14hz/
├── apps/
│   ├── web/        # @14hz/web — Voice & chat web/Tauri v2 client (Material Web UI)
│   └── server/     # @14hz/server — Unified Socket.IO + PeerJS signaling server (Node + Express 5)
├── packages/
│   └── protocol/   # @14hz/protocol — Shared event types, address parser, room/user validators
├── docs/
│   └── screenshots/
├── vite.config.ts  # Root Vite+ config (Oxfmt, Oxlint type-aware check, task runner, staged hooks)
└── pnpm-workspace.yaml
```

### How Signaling & Audio Work

1. **Room Handshake (Socket.IO)**: The client connects to the signaling server, submits a display name and optional Room ID, and receives an `init` payload containing its assigned `id`, room participant snapshot, and `peerConfig` (PeerJS path/port/ICE servers).
2. **Unified Single-Port Transport**: By default, `@14hz/server` serves both `/socket.io/*` and PeerJS `/14hz/peerjs` WebSocket upgrades on the same HTTP/HTTPS port (`9000`), simplifying TLS, Docker, and PaaS deployments. Dual-port mode remains supported via `--peer-port`.
3. **Glare-Free P2P Mesh (WebRTC)**: Peers deterministically initiate calls (`selfId < remoteId`) without skipping muted participants, attach real-time Web Audio API speaking detection (`AnalyserNode`), and support listen-only fallback plus live microphone hot-swapping (`RTCRtpSender.replaceTrack`).

## Quick Start

### Prerequisites

- **Node.js** `>= 22.18.0`
- **pnpm** `>= 10`
- _(Optional, for Desktop builds)_ **Rust & Cargo** plus OS WebView dependencies for [Tauri v2](https://v2.tauri.app/start/prerequisites/)

### Install & Build

```bash
pnpm install
pnpm run build
```

### Run Locally (Development)

Start all workspace services together or individually:

```bash
# Start signaling server (:9000), web client (:1420), and protocol watcher
pnpm run dev
```

Or run separately:

```bash
# Terminal 1: Start signaling + PeerJS server on http://localhost:9000
pnpm run dev:server

# Terminal 2: Start Vite+ web client on http://localhost:1420
pnpm run dev:web
```

Open `http://localhost:1420` to connect and create or join a room.

## Quality & Testing with Vite+ (`vp`)

All formatting, linting, type-checking, tests, and builds run through `vp`:

```bash
# Format, lint, and run type-aware TypeScript checks across the monorepo
pnpm exec vp check

# Auto-fix formatting and lint issues
pnpm exec vp check --fix

# Run all unit & integration tests across packages and apps
pnpm run test

# Build protocol, server, and web packages
pnpm run build
```

## Desktop App (Tauri v2)

The desktop wrapper lives in `apps/web/src-tauri` and shares the `@14hz/web` frontend:

```bash
# Development desktop window
pnpm tauri dev

# Production desktop installer / binary
pnpm tauri build
```

> **Linux (Fedora) build prerequisites:** `webkit2gtk4.1-devel`, `javascriptcoregtk4.1-devel`, `libsoup3-devel`, `librsvg2-devel`, `libappindicator-gtk3-devel`.

## Server Configuration & Docker

`@14hz/server` can be configured via environment variables or CLI flags:

| Option       | Env Var               | CLI Flag                  | Default                  | Description                                          |
| ------------ | --------------------- | ------------------------- | ------------------------ | ---------------------------------------------------- |
| Port         | `PORT`                | `-p`, `--port`            | `9000`                   | HTTP/HTTPS port for Socket.IO, `/health`, and PeerJS |
| Peer Port    | `PEER_PORT`           | `--peer-port`             | _same as `PORT`_         | Optional separate port for PeerJS server             |
| Host         | `HOST`                | `--host`                  | `0.0.0.0`                | Bind interface                                       |
| CORS Origin  | `CORS_ORIGIN`         | `--cors-origin`           | `*`                      | Comma-separated allowed origins or `*`               |
| TLS          | `HTTPS`               | `--https`                 | `false`                  | Enable HTTPS/WSS                                     |
| TLS Key/Cert | `SSL_KEY`, `SSL_CERT` | `--ssl-key`, `--ssl-cert` | —                        | Paths to PEM private key and certificate             |
| ICE Servers  | `ICE_SERVERS`         | —                         | Google + Cloudflare STUN | JSON array of `RTCIceServer` objects                 |

### Health Check

```bash
curl http://localhost:9000/health
# {"status":"ok","rooms":0,"peers":0,"uptime":12}
```

### Docker Compose

```bash
docker compose -f apps/server/docker-compose.yml up -d --build
```

## Improvements Over Upstream (`14hz` + `14hz-server`)

- **Monorepo + Shared Typed Protocol (`@14hz/protocol`)**: Eliminated duplicated event constants and ad-hoc payloads; added strict Socket.IO typed events and robust address parsing supporting IPv4, IPv6, domains, custom ports, and explicit `http://`/`https://`/`ws://`/`wss://` URLs (fixing `tauri://` protocol breakage).
- **Single-Port Signaling + PeerJS**: Mounted `ExpressPeerServer` alongside Socket.IO on one port with custom WebSocket upgrade routing (`noServer: true` + `destroyUpgrade: false`), plus `/health` endpoint and graceful shutdown.
- **Server Safety & Validation**: Fixed uncaught `Error('Id not exists')` crashes in `UserManager`, eliminated `initClient` timer/listener leaks, scoped `check_peer` to the caller's room, validated usernames/messages/latency, and fixed `"leaved"` -> `"left"`.
- **WebRTC & React Reliability**: Fixed listener leaks and in-place state mutations in `useUsers` and `useMessages`, eliminated WebRTC call glare and skipped-muted-peer bugs, added real-time speaking indicators via `AudioContext` `AnalyserNode`, listen-only fallback when no mic is present, live mic switching, autoplay recovery, and full `MediaStreamTrack.stop()` cleanup.
- **Modern Dependencies**: Upgraded React 19, Vite+ 1.9, TypeScript 7, Socket.IO 4.8, PeerJS 1.5, `@material/web` 2.5, and Tauri 2.13 while preserving the original Material Web UI.
