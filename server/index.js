
import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { ethers } from "ethers";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const scoresFile = path.join(projectRoot, "data", "scores.json");
const playersFile = path.join(projectRoot, "data", "players.json");
const walletChallenges = new Map();
const verifiedWallets = new Map();

function createWalletChallenge(address) {
  const nonce = ethers.hexlify(ethers.randomBytes(16));

  const message = [
    "TEL Arcade Wallet Verification",
    "",
    `Wallet: ${address}`,
    `Nonce: ${nonce}`,
    "Purpose: Verify ownership of this wallet.",
    "This signature does not authorize transactions."
  ].join("\n");

  walletChallenges.set(address.toLowerCase(), {
    message,
    expiresAt: Date.now() + 5 * 60 * 1000
  });

  return message;
}

app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(projectRoot, "public")));

async function readScores() {
  try {
    return JSON.parse(await fs.readFile(scoresFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function saveScores(scores) {
  await fs.mkdir(path.dirname(scoresFile), { recursive: true });
  await fs.writeFile(scoresFile, JSON.stringify(scores, null, 2));
}
async function readPlayers() {
  try {
    return JSON.parse(await fs.readFile(playersFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function savePlayers(players) {
  await fs.mkdir(path.dirname(playersFile), { recursive: true });
  await fs.writeFile(playersFile, JSON.stringify(players, null, 2));
}
app.get("/api/status", (_req, res) => {
  res.json({
    app: "TEL Arcade",
    status: "online",
    opRailKeyConfigured: Boolean(
      process.env.OPRAIL_API_KEY &&
      process.env.OPRAIL_API_KEY !== "put_your_key_here"
    )
  });
});

app.get("/api/oprail/latest-block", async (_req, res) => {
  try {
    if (!process.env.OPRAIL_API_KEY) {
      return res.status(500).json({
        ok: false,
        message: "OpRail API key is missing."
      });
    }

    const base = (process.env.OPRAIL_BASE_URL ||
      "https://api.oprail.com/adiri").replace(/\/+$/, "");

    const response = await fetch(
      `${base}/api/v1/blocks/latest`,
      {
        headers: {
          "X-API-Key": process.env.OPRAIL_API_KEY
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        error: data
      });
    }

    res.json({ ok: true, network: "Adiri", block: data });
  } catch (error) {
    res.status(500).json({
      ok: false,
      message: error.message
    });
  }
});
// Create a wallet verification challenge
app.post("/api/wallet/challenge", (req, res) => {
  try {
    const address = ethers.getAddress(req.body.address);

    const message = createWalletChallenge(address);

    res.json({
      ok: true,
      address,
      message
    });
  } catch {
    res.status(400).json({
      ok: false,
      message: "Invalid wallet address."
    });
  }
});
// Verify wallet ownership
app.post("/api/wallet/verify", (req, res) => {
  try {
    const address = ethers.getAddress(req.body.address);
    const signature = req.body.signature;
    const key = address.toLowerCase();

    const challenge = walletChallenges.get(key);

    if (!challenge || Date.now() > challenge.expiresAt) {
      walletChallenges.delete(key);
      return res.status(400).json({
        ok: false,
        message: "Challenge expired or not found. Please try again."
      });
    }

    const recoveredAddress = ethers.verifyMessage(
      challenge.message,
      signature
    );

    walletChallenges.delete(key);

    if (recoveredAddress.toLowerCase() !== key) {
      return res.status(401).json({
        ok: false,
        message: "Wallet signature did not match."
      });
    }
verifiedWallets.set(key, Date.now() + 10 * 60 * 1000);
    res.json({
      ok: true,
      verified: true,
      address,
      message: "Wallet ownership verified."
    });
  } catch {
    res.status(400).json({
      ok: false,
      message: "Signature verification failed."
    });
  }
});
// Register a verified TEL Arcade player
app.post("/api/players/register", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const address = ethers.getAddress(req.body.address);
    const key = address.toLowerCase();

    if (!/^[a-zA-Z0-9_-]{3,16}$/.test(username)) {
      return res.status(400).json({
        ok: false,
        message: "Username must be 3–16 characters using letters, numbers, _ or -."
      });
    }

    const verificationExpiry = verifiedWallets.get(key);

    if (!verificationExpiry || Date.now() > verificationExpiry) {
      verifiedWallets.delete(key);
      return res.status(401).json({
        ok: false,
        message: "Please verify your wallet signature again."
      });
    }

    const players = await readPlayers();

    const existingWallet = players.find(
      player => player.address.toLowerCase() === key
    );

    if (existingWallet) {
      return res.status(409).json({
        ok: false,
        message: "This wallet already has a player account."
      });
    }

    const existingUsername = players.find(
      player => player.username.toLowerCase() === username.toLowerCase()
    );

    if (existingUsername) {
      return res.status(409).json({
        ok: false,
        message: "That username is already taken."
      });
    }

    const player = {
      username,
      address,
      createdAt: new Date().toISOString(),
      verified: true
    };

    players.push(player);
    await savePlayers(players);
    verifiedWallets.delete(key);

    res.json({
      ok: true,
      player,
      message: "TEL Arcade player registered successfully."
    });

  } catch {
    res.status(400).json({
      ok: false,
      message: "Could not register player. Check the wallet address."
    });
  }
});
// Get the global leaderboard
app.get("/api/leaderboard", async (_req, res) => {
  try {
    const scores = await readScores();
    scores.sort((a, b) => b.score - a.score);
    res.json({ ok: true, leaderboard: scores.slice(0, 10) });
  } catch {
    res.status(500).json({ ok: false, message: "Could not load leaderboard." });
  }
});

// Submit a player's score
app.post("/api/scores", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const score = Number(req.body.score);

    if (!/^[a-zA-Z0-9_-]{3,16}$/.test(name)) {
      return res.status(400).json({
        ok: false,
        message: "Username must be 3–16 characters using letters, numbers, _ or -."
      });
    }

    if (!Number.isSafeInteger(score) || score < 0 || score > 1000000) {
      return res.status(400).json({
        ok: false,
        message: "Invalid score."
      });
    }

    const scores = await readScores();
    const existing = scores.find(
      entry => entry.name.toLowerCase() === name.toLowerCase()
    );

    if (existing) {
      if (score > existing.score) {
        existing.score = score;
        existing.updatedAt = new Date().toISOString();
      }
    } else {
      scores.push({
        name,
        score,
        updatedAt: new Date().toISOString()
      });
    }

    await saveScores(scores);

    const player = scores.find(
      entry => entry.name.toLowerCase() === name.toLowerCase()
    );

    scores.sort((a, b) => b.score - a.score);

    res.json({
      ok: true,
      personalBest: player.score,
      leaderboard: scores.slice(0, 10)
    });
  } catch {
    res.status(500).json({
      ok: false,
      message: "Could not save score."
    });
  }
});

const port = Number(process.env.PORT || 3000);

app.listen(port, () => {
  console.log(`TEL Arcade is running at http://localhost:${port}`);
});
