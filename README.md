# 1:1 Real-Time Video Call App

Simple, reliable one-to-one real-time video calling with shareable invite links.

- **Live App:** https://vite-project-bay-gamma.vercel.app/
- **Backend API:** https://video-call-server-5gl1.onrender.com/
- **Repository:** https://github.com/Antaryami-044/video-call-app

---

## Stack

- **Frontend:** React (Vite), React Router, Socket.IO Client
- **Backend:** Node.js, Express, Socket.IO
- **Database:** MongoDB + Mongoose (MongoDB Atlas)
- **Real-Time Media:** Native WebRTC (STUN + TURN fallback)
- **Deployment:** Vercel (Frontend), Render (Backend), MongoDB Atlas (Database)

---

## Architecture

```text
Browser A ──REST / Socket.IO──► Express + Socket.IO ──► MongoDB Atlas
Browser A ◄──────── WebRTC Media (P2P) ────────► Browser B
```

- **REST APIs** manage meetings, participants, and chat history.
- **Socket.IO** handles signaling only: room presence, WebRTC `offer` / `answer` / `ice-candidate` relay, chat relay, and disconnect cleanup.
- **WebRTC** streams audio and video directly between the two browsers; media does not pass through the server.
- **MongoDB** stores meetings, participants, and chat messages.

---

## Core Flow

1. Host enters their name and creates a room (`POST /api/meetings`).
2. Backend generates a short unique `meetingId` and returns a shareable link: `/room/:meetingId`.
3. Host shares the invite link.
4. Guest opens the link, enters their name, and joins (`POST /api/meetings/:meetingId/join`).
5. Both clients connect via Socket.IO and emit `join-room`.
6. The second joiner becomes the WebRTC initiator: creates an offer, receives the answer, and both exchange ICE candidates.
7. Chat messages are saved in MongoDB and broadcast to both participants in real time.
8. Host can end the call (`POST /api/meetings/:meetingId/end`), which marks the room as ended and prevents future joins.

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/meetings` | Create a new room (`{ hostName }`) |
| `GET` | `/api/meetings/:meetingId` | Get room status and details |
| `POST` | `/api/meetings/:meetingId/join` | Register a participant (`{ name }`) |
| `POST` | `/api/meetings/:meetingId/end` | End a meeting (host) |
| `GET` | `/api/meetings/:meetingId/messages` | Fetch persisted chat history |
| `GET` | `/api/health` | Server health check |

---

## Socket.IO Events

- Client → Server: `join-room`, `offer`, `answer`, `ice-candidate`, `chat-message`
- Server → Client: `room-joined`, `peer-joined`, `offer`, `answer`, `ice-candidate`, `peer-left`, `room-full`, `join-error`, `chat-message`
- Lifecycle: `disconnect`

---

## Reliability & Edge Cases

- Maximum of 2 participants per room; third joiner receives `room-full`.
- Room status is validated before joining; ended rooms cannot be joined.
- Disconnect cleanup removes the peer from memory, emits `peer-left`, and clears the remote stream.
- Media permission failures are handled cleanly (`NotAllowedError`, `NotFoundError`).
- Connection-lost / peer-left banners inform the remaining participant.
- Invite links require the guest to enter a name before connecting.
- Video stability tuned with:
  - 720p ideal resolution
  - 24 fps target
  - 1.2 Mbps bitrate cap
  - `maintain-framerate` degradation preference
  - `contentHint = "motion"`
  - STUN + TURN fallback servers

---

## Project Structure

```text
video-call-app/
├── client/
│   └── vite-project/
│       ├── src/
│       │   ├── components/
│       │   │   ├── Chat.jsx
│       │   │   ├── Controls.jsx
│       │   │   └── VideoPlayer.jsx
│       │   ├── lib/
│       │   │   ├── api.js
│       │   │   ├── socket.js
│       │   │   └── webrtc.js
│       │   ├── pages/
│       │   │   ├── Home.jsx
│       │   │   └── Room.jsx
│       │   ├── App.jsx
│       │   ├── index.css
│       │   └── main.jsx
│       ├── vercel.json
│       └── package.json
└── server/
    ├── src/
    │   ├── config/
    │   │   └── db.js
    │   ├── models/
    │   │   ├── Meeting.js
    │   │   ├── Message.js
    │   │   └── Participant.js
    │   ├── routes/
    │   │   ├── meetings.js
    │   │   └── messages.js
    │   ├── socket/
    │   │   └── signaling.js
    │   └── index.js
    └── package.json
```

---

## Local Setup

### 1. Backend

```bash
cd server
npm install
```

Create `server/.env`:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/video-call
CLIENT_URL=http://localhost:5173
```

Run backend:

```bash
npm run dev
```

### 2. Frontend

```bash
cd client/vite-project
npm install
```

Create `client/vite-project/.env`:

```env
VITE_API_URL=http://localhost:5000
VITE_SOCKET_URL=http://localhost:5000
```

Run frontend:

```bash
npm run dev
```

Open `http://localhost:5173`.

---

## Deployment

### Backend (Render)

- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`
- Environment Variables:
  - `MONGO_URI` = MongoDB Atlas URI
  - `CLIENT_URL` = Vercel frontend URL (no trailing slash)

### Frontend (Vercel)

- Root Directory: `client/vite-project`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment Variables:
  - `VITE_API_URL` = Render backend URL
  - `VITE_SOCKET_URL` = Render backend URL
- `vercel.json` rewrites all routes to `/index.html` for React Router.

---

## Scaling Notes

### AI Transcription & Summaries

Attach a server-side SFU or headless media bot that subscribes to audio tracks, streams PCM chunks to a speech-to-text API (Whisper / Deepgram), stores transcript segments in MongoDB keyed by `meetingId`, and generates an LLM summary after `endMeeting`. For larger scale, place a media server (LiveKit / mediasoup) between peers so the bot joins as a participant without degrading P2P latency.

### Temporary Recordings with Auto-Deletion

Record via `MediaRecorder` on the client or through an SFU server-side, then upload to S3-compatible object storage with a short lifecycle policy (24–72 hours). Store only metadata and a signed URL in MongoDB with `expiresAt`. A MongoDB TTL index removes expired records, and the storage lifecycle policy deletes the media object automatically. Never expose permanent public URLs.

### Monitoring for Contact-Detail Sharing

Run chat messages through an asynchronous moderation pipeline using regex patterns for phone numbers, emails, and URLs plus an NLP/LLM classifier. Flag or redact matches, log moderation events with `meetingId` and `senderName`, and alert on repeat offenders. For voice/video, run the same scanning on transcripts produced by the transcription pipeline. Keep human review/appeal paths and rate-limit link sharing.