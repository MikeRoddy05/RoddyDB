const express = require("express");
const pool = require("./db");

const router = express.Router();

function serializeDatabase(database) {
  return {
    id: database.id,
    name: database.name,
    description: database.description || "",
    publicId: database.public_id
  };
}

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT d.id, d.name, d.description, d.public_id
       FROM roddy_followed_databases f
       JOIN roddy_databases d ON d.id = f.database_id
       WHERE f.user_cognito_sub = $1
         AND d.public_enabled = true
       ORDER BY f.followed_at DESC, d.id`,
      [req.user.sub]
    );
    res.json(result.rows.map(serializeDatabase));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not load followed databases" });
  }
});

router.post("/:publicId", async (req, res) => {
  try {
    const result = await pool.query(
      `INSERT INTO roddy_followed_databases (user_cognito_sub, database_id)
       SELECT $1, id
       FROM roddy_databases
       WHERE public_id = $2 AND public_enabled = true
       ON CONFLICT (user_cognito_sub, database_id) DO NOTHING
       RETURNING database_id`,
      [req.user.sub, req.params.publicId]
    );

    if (!result.rows.length) {
      const existing = await pool.query(
        `SELECT d.id
         FROM roddy_followed_databases f
         JOIN roddy_databases d ON d.id = f.database_id
         WHERE f.user_cognito_sub = $1
           AND d.public_id = $2
           AND d.public_enabled = true`,
        [req.user.sub, req.params.publicId]
      );
      if (!existing.rows.length) {
        return res.status(404).json({ error: "Public database not found" });
      }
    }

    const database = await pool.query(
      `SELECT id, name, description, public_id
       FROM roddy_databases
       WHERE public_id = $1 AND public_enabled = true`,
      [req.params.publicId]
    );
    res.status(201).json(serializeDatabase(database.rows[0]));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not follow public database" });
  }
});

router.delete("/:publicId", async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM roddy_followed_databases f
       USING roddy_databases d
       WHERE f.database_id = d.id
         AND f.user_cognito_sub = $1
         AND d.public_id = $2
       RETURNING f.database_id`,
      [req.user.sub, req.params.publicId]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Followed database not found" });
    }
    res.json({ followed: false });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not unfollow public database" });
  }
});

module.exports = router;
