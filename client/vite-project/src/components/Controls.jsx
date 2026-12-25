// src/components/Controls.jsx
export default function Controls({
  micOn,
  camOn,
  onToggleMic,
  onToggleCam,
  onLeave,
  onEnd,
  isHost,
}) {
  return (
    <div className="controls">
      <div className="controls-group">
        <button
          onClick={onToggleMic}
          className={`ctrl-btn ${micOn ? "" : "off"}`}
          title={micOn ? "Mute microphone" : "Unmute microphone"}
        >
          {micOn ? (
            <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="11" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0" />
              <line x1="12" y1="17" x2="12" y2="21" />
              <line x1="8" y1="21" x2="16" y2="21" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <line x1="2" y1="2" x2="22" y2="22" />
              <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
              <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
              <path d="M17 16.95A7 7 0 0 1 5 10v-1" />
              <path d="M19 10v1a7 7 0 0 1-.11 1.23" />
              <line x1="12" y1="17" x2="12" y2="21" />
              <line x1="8" y1="21" x2="16" y2="21" />
            </svg>
          )}
          <span>{micOn ? "Mic" : "Muted"}</span>
        </button>

        <button
          onClick={onToggleCam}
          className={`ctrl-btn ${camOn ? "" : "off"}`}
          title={camOn ? "Turn camera off" : "Turn camera on"}
        >
          {camOn ? (
            <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <line x1="2" y1="2" x2="22" y2="22" />
              <path d="M16 16H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1" />
              <path d="M10 5h4a2 2 0 0 1 2 2v3l5-3v10l-5-3" />
            </svg>
          )}
          <span>{camOn ? "Camera" : "Cam Off"}</span>
        </button>
      </div>

      <div className="controls-divider" />

      <div className="controls-group">
        <button onClick={onLeave} className="ctrl-btn leave" title="Leave call">
          <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>Leave</span>
        </button>

        {isHost && (
          <button onClick={onEnd} className="ctrl-btn end" title="End call for everyone">
            <svg viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
            <span>End Call</span>
          </button>
        )}
      </div>
    </div>
  );
}