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
  const name = searchParams.get("name") || "Guest";
  const navigate = useNavigate();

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

  // Create peer connection + attach local tracks + wire events
  const createPeer = useCallback(() => {
    const peer = new RTCPeerConnection(ICE_SERVERS);
    peerRef.current = peer;

    // Send our local tracks to the remote
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        peer.addTrack(track, localStreamRef.current);
      });
    }

    // When remote sends tracks, show them
    peer.ontrack = (event) => {
      const [stream] = event.streams;
      setRemoteStream(stream);
    };

    // Forward ICE candidates via signaling server
    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("ice-candidate", {
          meetingId,
          candidate: event.candidate,
        });
      }
    };

    // Handle connection failures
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

  // Main effect — runs once when room mounts
  useEffect(() => {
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
        setIsHost(meeting.hostName === name);

        // 2. Get local media
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);

        // 3. Register participant in DB
        await api.joinMeeting(meetingId, name);

        // 4. Load chat history
        const history = await api.getMessages(meetingId);
        if (mounted) setMessages(history);

        // 5. Connect socket + join room
        socket.connect();
        socket.emit("join-room", { meetingId, name });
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
      // If someone is already here, we are the initiator (we send the offer)
      const others = participants.filter((p) => p.socketId !== socket.id);
      if (others.length > 0) {
        remoteSocketIdRef.current = others[0].socketId;
        isInitiatorRef.current = true;
        createPeer();
        // Create offer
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
      // Existing peer waits for offer — just create peer
      if (!peerRef.current) {
        createPeer();
      }
    };

    const onOffer = async ({ offer }) => {
      try {
        if (!peerRef.current) createPeer();
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(offer));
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
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));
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
      // Remote disconnected — clear remote stream + close peer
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
  }, [meetingId, name, createPeer, cleanup]);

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
    const url = `${window.location.origin}/room/${meetingId}?name=`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // --- Render ---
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
        <span>Meeting: <strong>{meetingId}</strong></span>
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
            <VideoPlayer stream={localStream} muted label={`You (${name})`} />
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