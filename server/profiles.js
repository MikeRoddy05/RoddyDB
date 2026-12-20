const express = require("express");
const pool = require("./db");
const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name FROM roddy_profiles ORDER BY id");
    res.json(result.rows);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not load profiles" });
  }
});

router.post("/", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) return res.status(400).json({ error: "Profile name is required" });
  try {
    const result = await pool.query("INSERT INTO roddy_profiles (name) VALUES ($1) RETURNING id, name", [name]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create profile" });
  }
});

router.put("/:profileId", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!/^[1-9][0-9]*$/.test(req.params.profileId) || !name) {
    return res.status(400).json({ error: "Invalid profile" });
  }
  try {
    const result = await pool.query("UPDATE roddy_profiles SET name = $2 WHERE id = $1 RETURNING id, name",
      [req.params.profileId, name]);
    if (!result.rows.length) return res.status(404).json({ error: "Profile not found" });
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not rename profile" });
  }
});

module.exports = router;
