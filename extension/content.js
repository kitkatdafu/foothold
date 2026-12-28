// Applies Foothold to a page, and puts everything back exactly when it is turned off.
(() => {
  if (globalThis.footholdLoaded) return;
  globalThis.footholdLoaded = true;

  const { DEFAULTS, split } = globalThis.Foothold;

  const SKIP = `script,style,noscript,template,textarea,input,select,button,code,pre,kbd,samp,svg,math,canvas,
    nav,h1,h2,h3,h4,h5,h6,[role=navigation],[role=button],[role=menu],[role=menubar],[role=toolbar],[role=tablist],
    [contenteditable]:not([contenteditable=false]),[aria-hidden=true],foothold-text`;
  const INLINE = new Set(
    "A ABBR B BDI BDO CITE DEL DFN EM FONT I INS LABEL MARK Q S SMALL SPAN FOOTHOLD-TEXT FOOTHOLD-B STRONG SUB SUP TIME U VAR".split(" ")
  );
  const PROSE = new Set("P BLOCKQUOTE DD FIGCAPTION".split(" "));
  const MIN_TEXT = 60; // Below this, a stray <div> or <li> is probably interface, not reading.

  let on = false;
  let bolding = false;
  let chosen = false; // The reader has used the switch since this page loaded.
  let settings = { ...DEFAULTS };

  /* ---------- Bold beginnings ---------- */

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`foothold-text,foothold-b{all:unset!important}foothold-b{font-weight:700!important}`);

  const blocks = new Map(); // element -> its text nodes, waiting to come near the viewport
  const copies = new Map(); // original text node -> { copy, text }

  const near = new IntersectionObserver(
    (entries) => {
      const ready = entries.filter((e) => e.isIntersecting).map((e) => e.target);
      if (ready.length) keepPlace(() => write(() => ready.forEach(embolden)));
    },
    { rootMargin: "100% 0px" }
  );

  function blockOf(node) {
    let el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    while (el && INLINE.has(el.tagName) && el.parentElement) el = el.parentElement;
    return el;
  }

  function collect(root) {
    if (!root?.isConnected || root.closest(SKIP)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      return node.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    });
    const found = new Map();
    while (walker.nextNode()) {
      const block = blockOf(walker.currentNode);
      if (!found.has(block)) found.set(block, []);
      found.get(block).push(walker.currentNode);
    }
    for (const [block, texts] of found) {
      const length = texts.reduce((sum, t) => sum + t.data.trim().length, 0);
      if (!PROSE.has(block.tagName) && length < MIN_TEXT) continue;
      blocks.set(block, texts);
      near.observe(block);
    }
  }

  // The site may still hold a reference to its text node (React does), so the node stays
  // where it is, emptied, with an emboldened copy placed just before it.
  function embolden(block) {
    near.unobserve(block);
    const english = /^en\b/i.test(block.closest("[lang]")?.lang || "en");
    for (const node of blocks.get(block) ?? []) {
      if (!node.isConnected || copies.has(node)) continue;
      const parts = split(node.data, english);
      if (!parts.some((part) => part.bold)) continue;
      const copy = document.createElement("foothold-text");
      for (const { text, bold } of parts) {
        if (!bold) {
          copy.append(text);
          continue;
        }
        const b = document.createElement("foothold-b");
        b.textContent = text;
        copy.append(b);
      }
      copies.set(node, { copy, text: node.data });
      node.before(copy);
      node.data = "";
    }
  }

  function restore(node) {
    const { copy, text } = copies.get(node);
    copies.delete(node);
    copy.remove();
    if (!node.data) node.data = text; // Otherwise the site has already written something newer.
  }

  function restoreAll() {
    near.disconnect();
    blocks.clear();
    for (const node of [...copies.keys()]) restore(node);
  }

  // Bold text is wider, so lines rewrap. Hold the line being read at the same height.
  function keepPlace(change) {
    const x = pointer?.x ?? innerWidth / 2;
    const y = innerHeight / 3;
    const hit = document.elementFromPoint(x, y);
    const anchor = hit && blockOf(hit);
    const before = anchor?.getBoundingClientRect().top;
    change();
    if (!anchor?.isConnected || scrollY === 0) return;
    const shift = anchor.getBoundingClientRect().top - before;
    if (Math.abs(shift) >= 1) scrollBy({ top: shift, behavior: "instant" });
  }

  // Infinite scroll, single-page apps, live edits.
  const dirty = new Set();
  let timer = 0;
  const changes = new MutationObserver((records) => {
    handle(records);
  });

  // Make our own edits without reacting to them, and without losing the site's.
  function write(edit) {
    handle(changes.takeRecords());
    edit();
    changes.takeRecords();
  }

  function handle(records) {
    if (!records.length) return;
    for (const { type, target, addedNodes } of records) {
      if (type === "characterData") {
        // Our own edits never get here, so the site has replaced this text, perhaps with nothing.
        copies.get(target)?.copy.remove();
        copies.delete(target);
        dirty.add(blockOf(target));
        continue;
      }
      for (const node of addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && node.data.trim())) {
          dirty.add(blockOf(node));
        }
      }
    }
    // This runs before the next paint, so a copy that no longer matches is never seen.
    for (const [node, { copy }] of [...copies]) {
      if (node.data || !node.isConnected || copy.nextSibling !== node) {
        restore(node);
        if (node.isConnected) dirty.add(blockOf(node));
      }
    }
    changes.takeRecords();
    // Throttled rather than debounced, so constantly updating pages still get processed.
    if (!timer && dirty.size) timer = setTimeout(flush, 100);
  }

  function flush() {
    timer = 0;
    for (const block of blocks.keys()) if (!block.isConnected) blocks.delete(block);
    const roots = [...dirty];
    dirty.clear();
    for (const root of roots) {
      if (!root) continue;
      near.unobserve(root); // Observing again reports its position again.
      collect(root);
    }
  }

  /* ---------- Line focus ---------- */

  let host = null;
  let band = null;
  let pointer = null;
  let frame = 0;

  // Recede into the page's own background instead of dropping a black curtain on it.
  function pageBackground() {
    for (const el of [document.body, document.documentElement]) {
      const color = el && getComputedStyle(el).backgroundColor;
      if (color && color !== "transparent" && !/,\s*0\)$/.test(color)) return color;
    }
    return "Canvas";
  }

  function startFocus() {
    if (!host) {
      host = document.createElement("div");
      host.setAttribute("aria-hidden", "true");
      host.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;overflow:hidden!important";
      const root = host.attachShadow({ mode: "closed" });
      const style = new CSSStyleSheet();
      style.replaceSync(`
        div{position:absolute;left:0;right:0;top:0;opacity:0;box-shadow:0 0 0 200vmax var(--veil);
          transition:transform .14s ease-out,height .14s ease-out,opacity .2s}
        @media (prefers-reduced-motion:reduce){div{transition:none}}`);
      root.adoptedStyleSheets = [style];
      band = document.createElement("div");
      root.append(band);
    }
    host.style.colorScheme = getComputedStyle(document.documentElement).colorScheme;
    band.style.setProperty("--veil", `color-mix(in srgb, ${pageBackground()} 78%, transparent)`);
    document.documentElement.append(host);
    addEventListener("pointermove", onPointer, { passive: true });
    addEventListener("scroll", queueMove, { passive: true, capture: true });
    addEventListener("resize", queueMove, { passive: true });
    queueMove();
  }

  function stopFocus() {
    removeEventListener("pointermove", onPointer);
    removeEventListener("scroll", queueMove, { capture: true });
    removeEventListener("resize", queueMove);
    cancelAnimationFrame(frame);
    frame = 0;
    host?.remove();
    if (band) band.style.opacity = 0;
  }

  function onPointer(event) {
    pointer = { x: event.clientX, y: event.clientY };
    queueMove();
  }

  function queueMove() {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const span = linesAt(pointer ?? { x: innerWidth / 2, y: innerHeight / 3 });
      if (!span) return; // Over an image or a gap: stay on the last lines.
      band.style.height = `${span.bottom - span.top}px`;
      band.style.transform = `translateY(${span.top}px)`;
      band.style.opacity = 1;
    });
  }

  // The lines around a point, kept inside one paragraph so the band never cuts a line in half.
  function linesAt({ x, y }) {
    const caret = document.caretPositionFromPoint?.(x, y);
    const node = caret ? caret.offsetNode : document.caretRangeFromPoint?.(x, y)?.startContainer;
    if (node?.nodeType !== Node.TEXT_NODE || !node.data.trim()) return null;

    const block = blockOf(node);
    const style = getComputedStyle(block);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.25;
    const range = document.createRange();
    range.selectNodeContents(block);

    // Links and italics report their own boxes, so merge boxes that share a line.
    const middles = [];
    const boxes = [...range.getClientRects()].filter((box) => box.width && box.height && box.height < lineHeight * 1.8);
    for (const middle of boxes.map((box) => box.top + box.height / 2).sort((a, b) => a - b)) {
      if (!middles.length || middle - middles.at(-1) > lineHeight * 0.5) middles.push(middle);
    }
    if (!middles.length) return null;

    let current = 0;
    middles.forEach((middle, i) => {
      if (Math.abs(middle - y) < Math.abs(middles[current] - y)) current = i;
    });
    if (Math.abs(middles[current] - y) > lineHeight) return null;

    const count = Math.min(settings.lines, middles.length);
    const first = Math.max(0, Math.min(current - Math.floor(count / 2), middles.length - count));
    return { top: middles[first] - lineHeight / 2, bottom: middles[first + count - 1] + lineHeight / 2 };
  }

  /* ---------- State ---------- */

  function render() {
    const bold = on && settings.starts;
    if (bold !== bolding) {
      bolding = bold;
      keepPlace(() => {
        if (bold) {
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          collect(document.body);
          changes.observe(document.body, { childList: true, characterData: true, subtree: true });
        } else {
          changes.disconnect();
          clearTimeout(timer);
          timer = 0;
          dirty.clear();
          restoreAll();
          document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
        }
      });
    }
    stopFocus();
    if (on && settings.focus) startFocus();
  }

  function setOn(next) {
    chosen = true;
    on = next;
    render();
    browser.runtime.sendMessage({ type: "remember", on }).catch(() => {});
  }

  browser.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.type === "set") setOn(message.on);
    else if (message.type === "toggle") setOn(!on);
    else if (message.type !== "status") return;
    reply({ on, host: location.hostname });
  });

  browser.storage.onChanged.addListener((changed, area) => {
    if (area !== "local" || !changed.settings) return;
    settings = { ...DEFAULTS, ...changed.settings.newValue };
    if (on) render();
  });

  (async () => {
    const stored = await browser.storage.local.get("settings");
    settings = { ...DEFAULTS, ...stored.settings };
    const start = await browser.runtime.sendMessage({ type: "hello" }).catch(() => null);
    // Let the site finish starting up; some frameworks check their HTML while they load.
    if (start?.on && document.readyState !== "complete") {
      await new Promise((done) => addEventListener("load", done, { once: true }));
    }
    if (start?.on) await new Promise((done) => setTimeout(done, 200));
    if (start?.on && !on && !chosen) {
      on = true;
      render();
    }
  })();
})();
