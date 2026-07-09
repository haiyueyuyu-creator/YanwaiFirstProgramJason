import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 5173);

const envPath = join(root, ".env");
if (existsSync(envPath)) {
  const rows = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const row of rows) {
    const match = row.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

async function serveFile(pathname, res) {
  const clean = normalize(pathname === "/" ? "/index.html" : pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(root, clean);
  const body = await readFile(filePath);
  res.writeHead(200, { "content-type": types[extname(filePath)] || "application/octet-stream" });
  res.end(body);
}

function extractOpenAiText(data) {
  return data.output_text ||
    data.output?.flatMap((item) => item.content || []).map((item) => item.text || "").join("") ||
    "";
}

function extractChatText(data) {
  return data.choices?.[0]?.message?.content ||
    data.choices?.[0]?.text ||
    "";
}

function buildExpressionPrompt(payload) {
  return [
    "You are the non-diagnostic expression collaborator for Unspoken Forms / 言外.",
    "Generate three expression texts from the user's multimodal affective exposure parameters.",
    "These texts help the user communicate; they are not diagnosis, therapy, or emotion classification.",
    "Do not use illness labels. Do not make conclusions for the user. Preserve the user's right to interpret.",
    payload.languageInstruction || "请使用中文生成所有输出文本。",
    "Return strict JSON only. Do not use Markdown. Format: {\"self\":\"...\",\"close\":\"...\",\"care\":\"...\"}.",
    "self: private expression for the user.",
    "close: gentle expression for someone close to the user.",
    "care: clear non-diagnostic expression for a teacher, counselor, or caregiver.",
    `Input payload: ${JSON.stringify(payload)}`,
  ].join("\n");
}

async function callDashScope(prompt, apiKey) {
  const model = process.env.DASHSCOPE_MODEL || process.env.ALIYUN_MODEL || "qwen-plus";
  const response = await fetch("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: "You write restrained, poetic, non-diagnostic affective expression texts for an interactive art system.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.72,
    }),
  });
  const data = await response.json();
  return {
    ok: response.ok,
    text: extractChatText(data),
    provider: "DashScope",
    model,
    raw: response.ok ? undefined : data,
  };
}

async function callOpenAi(prompt, apiKey) {
  const model = process.env.OPENAI_MODEL || "gpt-5.5";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model, input: prompt }),
  });
  const data = await response.json();
  return {
    ok: response.ok,
    text: extractOpenAiText(data),
    provider: "OpenAI",
    model,
    raw: response.ok ? undefined : data,
  };
}

async function handleAi(req, res) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  const payload = body.payload || body;
  const requestedProvider = String(req.headers["x-ai-provider"] || body.provider || "").toLowerCase();
  const manualKey = req.headers["x-ai-key"] || req.headers["x-dashscope-key"] || body.apiKey;
  const dashScopeKey = process.env.DASHSCOPE_API_KEY || process.env.ALIYUN_API_KEY ||
    (requestedProvider !== "openai" ? manualKey : "");
  const openAiKey = process.env.OPENAI_API_KEY ||
    (requestedProvider === "openai" ? manualKey || req.headers["x-openai-key"] : "");

  if (!dashScopeKey && !openAiKey) {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, reason: "DASHSCOPE_API_KEY / ALIYUN_API_KEY / OPENAI_API_KEY is not set" }));
    return;
  }

  const prompt = buildExpressionPrompt(payload);

  try {
    const result = dashScopeKey
      ? await callDashScope(prompt, dashScopeKey)
      : await callOpenAi(prompt, openAiKey);
    res.writeHead(result.ok ? 200 : 502, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(result));
  } catch (error) {
    res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, reason: error.message }));
  }
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === "/api/express" && req.method === "POST") {
      await handleAi(req, res);
      return;
    }
    await serveFile(decodeURIComponent(url.pathname), res);
  } catch (error) {
    res.writeHead(error.code === "ENOENT" ? 404 : 500, { "content-type": "text/plain; charset=utf-8" });
    res.end(error.code === "ENOENT" ? "Not found" : error.stack);
  }
}).listen(port, () => {
  console.log(`Yanwai demo running at http://localhost:${port}`);
});
