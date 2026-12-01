(function () {
    function safeFileName(name) {
        const cleaned = String(name || "对话").replace(/[\\/:*?"<>|\r\n\t]+/g, "_").replace(/^\.+/, "").trim();
        return (cleaned || "对话").slice(0, 40);
    }

    function formatTime(timestamp) {
        const date = new Date(timestamp || Date.now());
        const pad = value => String(value).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function compactText(text, limit = 2000) {
        const value = String(text || "").trim();
        if (value.length <= limit) return value;
        return `${value.slice(0, limit)}\n\n…（原文共 ${value.length} 字，已截断）`;
    }

    function toMarkdown(conversation, plainText) {
        const messages = Array.isArray(conversation.messages) ? conversation.messages : [];
        const lines = [`# ${conversation.name || "新对话"}`, ""];
        lines.push(`- 导出时间：${formatTime(Date.now())}`);
        lines.push(`- 最后更新：${formatTime(conversation.updatedAt)}`);
        lines.push(`- 消息数：${messages.length}`);
        lines.push("", "---");
        messages.forEach(message => {
            const isUser = message.role === "user";
            lines.push("", `## ${isUser ? "我" : "洛曦"}`, "");
            if (!isUser && message.reasoning) {
                lines.push("> 思考过程：");
                String(message.reasoning).split(/\r?\n+/).forEach(line => lines.push(`> ${line}`));
                lines.push("");
            }
            const text = plainText(message.content);
            if (text) lines.push(compactText(text), "");
            if (Array.isArray(message.content)) {
                const imageCount = message.content.filter(part => part && part.type === "image_url").length;
                if (imageCount > 0) lines.push(`（这条消息包含 ${imageCount} 张图片，未导出）`, "");
            }
            if (Array.isArray(message.sources) && message.sources.length > 0) {
                const labels = message.sources.map(source => String(source?.title || source?.url || "").trim()).filter(Boolean);
                if (labels.length > 0) lines.push(`参考资料：${labels.join(" / ")}`, "");
            }
            if (!isUser && message.usage) {
                const details = [];
                if (Number.isFinite(message.usage.prompt_tokens)) details.push(`输入 ${message.usage.prompt_tokens}`);
                if (Number.isFinite(message.usage.completion_tokens)) details.push(`输出 ${message.usage.completion_tokens}`);
                if (details.length > 0) lines.push(`（用量：${details.join(" · ")}）`, "");
            }
        });
        lines.push("", `> 由洛曦 LUX 导出 · ${formatTime(Date.now())}`, "");
        return lines.join("\n");
    }

    function downloadTextFile(filename, content, mimeType = "text/markdown;charset=utf-8") {
        const blob = new Blob([content], {type: mimeType});
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.rel = "noopener";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    window.LuxExport = {
        download(conversation, plainText) {
            const markdown = toMarkdown(conversation, plainText || (() => ""));
            const stamp = formatTime(Date.now()).replace(/[-: ]/g, "").slice(0, 12);
            downloadTextFile(`洛曦-${safeFileName(conversation.name)}-${stamp}.md`, markdown);
        }
    };
})();
