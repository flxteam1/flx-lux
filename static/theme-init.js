(function () {
    try {
        var mode = localStorage.getItem("lux-theme") || "auto";
        var dark = mode === "dark" || mode === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        document.documentElement.dataset.theme = dark ? "dark" : "light";
        var meta = document.getElementById("theme-color-meta");
        if (meta) meta.setAttribute("content", dark ? "#0c0c0c" : "#f1f1ee");
    } catch (error) {
        document.documentElement.dataset.theme = "light";
    }
})();