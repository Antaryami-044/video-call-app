import express from "express";
import Message from "../models/Message.js";

const router = express.Router();

// GET /api/meetings/:meetingId/messages — chat history
router.get("/:meetingId/messages", async (req, res) => {
  try {
    const messages = await Message.find({
      meetingId: req.params.meetingId,
    })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    res.json(messages);
  } catch (err) {
    console.error("Get messages error:", err);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

export default router;