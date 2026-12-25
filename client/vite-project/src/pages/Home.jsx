import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";

export default function Home() {
  const navigate = useNavigate();

  const [hostName, setHostName] = useState("");
  const [joinId, setJoinId] = useState("");
  const [joinName, setJoinName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    setError("");

    if (!hostName.trim()) {
      setError("Please enter your name");
      return;
    }

    setLoading(true);
    try {
      const meeting = await api.createMeeting(hostName.trim());
      navigate(
        `/room/${meeting.meetingId}?name=${encodeURIComponent(hostName.trim())}`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleJoin(e) {
    e.preventDefault();
    setError("");

    const id = joinId.trim();
    if (!id) {
      setError("Please enter a meeting ID or link");
      return;
    }
    if (!joinName.trim()) {
      setError("Please enter your name");
      return;
    }

    const extractedId = id.includes("/room/")
      ? id.split("/room/")[1].split("?")[0]
      : id;

    navigate(
      `/room/${extractedId}?name=${encodeURIComponent(joinName.trim())}`
    );
  }

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-header">
          <div className="brand-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </div>
          <div className="home-title-wrap">
            <h1>Video Call</h1>
            <p className="subtitle">Simple 1:1 real-time video calls</p>
          </div>
        </header>

        {error && <div className="error">{error}</div>}

        <div className="card">
          <h2>Start a new call</h2>
          <form onSubmit={handleCreate}>
            <input
              type="text"
              placeholder="Your name"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              maxLength={50}
            />
            <button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Room"}
            </button>
          </form>
        </div>

        <div className="card">
          <h2>Join a call</h2>
          <form onSubmit={handleJoin}>
            <input
              type="text"
              placeholder="Meeting ID or link"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value)}
            />
            <input
              type="text"
              placeholder="Your name"
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              maxLength={50}
            />
            <button type="submit">Join Room</button>
          </form>
        </div>
      </div>
    </div>
  );
}