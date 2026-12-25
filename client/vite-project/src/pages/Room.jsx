// src/pages/Room.jsx
import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { socket } from "../lib/socket.js";
import { ICE_SERVERS } from "../lib/webrtc.js";
import VideoPlayer from "../components/VideoPlayer.jsx";
import Controls from "../components/Controls.jsx";
import Chat from "../components/Chat.jsx";

export default function Room() {
  const { meetingId } = useParams();
  const [searchParams] = useSearchParams();
  const urlName = searchParams.get("name") || "";
  const navigate = useNavigate();

  // If URL has ?name= (from Create Room), join immediately.
  // Otherwise show a clean name prompt before connecting.
  const [name, setName] = useState(urlName);
  const [hasJoined, setHasJoined] = useState(Boolean(urlName));
  const [nameInput, setNameInput] = useState("");

  // UI state
  const [status, setStatus] = useState("connecting"); // connecting | connected | full | ended | error
  const [error, setError] = useState("");
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [messages, setMessages] = useState([]);
  const [isHost, setIsHost] = useState(false);
  const [copied, setCopied] = useState(false);

  // Refs (don't trigger re-render)
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteSocketIdRef = useRef(null);
  const isInitiatorRef = useRef(false);

  const cleanup = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.onicecandidate = null;
      peerRef.current.ontrack = null;
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (socket.connected) {
      socket.disconnect();
    }
    remoteSocketIdRef.current = null;
    isInitiatorRef.current = false;
  }, []);

  const createPeer = useCallback(() => {
    const peer = new RTCPeerConnection(ICE_SERVERS);
    peerRef.current = peer;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        const sender = peer.addTrack(track, localStreamRef.current);

        // Tune video sender: cap bitrate + favor frame rate over resolution
        if (track.kind === "video") {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            params.encodings[0].maxBitrate = 1200000; // ~1.2 Mbps for 720p
            params.degradationPreference = "maintain-framerate";
            sender.setParameters(params).catch(() => {});
          } catch (e) {
            console.warn("Could not set video params:", e);
          }
        }
      });
    }

    peer.ontrack = (event) => {
      const [stream] = event.streams;
      setRemoteStream(stream);
    };

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("ice-candidate", {
          meetingId,
          candidate: event.candidate,
        });
      }
    };

    peer.onconnectionstatechange = () => {
      if (
        peer.connectionState === "failed" ||
        peer.connectionState === "disconnected"
      ) {
        setError("Connection lost. Trying to reconnect...");
      }
    };

    return peer;
  }, [meetingId]);

  useEffect(() => {
    // Don't connect until the user has confirmed a name
    if (!hasJoined || !name.trim()) return;

    let mounted = true;

    async function init() {
      try {
        // 1. Validate room via REST
        const meeting = await api.getMeeting(meetingId);
        if (!mounted) return;
        if (meeting.status === "ended") {
          setStatus("ended");
          return;
        }
        setIsHost(meeting.hostName === name.trim());

        // 2. Get local media (720p @ 24fps, echo cancellation)
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        // Optimize video track for motion (smoother movement)
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.contentHint = "motion";
        }

        localStreamRef.current = stream;
        setLocalStream(stream);

        // 3. Register participant in DB
        await api.joinMeeting(meetingId, name.trim());

        // 4. Load chat history
        const history = await api.getMessages(meetingId);
        if (mounted) setMessages(history);

        // 5. Connect socket + join room
        socket.connect();
        socket.emit("join-room", { meetingId, name: name.trim() });
      } catch (err) {
        console.error(err);
        if (!mounted) return;
        if (err.name === "NotAllowedError") {
          setError("Please allow camera and microphone access to join.");
        } else if (err.name === "NotFoundError") {
          setError("No camera or microphone found.");
        } else {
          setError(err.message || "Failed to join room");
        }
        setStatus("error");
      }
    }

    // --- Socket event handlers ---
    const onRoomJoined = ({ participants }) => {
      setStatus("connected");
      const others = participants.filter((p) => p.socketId !== socket.id);
      if (others.length > 0) {
        remoteSocketIdRef.current = others[0].socketId;
        isInitiatorRef.current = true;
        createPeer();
        peerRef.current
          .createOffer()
          .then((offer) => peerRef.current.setLocalDescription(offer))
          .then(() => {
            socket.emit("offer", {
              meetingId,
              offer: peerRef.current.localDescription,
            });
          })
          .catch((e) => console.error("Offer error:", e));
      }
    };

    const onPeerJoined = ({ socketId }) => {
      remoteSocketIdRef.current = socketId;
      if (!peerRef.current) {
        createPeer();
      }
    };

    const onOffer = async ({ offer }) => {
      try {
        if (!peerRef.current) createPeer();
        await peerRef.current.setRemoteDescription(
          new RTCSessionDescription(offer)
        );
        const answer = await peerRef.current.createAnswer();
        await peerRef.current.setLocalDescription(answer);
        socket.emit("answer", { meetingId, answer });
      } catch (e) {
        console.error("Handle offer error:", e);
      }
    };

    const onAnswer = async ({ answer }) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.setRemoteDescription(
          new RTCSessionDescription(answer)
        );
      } catch (e) {
        console.error("Handle answer error:", e);
      }
    };

    const onIceCandidate = async ({ candidate }) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.error("Add ICE candidate error:", e);
      }
    };

    const onPeerLeft = () => {
      setRemoteStream(null);
      if (peerRef.current) {
        peerRef.current.close();
        peerRef.current = null;
      }
      remoteSocketIdRef.current = null;
      isInitiatorRef.current = false;
      setError("The other person left the call.");
    };

    const onRoomFull = () => {
      setStatus("full");
      setError("This room already has 2 participants.");
      cleanup();
    };

    const onJoinError = ({ message }) => {
      setStatus("error");
      setError(message);
      cleanup();
    };

    const onChat = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };

    socket.on("room-joined", onRoomJoined);
    socket.on("peer-joined", onPeerJoined);
    socket.on("offer", onOffer);
    socket.on("answer", onAnswer);
    socket.on("ice-candidate", onIceCandidate);
    socket.on("peer-left", onPeerLeft);
    socket.on("room-full", onRoomFull);
    socket.on("join-error", onJoinError);
    socket.on("chat-message", onChat);

    init();

    return () => {
      mounted = false;
      socket.off("room-joined", onRoomJoined);
      socket.off("peer-joined", onPeerJoined);
      socket.off("offer", onOffer);
      socket.off("answer", onAnswer);
      socket.off("ice-candidate", onIceCandidate);
      socket.off("peer-left", onPeerLeft);
      socket.off("room-full", onRoomFull);
      socket.off("join-error", onJoinError);
      socket.off("chat-message", onChat);
      cleanup();
    };
  }, [meetingId, name, hasJoined, createPeer, cleanup]);

  // --- Controls ---
  function toggleMic() {
    if (!localStreamRef.current) return;
    const track = localStreamRef.current.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  }

  function toggleCam() {
    if (!localStreamRef.current) return;
    const track = localStreamRef.current.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOn(track.enabled);
    }
  }

  function handleLeave() {
    cleanup();
    navigate("/");
  }

  async function handleEnd() {
    try {
      await api.endMeeting(meetingId);
    } catch (e) {
      console.error(e);
    }
    cleanup();
    navigate("/");
  }

  function handleSendChat(text) {
    socket.emit("chat-message", { meetingId, text });
  }

  function copyLink() {
    // Clean invite link — no ?name= so the guest is asked for their name
    const url = `${window.location.origin}/room/${meetingId}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // --- Render: Name prompt if no name yet ---
  if (!hasJoined) {
    return (
      <div className="room-message">
        <h2>Join Meeting</h2>
        <p>
          Enter your name to join room <strong>{meetingId}</strong>
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nameInput.trim()) return;
            setName(nameInput.trim());
            setHasJoined(true);
          }}
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <input
            type="text"
            placeholder="Your name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={50}
            autoFocus
            style={{
              padding: "12px 14px",
              borderRadius: 8,
              border: "1px solid #e2e8f0",
              fontSize: 15,
            }}
          />
          <button type="submit" disabled={!nameInput.trim()}>
            Join Call
          </button>
        </form>
      </div>
    );
  }

  if (status === "ended") {
    return (
      <div className="room-message">
        <h2>This meeting has ended</h2>
        <button onClick={() => navigate("/")}>Go Home</button>
      </div>
    );
  }

  if (status === "error" || status === "full") {
    return (
      <div className="room-message">
        <h2>Cannot join</h2>
        <p>{error}</p>
        <button onClick={() => navigate("/")}>Go Home</button>
      </div>
    );
  }

  return (
    <div className="room">
      <header className="room-header">
        <span>
          Meeting: <strong>{meetingId}</strong>
        </span>
        <button onClick={copyLink} className="copy-btn">
          {copied ? "✅ Copied!" : "🔗 Copy Invite Link"}
        </button>
      </header>

      {error && <div className="room-banner">{error}</div>}

      <div className="room-body">
        <div className="videos">
          {remoteStream ? (
            <VideoPlayer stream={remoteStream} label="Remote" />
          ) : (
            <div className="video-tile waiting">
              <p>Waiting for the other person to join...</p>
            </div>
          )}
          {localStream && (
            <VideoPlayer
              stream={localStream}
              muted
              label={`You (${name})`}
            />
          )}
        </div>

        <Chat messages={messages} onSend={handleSendChat} />
      </div>

      <Controls
        micOn={micOn}
        camOn={camOn}
        onToggleMic={toggleMic}
        onToggleCam={toggleCam}
        onLeave={handleLeave}
        onEnd={handleEnd}
        isHost={isHost}
      />
    </div>
  );
}