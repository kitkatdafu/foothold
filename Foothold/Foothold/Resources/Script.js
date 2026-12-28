// Called by ViewController once Safari reports whether the extension is enabled.
function show(enabled) {
    if (enabled !== true) return;
    document.getElementById("title").textContent = "Foothold is on";
    document.getElementById("detail").textContent =
        "Open an article in Safari and click the Foothold button in the toolbar, or press Option-Shift-R.";
}

document.getElementById("open").addEventListener("click", () => {
    webkit.messageHandlers.controller.postMessage("open-preferences");
});
