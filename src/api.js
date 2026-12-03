// SSE client for FLEE AI Render backend (/api/chat, /api/reset)

export async function streamChat({
  serverUrl,
  apiKey,
  userId,
  chatId,
  userName,
  prompt,
  attachment,
  onTool,
  onDone,
  onError
}) {
  const base = String(serverUrl || "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("Ayarlardan FLEE AI Sunucu URL'sini (Render linkini) gir.");
  }

  const headers = { "Content-Type": "application/json" };
  if (apiKey?.trim()) headers["X-App-Key"] = apiKey.trim();

  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      userId,
      chatId,
      userName,
      prompt,
      attachment
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Sunucu hatasi (${res.status}): ${errText.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const block of parts) {
      const lines = block.split("\n");
      let eventType = "message";
      let dataStr = "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;

      try {
        const parsed = JSON.parse(dataStr);
        if (eventType === "tool") onTool?.(parsed.message);
        else if (eventType === "done") onDone?.(parsed);
        else if (eventType === "error") onError?.(parsed.message);
      } catch {}
    }
  }
}

export async function resetRemoteChat({ serverUrl, apiKey, userId, chatId }) {
  const base = String(serverUrl || "").trim().replace(/\/+$/, "");
  if (!base) return;
  const headers = { "Content-Type": "application/json" };
  if (apiKey?.trim()) headers["X-App-Key"] = apiKey.trim();
  await fetch(`${base}/api/reset`, {
    method: "POST",
    headers,
    body: JSON.stringify({ userId, chatId })
  }).catch(() => {});
}
