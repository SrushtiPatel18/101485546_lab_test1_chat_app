const express = require("express");
const router = express.Router();
const User = require("../models/User");

// SIGNUP
router.post("/signup", async (req, res) => {
  try {
    const { username, firstname, lastname, password } = req.body;

    const user = await User.create({ username, firstname, lastname, password });
    return res.status(201).json({ message: "Signup successful", user: { username: user.username } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Username already exists" });
    }
    return res.status(400).json({ message: err.message });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ username }).lean();
    if (!user) return res.status(401).json({ message: "Invalid username/password" });
    if (user.password !== password) return res.status(401).json({ message: "Invalid username/password" });

    return res.json({
      message: "Login successful",
      user: { username: user.username, firstname: user.firstname, lastname: user.lastname }
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

module.exports = router;
