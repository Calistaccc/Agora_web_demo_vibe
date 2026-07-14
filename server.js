const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { RtcRole, RtcTokenBuilder } = require("agora-token");

loadEnvFile();

const APP_ID = process.env.AGORA_APP_ID || "3655007bfa86465f881a3f8dd1a7c647";
const APP_CERTIFICATE = process.env.AGORA_APP_CERTIFICATE;
const TOKEN_TTL_SECONDS = 60 * 60;
const PORT = Number(process.env.PORT || 5173);
const PUBLIC_DIR = __dirname;

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/rtc-token") {
    handleTokenRequest(url, res);
    return;
  }

  serveStaticFile(url.pathname, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Agora demo running at http://localhost:${PORT}`);
  console.log("For another device, use this computer's LAN IP with the same port.");
});

function handleTokenRequest(url, res) {
  const channelName = (url.searchParams.get("channelName") || "").trim();
  const uid = Number(url.searchParams.get("uid"));

  if (!APP_CERTIFICATE) {
    sendJson(res, 500, {
      error: "AGORA_APP_CERTIFICATE is missing. Add it to .env or environment variables.",
    });
    return;
  }

  if (!channelName) {
    sendJson(res, 400, { error: "channelName is required" });
    return;
  }

  if (!Number.isSafeInteger(uid) || uid <= 0) {
    sendJson(res, 400, { error: "uid must be a positive integer" });
    return;
  }

  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const token = RtcTokenBuilder.buildTokenWithUid(
    APP_ID,
    APP_CERTIFICATE,
    channelName,
    uid,
    RtcRole.PUBLISHER,
    TOKEN_TTL_SECONDS,
    TOKEN_TTL_SECONDS,
  );

  sendJson(res, 200, {
    appId: APP_ID,
    channelName,
    uid,
    token,
    expiresAt,
  });
}

function serveStaticFile(urlPath, res) {
  const pathname = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));

  if (!filePath.startsWith(PUBLIC_DIR) || filePath.includes("node_modules")) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }

    const [key, ...valueParts] = trimmed.split("=");
    const value = valueParts.join("=").trim().replace(/^["']|["']$/g, "");

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}
