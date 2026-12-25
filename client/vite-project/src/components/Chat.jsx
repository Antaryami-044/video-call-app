// src/components/Chat.jsx
import { useState } from "react";

export default function Chat({ messages, onSend }) {
  const [text, setText] = useState("");

  function submit(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText("");
  }

  return (
    <div className="chat">
      <h3>Chat</h3>
      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="chat-empty">No messages yet</p>
        )}
        {messages.map((m) => (
          <div key={m._id || m.createdAt} className="chat-msg">
            <strong>{m.senderName}:</strong> {m.text}
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="chat-form">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          maxLength={1000}
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}