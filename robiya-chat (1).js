// Robiya — yordamchi rejimi. Katalog sahifasiga <script src="robiya-chat.js"></script> bilan ulanadi.
const WORKER_URL = "https://robiya.barista8790.workers.dev";

// Eski katalog kodi buyurtmani Telegramga to'g'ridan-to'g'ri yuborardi.
// Shu chaqiruvni Worker orqali yo'naltiramiz (token endi faqat Cloudflare'da).
const _origFetch = window.fetch.bind(window);
window.fetch = (url, opts) => {
  if (typeof url === "string" && url.includes("api.telegram.org")) {
    let text = "";
    try { text = JSON.parse(opts.body).text || ""; } catch (e) {}
    return _origFetch(WORKER_URL + "/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
  }
  return _origFetch(url, opts);
};

(() => {
  const GREETING = "Assalomu alaykum, qarindosh! Men Robiyaman. Nima kerak va taxminan qancha summaga? Men eng yaxshisini tanlab beraman.";
  const QUICK = ["Do'kon uchun ommabop", "Bayram dasturxoni", "Byudjet 500 ming"];

  const css = `
  .mode-toggle{display:flex;gap:8px;margin-bottom:10px}
  .mode-btn{flex:1;padding:11px 8px;border-radius:12px;border:1px solid #293242;background:#161c27;color:#e5e9f0;font-size:14px;font-weight:700;cursor:pointer}
  .mode-btn.active{background:#2563eb;border-color:#2563eb;color:#fff}
  #robiyaChat{display:none}
  #robiyaChat.open{display:block}
  .rb-head{display:flex;align-items:center;gap:12px;margin-bottom:10px}
  .rb-head img{width:84px;height:84px;border-radius:50%;object-fit:cover;object-position:top center;border:2px solid #2563eb;animation:rbBreath 4.2s infinite ease-in-out}
  .rb-head b{display:block;font-size:17px}
  .rb-head span{font-size:12px;color:#34d399}
  @keyframes rbBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.045)}}
  .chat-log{max-height:calc(100vh - 440px);min-height:200px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:8px}
  .msg{max-width:88%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.4;white-space:pre-line}
  .msg.bot{background:#1f2838;border:1px solid #2c3950;align-self:flex-start}
  .msg.me{background:#2563eb;align-self:flex-end}
  .msg.note{background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.4);color:#6ee7b7;align-self:flex-start;font-size:12.5px}
  .sug{display:flex;gap:8px;overflow-x:auto;margin-bottom:8px}
  .sug-card{flex:0 0 150px;background:#161c27;border:1px solid #263042;border-radius:12px;padding:8px;font-size:12.5px}
  .sug-card b{display:block;margin-bottom:3px}
  .sug-card .p{color:#60a5fa;margin-bottom:6px}
  .sug-card button{width:100%;border:none;border-radius:8px;padding:6px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer}
  .quick{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
  .quick button{background:#273244;color:#e2e8f0;border:1px solid #3b4963;border-radius:999px;padding:5px 10px;font-size:12px;cursor:pointer}
  .chat-row{display:flex;gap:8px}
  .chat-row input{flex:1;padding:11px 12px;border-radius:11px;border:1px solid #293242;background:#161c27;color:#fff;font-size:14px}
  .chat-row button{border:none;border-radius:11px;padding:0 16px;background:#16a34a;color:#fff;font-size:18px;cursor:pointer}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const $ = (s) => document.querySelector(s);
  const search = $("#searchInput");

  // Rejim tugmalari
  const toggle = document.createElement("div");
  toggle.className = "mode-toggle";
  toggle.innerHTML =
    '<button class="mode-btn active" data-m="cat">🛒 Katalog</button>' +
    '<button class="mode-btn" data-m="bot">💬 Robiya yordam beradi</button>';
  search.parentNode.insertBefore(toggle, search);

  // Chat paneli
  const chat = document.createElement("div");
  chat.id = "robiyaChat";
  chat.innerHTML =
    '<div class="rb-head"><img src="robiya.png" alt="Robiya" onerror="this.style.display=\'none\'" />' +
    '<div><b>Robiya</b><span>🟢 onlayn, yordam berishga tayyor</span></div></div>' +
    '<div class="chat-log" id="chatLog"></div>' +
    '<div class="sug" id="chatSug"></div>' +
    '<div class="quick" id="chatQuick"></div>' +
    '<div class="chat-row"><input id="chatInput" placeholder="Robiyaga yozing..." /><button id="chatSend">➤</button></div>';
  $("#grid").after(chat);

  const log = $("#chatLog");
  const sug = $("#chatSug");
  const input = $("#chatInput");
  const history = [];
  let busy = false;

  QUICK.forEach((q) => {
    const b = document.createElement("button");
    b.textContent = q;
    b.onclick = () => send(q);
    $("#chatQuick").appendChild(b);
  });

  function setMode(m) {
    const bot = m === "bot";
    [search, $("#tabs"), $("#grid")].forEach((e) => (e.style.display = bot ? "none" : ""));
    chat.classList.toggle("open", bot);
    toggle.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.m === m));
    if (bot && !log.children.length) addMsg("bot", GREETING);
  }
  toggle.querySelectorAll(".mode-btn").forEach((b) => (b.onclick = () => setMode(b.dataset.m)));

  function addMsg(cls, text) {
    const d = document.createElement("div");
    d.className = "msg " + cls;
    d.textContent = text;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }

  // Robiya butun katalogni shu yerdan oladi — narxlar har doim katalog bilan bir xil
  function catalogText() {
    return ALL_ITEMS.map(
      (it) => `${it.id} | ${it.name} | ${getUnitPrice(it)} so'm/${getUnitLabel(it)} | ${it.promo || ""}`
    ).join("\n");
  }

  function cartText() {
    const rows = Object.values(cart).filter((x) => x.qty > 0);
    if (!rows.length) return "bo'sh";
    const { netSum } = getNetTotals();
    return rows.map((x) => `${x.item.id} | ${x.item.name} x ${x.qty}`).join("\n") + `\nJami: ${netSum} so'm`;
  }

  function renderSuggest(ids) {
    sug.innerHTML = "";
    ids.forEach((id) => {
      const it = ALL_ITEMS.find((x) => x.id === id);
      if (!it) return;
      const short = it.name.replace(/\s*\([^)]*\)/g, "");
      const c = document.createElement("div");
      c.className = "sug-card";
      const n = document.createElement("b");
      n.textContent = short;
      const p = document.createElement("div");
      p.className = "p";
      p.textContent = formatSum(getUnitPrice(it)) + " so'm / " + getUnitLabel(it);
      const b = document.createElement("button");
      b.textContent = "+ Savatga";
      b.onclick = () => {
        changeQty(it, 1);
        addMsg("note", "✅ " + short + " savatga qo'shildi");
      };
      c.append(n, p, b);
      sug.appendChild(c);
    });
  }

  async function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    input.value = "";
    sug.innerHTML = "";
    addMsg("me", text);
    history.push({ role: "user", text });
    busy = true;
    const typing = addMsg("bot", "…");
    try {
      const res = await fetch(WORKER_URL + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-12), catalog: catalogText(), cart: cartText() })
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "xato");
      typing.textContent = d.reply || "…";
      history.push({ role: "bot", text: d.reply || "" });

      (d.add || []).forEach((a) => {
        const it = ALL_ITEMS.find((x) => x.id === a.id);
        const qty = parseInt(a.qty, 10);
        if (it && qty > 0 && qty <= 50) {
          changeQty(it, qty);
          addMsg("note", `✅ Savatga: ${it.name.replace(/\s*\([^)]*\)/g, "")} × ${qty}`);
        }
      });
      renderSuggest(d.suggest || []);
    } catch (e) {
      typing.textContent = "Kechirasiz, hozir aloqa yo'q. Katalogdan o'zingiz tanlab oling 🙏";
    } finally {
      busy = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  $("#chatSend").onclick = () => send(input.value);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") send(input.value);
  });
})();
