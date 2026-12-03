import React, { useEffect, useRef, useState } from "react";
import { marked } from "marked";
import {
  FolderOpen,
  Menu,
  Moon,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sun,
  Trash2,
  Wrench,
  X
} from "lucide-react";
import SkyBackground from "./components/SkyBackground.jsx";
import { resetRemoteChat, streamChat } from "./api.js";

marked.setOptions({ breaks: true, gfm: true });

const STORAGE_CHATS = "fleeai_chats_v1";
const STORAGE_SETTINGS = "fleeai_settings_v1";

function loadSettings() {
  try {
    return {
      theme: "light",
      serverUrl: "",
      apiKey: "",
      userName: "Kullanici",
      userId: `flee_${Math.random().toString(36).slice(2, 10)}`,
      ...JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || "{}")
    };
  } catch {
    return { theme: "light", serverUrl: "", apiKey: "", userName: "Kullanici", userId: "flee_user" };
  }
}

function loadChats() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_CHATS) || "[]");
    if (Array.isArray(list) && list.length > 0) return list;
  } catch {}
  return [{ id: `chat_${Date.now()}`, title: "Yeni Sohbet", messages: [] }];
}

function renderLinkifiedText(text) {
  const urlRe = /(https?:\/\/[^\s<]+)/g;
  const parts = String(text || "").split(urlRe);
  return parts.map((p, idx) =>
    urlRe.test(p) ? (
      <a key={idx} href={p} target="_blank" rel="noreferrer">
        {p}
      </a>
    ) : (
      <React.Fragment key={idx}>{p}</React.Fragment>
    )
  );
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [chats, setChats] = useState(loadChats);
  const [activeChatId, setActiveChatId] = useState(() => loadChats()[0].id);
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [input, setInput] = useState("");
  const [pendingFile, setPendingFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingPct, setLoadingPct] = useState(0);
  const [liveTools, setLiveTools] = useState([]);
  const [workspaceDir, setWorkspaceDir] = useState("");

  const fileInputRef = useRef(null);
  const scrollEndRef = useRef(null);

  const isElectron = Boolean(window.fleeDesktop);
  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CHATS, JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length, liveTools.length, loading]);

  // Animated loading percentage while waiting for agent loop
  useEffect(() => {
    if (!loading) {
      setLoadingPct(0);
      return;
    }
    setLoadingPct(7);
    const id = setInterval(() => {
      setLoadingPct((p) => {
        if (p >= 98) return 98;
        return Math.min(98, p + Math.max(1, Math.floor((98 - p) * 0.18 + Math.random() * 4)));
      });
    }, 900);
    return () => clearInterval(id);
  }, [loading]);

  const updateChatMessages = (chatId, updater, newTitle) => {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        const msgs = typeof updater === "function" ? updater(c.messages) : updater;
        return { ...c, title: newTitle || c.title, messages: msgs };
      })
    );
  };

  const handleNewChat = () => {
    const fresh = { id: `chat_${Date.now()}`, title: "Yeni Sohbet", messages: [] };
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setLiveTools([]);
  };

  const handleDeleteChat = (id, e) => {
    e.stopPropagation();
    setChats((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh = { id: `chat_${Date.now()}`, title: "Yeni Sohbet", messages: [] };
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (activeChatId === id) setActiveChatId(next[0].id);
      return next;
    });
  };

  const handleResetChat = async () => {
    await resetRemoteChat({
      serverUrl: settings.serverUrl,
      apiKey: settings.apiKey,
      userId: settings.userId,
      chatId: activeChat.id
    });
    updateChatMessages(activeChat.id, [], "Yeni Sohbet");
    setLiveTools([]);
  };

  const handlePickWorkspace = async () => {
    if (!isElectron) return;
    const dir = await window.fleeDesktop.pickFolder();
    if (dir) setWorkspaceDir(dir);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPendingFile({
        name: file.name,
        contentType: file.type || "application/octet-stream",
        size: file.size,
        url: String(reader.result)
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async (overridePrompt) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || loading) return;

    if (!settings.serverUrl?.trim()) {
      setSettingsOpen(true);
      return;
    }

    const chatId = activeChat.id;
    const titleIfFirst = activeChat.messages.length === 0 ? promptText.slice(0, 32) : undefined;

    let contextPrefix = "";
    if (isElectron && workspaceDir) {
      try {
        const files = await window.fleeDesktop.listFiles(workspaceDir);
        contextPrefix = `[YEREL CALISMA KLASORU: ${workspaceDir} | Dosyalar: ${files.slice(0, 40).join(", ")}]\n`;
      } catch {}
    }

    const userMsg = {
      id: `u_${Date.now()}`,
      role: "user",
      text: promptText,
      fileName: pendingFile?.name || null
    };

    updateChatMessages(chatId, (msgs) => [...msgs, userMsg], titleIfFirst);
    setInput("");
    const attachmentToSend = pendingFile;
    setPendingFile(null);
    setLiveTools([]);
    setLoading(true);

    const collectedTools = [];

    try {
      await streamChat({
        serverUrl: settings.serverUrl,
        apiKey: settings.apiKey,
        userId: settings.userId,
        chatId,
        userName: settings.userName,
        prompt: `${contextPrefix}${promptText}`,
        attachment: attachmentToSend,
        onTool: (msg) => {
          collectedTools.push(msg);
          setLiveTools([...collectedTools]);
        },
        onDone: (payload) => {
          const botMsg = {
            id: `a_${Date.now()}`,
            role: "assistant",
            text: payload.text || "",
            tools: [...collectedTools],
            attachments: payload.attachments || []
          };
          updateChatMessages(chatId, (msgs) => [...msgs, botMsg]);
        },
        onError: (errMsg) => {
          const botMsg = {
            id: `e_${Date.now()}`,
            role: "assistant",
            text: `Hata: \`${errMsg}\``,
            tools: [...collectedTools]
          };
          updateChatMessages(chatId, (msgs) => [...msgs, botMsg]);
        }
      });
    } catch (err) {
      updateChatMessages(chatId, (msgs) => [
        ...msgs,
        { id: `e_${Date.now()}`, role: "assistant", text: `Baglanti hatasi: \`${err.message}\`` }
      ]);
    } finally {
      setLoading(false);
      setLiveTools([]);
    }
  };

  const toggleTheme = () => {
    setSettings((s) => ({ ...s, theme: s.theme === "light" ? "dark" : "light" }));
  };

  return (
    <>
      <SkyBackground />
      <div className="app-shell">
        <aside className={`sidebar ${sidebarOpen ? "" : "closed"}`}>
          <div className="brand-row">
            <img src="./assets/logo-icon.webp" alt="FLEE AI" className="brand-icon" />
            <span className="brand-title">FLEE AI</span>
          </div>

          <button className="new-chat-btn" onClick={handleNewChat}>
            <Plus size={16} /> Yeni Sohbet
          </button>

          {isElectron && (
            <button className="workspace-pill" onClick={handlePickWorkspace} title="Yerel proje klasoru sec">
              <FolderOpen size={15} />
              <span>{workspaceDir || "Proje Klasoru Sec (Code)"}</span>
            </button>
          )}

          <div className="chat-list">
            {chats.map((c) => (
              <div
                key={c.id}
                className={`chat-item ${c.id === activeChat.id ? "active" : ""}`}
                onClick={() => setActiveChatId(c.id)}
              >
                <span className="chat-item-title">{c.title}</span>
                <Trash2 size={14} onClick={(e) => handleDeleteChat(c.id, e)} />
              </div>
            ))}
          </div>

          <div className="sidebar-footer">
            <button className="icon-btn" style={{ flex: 1 }} onClick={toggleTheme}>
              {settings.theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
              {settings.theme === "light" ? "Gece Havasi" : "Bulutlu Hava"}
            </button>
            <button className="icon-btn" onClick={() => setSettingsOpen(true)} title="Ayarlar">
              <Settings size={15} />
            </button>
          </div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button className="icon-btn" onClick={() => setSidebarOpen((o) => !o)}>
                <Menu size={16} />
              </button>
              <strong>{activeChat.title}</strong>
              <span className="mode-badge">
                {settings.theme === "light" ? "Bulutlu Gunduz" : "Yildizli Gece"}
              </span>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button className="icon-btn" onClick={handleResetChat} title="Sohbeti sifirla">
                <RotateCcw size={15} /> Reset
              </button>
              <button className="icon-btn" onClick={() => setSettingsOpen(true)}>
                <Settings size={15} />
              </button>
            </div>
          </header>

          <section className="messages-scroll">
            <div className="messages-inner">
              {activeChat.messages.length === 0 && !loading && (
                <div className="hero-card">
                  <img src="./assets/logo-banner.webp" alt="FLEE AI Banner" className="hero-banner" />
                  <div className="hero-body">
                    <h1>FLEE AI</h1>
                    <p>
                      Claude tarzinda masaustu & mobil AI agent. Kod, web arastirma, gorsel/video analiz, canli onizleme ve muzik tek yerde.
                    </p>
                    <div className="quick-chips">
                      <button className="chip" onClick={() => handleSend("Bana dark phonk beat yap")}>
                        Dark Phonk Beat Yap
                      </button>
                      <button className="chip" onClick={() => handleSend("Roblox Luau icin modern inventory sistemi yaz")}>
                        Luau Kod Yazdir
                      </button>
                      <button className="chip" onClick={() => handleSend("Bana neon temali canli preview bir site yap")}>
                        Canli Site Onizleme
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeChat.messages.map((m) => (
                <div key={m.id} className="msg-row">
                  {m.tools?.length > 0 && (
                    <div className="tool-feed">
                      {m.tools.map((t, idx) => (
                        <div key={idx} className="tool-pill">
                          <Wrench size={14} />
                          <span>{renderLinkifiedText(t)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={`msg-card ${m.role}`}>
                    {m.fileName && (
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>
                        Ek: <strong>{m.fileName}</strong>
                      </div>
                    )}
                    <div
                      dangerouslySetInnerHTML={{
                        __html: marked.parse(m.text || "")
                      }}
                    />

                    {m.attachments?.length > 0 && (
                      <div className="attachments-grid">
                        {m.attachments.map((att, idx) => {
                          const dataUri = `data:${att.mime};base64,${att.base64}`;
                          if (att.mime.startsWith("image/")) {
                            return <img key={idx} src={dataUri} alt={att.name} className="att-image" />;
                          }
                          if (att.mime.startsWith("audio/")) {
                            return (
                              <audio key={idx} controls src={dataUri} className="att-audio" />
                            );
                          }
                          return (
                            <a key={idx} href={dataUri} download={att.name} className="att-file">
                              Indir: {att.name}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="msg-row">
                  {liveTools.length > 0 && (
                    <div className="tool-feed">
                      {liveTools.map((t, idx) => (
                        <div key={idx} className="tool-pill">
                          <Wrench size={14} />
                          <span>{renderLinkifiedText(t)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="msg-card assistant">
                    <strong>bi dk kral... {loadingPct}%</strong>
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          </section>

          <footer className="composer-wrap">
            <div className="composer">
              {pendingFile && (
                <div className="attached-preview">
                  <span>{pendingFile.name}</span>
                  <X size={14} style={{ cursor: "pointer" }} onClick={() => setPendingFile(null)} />
                </div>
              )}
              <div className="composer-row">
                <input ref={fileInputRef} type="file" hidden onChange={handleFileSelect} />
                <button className="icon-btn" onClick={() => fileInputRef.current?.click()} title="Dosya/Resim/Video ekle">
                  <Paperclip size={16} />
                </button>
                <textarea
                  rows={1}
                  placeholder="FLEE AI'ya yaz, kod iste veya dosya yukle..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button className="send-btn" disabled={loading || !input.trim()} onClick={() => handleSend()}>
                  <Send size={17} />
                </button>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {settingsOpen && (
        <div className="modal-overlay" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>FLEE AI Ayarlari</h3>
              <button className="icon-btn" onClick={() => setSettingsOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="field">
              <label>Tema / Arka Plan</label>
              <select
                value={settings.theme}
                onChange={(e) => setSettings((s) => ({ ...s, theme: e.target.value }))}
              >
                <option value="light">Bulutlu Gunduz Havasi (Light Mode)</option>
                <option value="dark">Yildizli Gece Havasi (Dark Mode)</option>
              </select>
            </div>

            <div className="field">
              <label>FLEE AI Backend URL (Render Adresin)</label>
              <input
                type="url"
                placeholder="https://senin-botun.onrender.com"
                value={settings.serverUrl}
                onChange={(e) => setSettings((s) => ({ ...s, serverUrl: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>App API Key (Render'da APP_API_KEY koyduysan)</label>
              <input
                type="password"
                placeholder="Opsiyonel"
                value={settings.apiKey}
                onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Kullanici Adin</label>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))}
              />
            </div>

            <button className="new-chat-btn" onClick={() => setSettingsOpen(false)}>
              Kaydet ve Kapat
            </button>
          </div>
        </div>
      )}
    </>
  );
}
