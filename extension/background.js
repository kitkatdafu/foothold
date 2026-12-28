// Remembers, per tab, whether the reader turned Foothold on or off, so a refresh
// keeps their choice. Kept in session storage: it disappears when Safari quits.
const tabKey = (id) => `tab-${id}`;

async function shouldStart(tabId, host) {
  const [{ auto }, session] = await Promise.all([
    browser.storage.local.get("auto"),
    browser.storage.session.get(tabKey(tabId)),
  ]);
  const choice = session[tabKey(tabId)];
  if (choice?.host === host) return choice.on;
  return Boolean(auto?.all || auto?.sites?.includes(host));
}

browser.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.tab) return;
  const host = new URL(sender.url ?? sender.tab.url).hostname;
  if (message.type === "hello") {
    shouldStart(sender.tab.id, host).then((on) => reply({ on }), () => reply({ on: false }));
    return true;
  }
  if (message.type === "remember") {
    browser.storage.session.set({ [tabKey(sender.tab.id)]: { host, on: message.on } }).then(() => reply({}), () => reply({}));
    return true;
  }
});

browser.tabs.onRemoved.addListener((id) => browser.storage.session.remove(tabKey(id)));

browser.commands.onCommand.addListener(async (command) => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  try {
    await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ["patterns.js", "engine.js", "content.js"] });
    if (command === "toggle-reading") {
      await browser.tabs.sendMessage(tab.id, { type: "toggle" });
    } else if (command === "toggle-focus") {
      const { settings } = await browser.storage.local.get("settings");
      const status = await browser.tabs.sendMessage(tab.id, { type: "status" });
      // If Foothold is off here, the shortcut should always end with line focus showing.
      const focus = status.on ? !settings?.focus : true;
      await browser.storage.local.set({ settings: { ...settings, focus } });
      if (!status.on) await browser.tabs.sendMessage(tab.id, { type: "set", on: true });
    }
  } catch {
    // Safari's own pages can't be changed by extensions.
  }
});
