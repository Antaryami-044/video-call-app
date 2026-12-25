import Meeting from "../models/Meeting.js";
import Message from "../models/Message.js";

// In-memory map: meetingId -> [ { socketId, name } ]
// Simple and fast. For scale we'd move this to Redis (mention in interview).
const rooms = new Map();

export function setupSignaling(io) {
  io.on("connection", (socket) => {
    console.log("🔌 Socket connected:", socket.id);

    socket.on("join-room", async ({ meetingId, name }) => {
      try {
        const meeting = await Meeting.findOne({ meetingId });
        if (!meeting) {
          return socket.emit("join-error", { message: "Meeting not found" });
        }
        if (meeting.status === "ended") {
          return socket.emit("join-error", { message: "Meeting has ended" });
        }

        const room = rooms.get(meetingId) || [];

        // 1:1 cap
        if (room.length >= 2) {
          return socket.emit("room-full");
        }

        // Prevent same socket joining twice
        if (room.some((p) => p.socketId === socket.id)) {
          return;
        }

        room.push({ socketId: socket.id, name });
        rooms.set(meetingId, room);

        socket.join(meetingId);
        socket.data.meetingId = meetingId;
        socket.data.name = name;

        // Tell the joiner how many people are here
        socket.emit("room-joined", {
          meetingId,
          participants: room.map((p) => ({ socketId: p.socketId, name: p.name })),
        });

        // Tell the existing peer someone arrived
        socket.to(meetingId).emit("peer-joined", {
          socketId: socket.id,
          name,
        });
      } catch (err) {
        console.error("join-room error:", err);
        socket.emit("join-error", { message: "Failed to join room" });
      }
    });

    // ---- WebRTC signaling relays ----
    // Each relay forwards the payload to the OTHER person in the room.

    socket.on("offer", ({ meetingId, offer }) => {
      socket.to(meetingId).emit("offer", { from: socket.id, offer });
    });

    socket.on("answer", ({ meetingId, answer }) => {
      socket.to(meetingId).emit("answer", { from: socket.id, answer });
    });

    socket.on("ice-candidate", ({ meetingId, candidate }) => {
      socket.to(meetingId).emit("ice-candidate", {
        from: socket.id,
        candidate,
      });
    });

    // ---- Chat ----
    socket.on("chat-message", async ({ meetingId, text }) => {
      try {
        const trimmed = (text || "").trim().slice(0, 1000);
        if (!trimmed) return;

        const message = await Message.create({
          meetingId,
          senderName: socket.data.name || "Anonymous",
          text: trimmed,
        });

        io.to(meetingId).emit("chat-message", {
          _id: message._id,
          senderName: message.senderName,
          text: message.text,
          createdAt: message.createdAt,
        });
      } catch (err) {
        console.error("chat-message error:", err);
      }
    });

    // ---- Disconnect cleanup ----
    socket.on("disconnect", () => {
      const meetingId = socket.data.meetingId;
      if (!meetingId) return;

      const room = rooms.get(meetingId) || [];
      const updated = room.filter((p) => p.socketId !== socket.id);

      if (updated.length === 0) {
        rooms.delete(meetingId);
      } else {
        rooms.set(meetingId, updated);
      }

      socket.to(meetingId).emit("peer-left", { socketId: socket.id });
      console.log("🔌 Socket disconnected:", socket.id);
    });
  });
}