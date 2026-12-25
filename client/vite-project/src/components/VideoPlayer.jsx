// src/components/VideoPlayer.jsx
import { useEffect, useRef } from "react";

export default function VideoPlayer({ stream, muted = false, label }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="video-tile">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className="video-el"
      />
      <span className="video-label">{label}</span>
    </div>
  );
}