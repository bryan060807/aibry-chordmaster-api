const express = require("express");
const { Pool } = require("pg");
const cors = require("cors");
const helmet = require("helmet");
require("dotenv").config();

const app = express();
const port = Number(process.env.PORT || 3002);
const defaultAllowedOrigins = [
  "https://chordmaster.aibry.shop",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://windows.local:5173",
  "http://localhost:3200",
  "http://127.0.0.1:3200",
  "http://windows.local:3200",
];

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required. Point it at Fedora Postgres, not a local Windows database.");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const configuredAllowedOrigins = (process.env.AUTH_ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = [...new Set([...defaultAllowedOrigins, ...configuredAllowedOrigins])];

app.use(express.json({ limit: "1mb" }));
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

function normalizeString(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeNullableString(value) {
  const normalized = normalizeString(value);
  return normalized || null;
}

function normalizeNullableInteger(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 0) {
    return null;
  }

  return numeric;
}

function normalizeNullableDecimal(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return null;
  }

  return numeric.toFixed(2);
}

function normalizeSongPayload(payload = {}, { requireTitle = true } = {}) {
  const trackTitle = normalizeString(payload.track_title, "Untitled song");

  if (requireTitle && !trackTitle) {
    return { error: "track_title is required" };
  }

  const bpm = normalizeNullableInteger(payload.bpm);
  if (payload.bpm !== undefined && payload.bpm !== null && payload.bpm !== "" && bpm === null) {
    return { error: "bpm must be a non-negative integer" };
  }

  const fileSizeMb = normalizeNullableDecimal(payload.file_size_mb);
  if (
    payload.file_size_mb !== undefined &&
    payload.file_size_mb !== null &&
    payload.file_size_mb !== "" &&
    fileSizeMb === null
  ) {
    return { error: "file_size_mb must be a non-negative number" };
  }

  return {
    value: {
      track_title: trackTitle || "Untitled song",
      musical_key: normalizeNullableString(payload.musical_key),
      bpm,
      chord_sheet_pro: normalizeString(payload.chord_sheet_pro),
      chord_sheet_beg: normalizeString(payload.chord_sheet_beg),
      file_size_mb: fileSizeMb,
      project_tag: normalizeNullableString(payload.project_tag) || "AIBRY_ChordMaster",
    },
  };
}

async function createSong(songInput) {
  const result = await pool.query(
    `INSERT INTO songs (
      track_title,
      musical_key,
      bpm,
      chord_sheet_pro,
      chord_sheet_beg,
      file_size_mb,
      project_tag
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING
      id,
      track_title,
      musical_key,
      bpm,
      chord_sheet_pro,
      chord_sheet_beg,
      file_size_mb,
      created_at,
      last_accessed,
      project_tag`,
    [
      songInput.track_title,
      songInput.musical_key,
      songInput.bpm,
      songInput.chord_sheet_pro,
      songInput.chord_sheet_beg,
      songInput.file_size_mb,
      songInput.project_tag,
    ],
  );

  return result.rows[0];
}

async function listSongs(limit) {
  const baseQuery = `SELECT
    id,
    track_title,
    musical_key,
    bpm,
    created_at,
    last_accessed,
    file_size_mb,
    COALESCE(NULLIF(TRIM(chord_sheet_pro), ''), NULLIF(TRIM(chord_sheet_beg), '')) AS chord_preview,
    LENGTH(TRIM(COALESCE(chord_sheet_pro, ''))) > 0 AS has_pro_sheet,
    LENGTH(TRIM(COALESCE(chord_sheet_beg, ''))) > 0 AS has_beginner_sheet
  FROM songs
  ORDER BY COALESCE(last_accessed, created_at) DESC, created_at DESC`;

  const result =
    Number.isInteger(limit) && limit > 0
      ? await pool.query(`${baseQuery} LIMIT $1`, [limit])
      : await pool.query(baseQuery);

  return result.rows;
}

