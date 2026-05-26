import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import { compileCode } from "./compiler";
import { saveSnippet, getSnippet } from "./db";

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.post("/api/compile", (req, res) => {
  const { code } = req.body;
  if (typeof code !== "string") {
    return res.status(400).json({ error: "No code provided" });
  }
  const result = compileCode(code);
  res.json(result);
});

app.post("/api/snippet", async (req, res) => {
  const { code } = req.body;
  try {
    const id = await saveSnippet(code);
    res.json({ id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/snippet/:id", async (req, res) => {
  try {
    const code = await getSnippet(req.params.id);
    if (code !== null) res.json({ code });
    else res.status(404).json({ error: "Not found" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Multiplayer WebSocket
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
  
  // They join a 'room' which could just correspond to their snippet ID, or a default 
  socket.on("join-room", (roomId) => {
    socket.join(roomId);
    console.log(`Socket ${socket.id} joined room ${roomId}`);
  });

  socket.on("code-change", (data) => {
    // broadcast to everyone in their room except them
    socket.to(data.roomId).emit("code-update", data.code);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`Backend Compiler API running on http://localhost:${PORT}`);
});
