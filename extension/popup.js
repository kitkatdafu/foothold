const { DEFAULTS, split } = Foothold;
const $ = (id) => document.getElementById(id);
const form = $("form");

let settings = { ...DEFAULTS };
let auto = { all: false, sites: [] };
let tabId = null;
let host = "";

/* ---------- Live preview ---------- */

const sampleText = $("sample").textContent;
let previewLine = 1;

function preview() {
  const parts = settings.starts ? split(sampleText, true) : [{ text: sampleText, bold: false }];
  $("sample").replaceChildren(
    ...parts.map(({ text, bold }) => {
      if (!bold) return text;
      const b = document.createElement("b");
      b.textContent = text;
      return b;
    })
  );
  moveBand();
}

function moveBand() {
  const line = parseFloat(getComputedStyle($("sample")).lineHeight);
  // Same rule as on the page: the band stays inside the paragraph.
  const total = Math.round(($("sample").offsetHeight - 24) / line);
  const count = Math.min(settings.lines, total);
  const first = Math.max(0, Math.min(previewLine - Math.floor(count / 2), total - count));
  const height = line * count;
  const band = $("band");
  band.style.height = `${height}px`;
  band.style.transform = `translateY(${12 + first * line}px)`;
  band.style.opacity = settings.focus ? 1 : 0;
}

$("page").addEventListener("pointermove", (event) => {
  const line = parseFloat(getComputedStyle($("sample")).lineHeight);
  previewLine = Math.max(0, Math.floor((event.clientY - $("page").getBoundingClientRect().top - 12) / line));
  moveBand();
});

/* ---------- Controls ---------- */

function show() {
  for (const input of form.elements) {
    if (!input.name) continue;
    if (input.type === "radio") input.checked = String(settings[input.name]) === input.value;
    else input.checked = settings[input.name];
  }
  for (const group of form.querySelectorAll("[data-for]")) group.classList.toggle("open", settings[group.dataset.for]);
  const choice = auto.all ? "every" : auto.sites.includes(host) ? "site" : "never";
  for (const input of $("auto").querySelectorAll("input")) input.checked = input.value === choice;
  $("note").hidden = choice !== "every";
  preview();
}

form.addEventListener("change", async ({ target }) => {
  const value = target.type === "checkbox" ? target.checked : target.name === "lines" ? Number(target.value) : target.value;
  settings = { ...settings, [target.name]: value };
  show();
  await browser.storage.local.set({ settings });
});

$("on").addEventListener("change", () => setOn($("on").checked));

$("auto").addEventListener("change", async ({ target }) => {
  const sites = auto.sites.filter((site) => site !== host);
  if (target.value === "site") sites.push(host);
  auto = { all: target.value === "every", sites };
  show();
  await browser.storage.local.set({ auto });
  if (target.value !== "never" && !$("on").checked) await setOn(true);
});

/* ---------- This page ---------- */

async function setOn(on) {
  try {
    showStatus(await browser.tabs.sendMessage(tabId, { type: "set", on }));
  } catch {
    showUnavailable();
  }
}

function showStatus(status) {
  host = status.host;
  $("site").textContent = host.replace(/^www\./, "") || "This page";
  $("status").textContent = status.on ? "Foothold is on" : "Foothold is off";
  $("on").disabled = false;
  $("on").checked = status.on;
}

function showUnavailable() {
  document.body.classList.add("unavailable");
  $("site").textContent = "Foothold";
  $("status").textContent = "Open a web page to use it. Your settings are saved.";
  $("on").checked = false;
  $("on").disabled = true;
}

async function connect() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  const ask = () => browser.tabs.sendMessage(tabId, { type: "status" });
  let status = await ask().catch(() => null);
  if (!status) {
    // The page was open before Foothold had access to it.
    await browser.scripting.executeScript({ target: { tabId }, files: ["patterns.js", "engine.js", "content.js"] });
    status = await ask();
  }
  if (!status) throw new Error("No answer from page");
  showStatus(status);
}

(async () => {
  const stored = await browser.storage.local.get(["settings", "auto"]);
  settings = { ...DEFAULTS, ...stored.settings };
  auto = { ...auto, ...stored.auto };
  show();
  await connect().catch(showUnavailable);
  show();
})();
