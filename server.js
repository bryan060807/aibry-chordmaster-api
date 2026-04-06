const express = require("express");
const { Pool } = require("pg");
const cors = require("cors");
const helmet = require("helmet");
require("dotenv").config();

const app = express();
const port = Number(process.env.PORT || 3002);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const allowedOrigins = (process.env.AUTH_ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(express.json());
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
  }),
);

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "aibry-chordmaster-api" });
});

const api = express.Router();

api.get("/me", (_req, res) => {
  res.json({ id: "shared", email: "shared@chordmaster.local", shared: true });
});

api.post("/save-song", async (req, res) => {
  const { track_title } = req.body;

  if (!track_title || typeof track_title !== "string") {
    return res.status(400).json({ error: "track_title is required" });
  }

  try {
    const result = await pool.query(
      "INSERT INTO songs (track_title, chord_sheet_pro, chord_sheet_beg) VALUES ($1, $2, $3) RETURNING id, track_title, created_at",
      [track_title, "", ""],
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error("save-song error", err);
    res.status(500).json({ error: "Failed to save song" });
  }
});

api.get("/songs", async (_req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, track_title, created_at FROM songs ORDER BY created_at DESC",
    );

    res.json(result.rows);
  } catch (err) {
    console.error("get songs error", err);
    res.status(500).json({ error: "Failed to fetch songs" });
  }
});

api.get("/songs/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "SELECT * FROM songs WHERE id = $1",
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error("get song error", err);
    res.status(500).json({ error: "Failed to fetch song" });
  }
});

app.use("/api", api);

app.listen(port, "0.0.0.0", () => {
  console.log(`aibry-chordmaster-api listening on ${port}`);
});
