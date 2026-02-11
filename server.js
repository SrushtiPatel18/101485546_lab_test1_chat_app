require("dotenv").config();
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");

const GroupMessage = require("./models/GroupMessage");
const PrivateMessage = require("./models/PrivateMessage");
const User = require("./models/User");

const authRoutes = require("./routes/auth");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/public", express.static("public"));
app.use("/view", express.static("view"));

app.use("/api/auth", authRoutes);

app.get("/", (req, res) => {
  res.send("Chat server running");
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.log("MongoDB error:", err.message));


const roomUsers = {};
const socketSession = {};

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // JOIN ROOM
  socket.on("joinRoom", ({ username, room }) => {
    socket.join(room);
    socketSession[socket.id] = { username, room };

    if (!roomUsers[room]) roomUsers[room] = new Set();
    roomUsers[room].add(username);

    io.to(room).emit("systemMessage", `${username} joined ${room}`);
    io.to(room).emit("roomUsers", Array.from(roomUsers[room]));
  });

  // LEAVE ROOM
  socket.on("leaveRoom", () => {
    const session = socketSession[socket.id];
    if (!session) return;

    const { username, room } = session;

    socket.leave(room);

    if (roomUsers[room]) {
      roomUsers[room].delete(username);
      io.to(room).emit("roomUsers", Array.from(roomUsers[room]));
    }

    io.to(room).emit("systemMessage", `${username} left ${room}`);
    delete socketSession[socket.id];
  });

  // ROOM MESSAGE (GROUP)
  socket.on("roomMessage", async ({ from_user, room, message }) => {
    const saved = await GroupMessage.create({ from_user, room, message });
    io.to(room).emit("roomMessage", {
      from_user: saved.from_user,
      room: saved.room,
      message: saved.message,
      date_sent: saved.date_sent
    });
  });

  // PRIVATE MESSAGE
  socket.on("privateMessage", async ({ from_user, to_user, message }) => {
    const saved = await PrivateMessage.create({ from_user, to_user, message });
    // Send to both sender + receiver (client filters display)
    io.emit("privateMessage", {
      from_user: saved.from_user,
      to_user: saved.to_user,
      message: saved.message,
      date_sent: saved.date_sent
    });
  });

  socket.on("typingPrivate", ({ from_user, to_user, isTyping }) => {
    io.emit("typingPrivate", { from_user, to_user, isTyping });
  });

  socket.on("disconnect", () => {
    const session = socketSession[socket.id];
    if (session) {
      const { username, room } = session;
      if (roomUsers[room]) {
        roomUsers[room].delete(username);
        io.to(room).emit("roomUsers", Array.from(roomUsers[room]));
        io.to(room).emit("systemMessage", `${username} disconnected`);
      }
      delete socketSession[socket.id];
    }
    console.log("User disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
