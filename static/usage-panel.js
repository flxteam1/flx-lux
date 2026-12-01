(function () {
    const usageBtn = document.getElementById("usage-btn");
    const usageDialog = document.getElementById("usage-dialog");
    const usageBody = document.getElementById("usage-body");
    const usageUpdated = document.getElementById("usage-updated");
    const usageRefreshBtn = document.getElementById("usage-refresh-btn");
    const usageCloseBtn = document.getElementById("usage-close-btn");

    function formatTokens(value) {
        const number = Number(value) || 0;
        if (number >= 10000) return (number / 10000).toFixed(1) + " 万";
        return number.toLocaleString("zh-CN");
    }

    function usageQuotaRow(label, used, limit, unit = "") {
        const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
        const level = percent >= 90 ? "danger" : percent >= 70 ? "warn" : "";
        return `<div class="usage-row ${level}"><div class="usage-row-head"><span>${label}</span><span>${formatTokens(used)}${unit} / ${formatTokens(limit)}${unit}</span></div><div class="usage-track"><i style="width:${percent}%"></i></div></div>`;
    }

    function renderUsage(data) {
        const today = data.todayUsage || {};
        const week = data.weekUsage || {};
        const month = data.monthUsage || {};
        const quota = data.quota || {};
        const days = (data.daily || []).map(item => ({
            day: item.day,
            total: (item.prompt || 0) + (item.completion || 0)
        }));
        const maxTotal = Math.max(1, ...days.map(item => item.total));
        const cards = `<div class="usage-cards">
            <div class="usage-card"><small>今日 token</small><b>${formatTokens((today.prompt || 0) + (today.completion || 0))}</b><small>入 ${formatTokens(today.prompt)} · 出 ${formatTokens(today.completion)} · ${today.calls || 0} 次</small></div>
            <div class="usage-card"><small>近 7 天 token</small><b>${formatTokens((week.prompt || 0) + (week.completion || 0))}</b><small>${week.calls || 0} 次请求</small></div>
            <div class="usage-card"><small>近 30 天 token</small><b>${formatTokens((month.prompt || 0) + (month.completion || 0))}</b><small>${month.calls || 0} 次请求</small></div>
        </div>`;
        const chart = `<div class="usage-section"><h4>最近 14 天</h4><div class="usage-bars">${days.map(item => {
            const height = Math.max(2, Math.round((item.total / maxTotal) * 70));
            return `<div class="usage-bar-col" title="${item.day}：${formatTokens(item.total)} token"><i style="height:${height}px"></i><small>${item.day.slice(5)}</small></div>`;
        }).join("")}</div></div>`;
        const ds = data.deepseek;
        const balanceHtml = `<div class="usage-section"><h4>DeepSeek 余额</h4><div class="usage-muted">${
            ds && ds.ok
                ? `可用余额 <b>${ds.currency === "USD" ? "$" : "¥"}${ds.total.toFixed(2)}</b>（充值 ${ds.currency === "USD" ? "$" : "¥"}${ds.toppedUp.toFixed(2)} · 赠送 ${ds.currency === "USD" ? "$" : "¥"}${ds.granted.toFixed(2)}）${ds.available ? "" : " · 账户已停用"}${ds.total < 1 ? "<br><b>余额偏低，充值后才能继续使用 DeepSeek 模型。</b>" : ""}`
                : `暂时读不到余额：${ds?.message || "未配置"}`
        }</div></div>`;
        const models = (data.models || []).length > 0
            ? `<div class="usage-section"><h4>模型分布（30 天）</h4><div class="usage-rows">${data.models.map(item => `<div class="usage-row"><div class="usage-row-head"><span>${item.model}</span><span>${formatTokens((item.prompt || 0) + (item.completion || 0))}</span></div></div>`).join("")}</div></div>`
            : "";
        const quotaHtml = `<div class="usage-section"><h4>免费额度</h4><div class="usage-rows">
            ${usageQuotaRow("AI 摘要神经元（今日）", quota.neuronsToday || 0, quota.neuronsLimit || 10000)}
            ${usageQuotaRow("知识库向量索引（条）", quota.vectorIndexed || 0, quota.vectorIndexLimit || 3000)}
            ${usageQuotaRow("向量检索（本月）", quota.vectorSearches || 0, quota.vectorSearchLimit || 3000)}
            ${usageQuotaRow("AI 搜索（本月）", quota.aiSearchQueries || 0, quota.aiSearchLimit || 800)}
            ${usageQuotaRow("今日发信", quota.mailToday || 0, quota.mailDayLimit || 100)}
            ${usageQuotaRow("本月发信", quota.mailMonth || 0, quota.mailMonthLimit || 3000)}
        </div></div>`;
        const misc = `<div class="usage-section"><h4>其他</h4><div class="usage-muted">
            待发提醒 ${quota.reminders || 0} · 未完成待办 ${quota.todos || 0} · 知识库 ${quota.knowledge || 0} 条<br>
            最近后台检查：${quota.lastCheck ? new Date(quota.lastCheck).toLocaleString("zh-CN") : "暂无"}<br>
            服务器心跳：${quota.lastHeartbeat ? new Date(quota.lastHeartbeat).toLocaleString("zh-CN") : "暂无"}
        </div></div>`;
        usageBody.innerHTML = cards + balanceHtml + chart + models + quotaHtml + misc;
        if (usageUpdated) usageUpdated.textContent = "更新于 " + new Date().toLocaleTimeString("zh-CN");
    }

    async function loadUsage() {
        if (!usageBody) return;
        usageBody.innerHTML = '<p class="usage-loading">正在读取…</p>';
        try {
            const response = await fetch("/api/usage", {credentials: "same-origin"});
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data?.error?.message || "读取失败");
            renderUsage(data);
        } catch (error) {
            usageBody.innerHTML = `<p class="usage-loading">读取失败：${error.message}</p>`;
        }
    }

    if (usageBtn && usageDialog) {
        usageBtn.addEventListener("click", () => {
            if (!usageDialog.open) usageDialog.showModal();
            loadUsage();
        });
        usageRefreshBtn?.addEventListener("click", loadUsage);
        usageCloseBtn?.addEventListener("click", () => usageDialog.close());
    }
})();