async function getSongById(id) {
  const result = await pool.query(
    `UPDATE songs
    SET last_accessed = NOW()
    WHERE id = $1
    RETURNING
      id,
      track_title,
      musical_key,
      bpm,
      chord_sheet_pro,
      chord_sheet_beg,
      file_size_mb,
      created_at,
      last_accessed,
      project_tag,
      song_data`,
    [id],
  );

  return result.rows[0] || null;
}

api.get("/me", (_req, res) => {
  res.json({ id: "shared", email: "shared@chordmaster.local", shared: true });
});

api.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      status: "Connected",
      service: "aibry-chordmaster-api",
      database: "PostgreSQL_Locked",
    });
  } catch (err) {
    console.error("api health error", err);
    res.status(500).json({ ok: false, error: "Database health probe failed" });
  }
});

api.post("/save-song", async (req, res) => {
  const normalized = normalizeSongPayload(req.body);
  if (normalized.error) {
    return res.status(400).json({ error: normalized.error });
  }

  try {
    res.status(201).json(await createSong(normalized.value));
  } catch (err) {
    console.error("save-song error", err);
    res.status(500).json({ error: "Failed to save song" });
  }
});

api.get("/history", async (_req, res) => {
  try {
    res.json(await listSongs(20));
  } catch (err) {
    console.error("history list error", err);
    res.status(500).json({ error: "Failed to fetch song history" });
  }
});

api.get("/history/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const song = await getSongById(id);

    if (!song) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json(song);
  } catch (err) {
    console.error("history detail error", err);
    res.status(500).json({ error: "Failed to fetch song history item" });
  }
});

api.get("/songs", async (_req, res) => {
  try {
    res.json(await listSongs());
  } catch (err) {
    console.error("get songs error", err);
    res.status(500).json({ error: "Failed to fetch songs" });
  }
});

api.post("/songs", async (req, res) => {
  const normalized = normalizeSongPayload(req.body);
  if (normalized.error) {
    return res.status(400).json({ error: normalized.error });
  }

  try {
    res.status(201).json(await createSong(normalized.value));
  } catch (err) {
    console.error("create song error", err);
    res.status(500).json({ error: "Failed to create song" });
  }
});

api.get("/songs/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const song = await getSongById(id);

    if (!song) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json(song);
  } catch (err) {
    console.error("get song error", err);
    res.status(500).json({ error: "Failed to fetch song" });
  }
});

api.put("/songs/:id", async (req, res) => {
  const { id } = req.params;
  const allowedFields = [
    "track_title",
    "musical_key",
    "bpm",
    "chord_sheet_pro",
    "chord_sheet_beg",
    "file_size_mb",
    "project_tag",
  ];
  const presentFields = allowedFields.filter((field) => Object.prototype.hasOwnProperty.call(req.body, field));

  if (presentFields.length === 0) {
    return res.status(400).json({ error: "No song fields were provided" });
  }

  const normalized = normalizeSongPayload(req.body, {
    requireTitle: presentFields.includes("track_title"),
  });
  if (normalized.error) {
    return res.status(400).json({ error: normalized.error });
  }

  const valuesByField = normalized.value;
  const assignments = presentFields.map((field, index) => `${field} = $${index + 2}`);
  const values = presentFields.map((field) => valuesByField[field]);

  try {
    const result = await pool.query(
      `UPDATE songs
      SET ${assignments.join(", ")}, last_accessed = NOW()
      WHERE id = $1
      RETURNING
        id,
        track_title,
        musical_key,
        bpm,
        chord_sheet_pro,
        chord_sheet_beg,
        file_size_mb,
        created_at,
        last_accessed,
        project_tag,
        song_data`,
      [id, ...values],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error("update song error", err);
    res.status(500).json({ error: "Failed to update song" });
  }
});

app.use("/api", api);

app.listen(port, "0.0.0.0", () => {
  console.log(`aibry-chordmaster-api listening on ${port}`);
});
