const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  createMeeting: (hostName) =>
    request("/api/meetings", {
      method: "POST",
      body: JSON.stringify({ hostName }),
    }),

  getMeeting: (meetingId) => request(`/api/meetings/${meetingId}`),

  joinMeeting: (meetingId, name) =>
    request(`/api/meetings/${meetingId}/join`, {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  endMeeting: (meetingId) =>
    request(`/api/meetings/${meetingId}/end`, { method: "POST" }),

  getMessages: (meetingId) =>
    request(`/api/meetings/${meetingId}/messages`),
};