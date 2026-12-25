import express from "express";
import { nanoid } from "nanoid";
import Meeting from "../models/Meeting.js";
import Participant from "../models/Participant.js";

const router = express.Router();

// POST /api/meetings — create a new room
router.post("/", async (req, res) => {
  try {
    const { hostName } = req.body;

    if (!hostName || !hostName.trim()) {
      return res.status(400).json({ error: "hostName is required" });
    }

    const meetingId = nanoid(8); // e.g. "aB3xK9pQ"

    const meeting = await Meeting.create({
      meetingId,
      hostName: hostName.trim(),
    });

    res.status(201).json({
      meetingId: meeting.meetingId,
      hostName: meeting.hostName,
      status: meeting.status,
      createdAt: meeting.createdAt,
    });
  } catch (err) {
    console.error("Create meeting error:", err);
    res.status(500).json({ error: "Failed to create meeting" });
  }
});

// GET /api/meetings/:meetingId — check room exists + status
router.get("/:meetingId", async (req, res) => {
  try {
    const meeting = await Meeting.findOne({
      meetingId: req.params.meetingId,
    });

    if (!meeting) {
      return res.status(404).json({ error: "Meeting not found" });
    }

    res.json({
      meetingId: meeting.meetingId,
      hostName: meeting.hostName,
      status: meeting.status,
      createdAt: meeting.createdAt,
      endedAt: meeting.endedAt,
    });
  } catch (err) {
    console.error("Get meeting error:", err);
    res.status(500).json({ error: "Failed to fetch meeting" });
  }
});

// POST /api/meetings/:meetingId/join — register a participant
router.post("/:meetingId/join", async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "name is required" });
    }

    const meeting = await Meeting.findOne({
      meetingId: req.params.meetingId,
    });

    if (!meeting) {
      return res.status(404).json({ error: "Meeting not found" });
    }

    if (meeting.status === "ended") {
      return res.status(410).json({ error: "Meeting has ended" });
    }

    const participant = await Participant.create({
      meetingId: meeting.meetingId,
      name: name.trim(),
    });

    res.status(201).json({
      participantId: participant._id,
      meetingId: meeting.meetingId,
      name: participant.name,
      joinedAt: participant.joinedAt,
    });
  } catch (err) {
    console.error("Join meeting error:", err);
    res.status(500).json({ error: "Failed to join meeting" });
  }
});

// POST /api/meetings/:meetingId/end — end the meeting
router.post("/:meetingId/end", async (req, res) => {
  try {
    const meeting = await Meeting.findOneAndUpdate(
      { meetingId: req.params.meetingId, status: "active" },
      { status: "ended", endedAt: new Date() },
      { new: true }
    );

    if (!meeting) {
      return res.status(404).json({ error: "Active meeting not found" });
    }

    res.json({
      meetingId: meeting.meetingId,
      status: meeting.status,
      endedAt: meeting.endedAt,
    });
  } catch (err) {
    console.error("End meeting error:", err);
    res.status(500).json({ error: "Failed to end meeting" });
  }
});

export default router;