import {runApi} from "../_shared/api.js";

const DEFAULT_OWNER_EMAIL = "owner@example.com";
const DEFAULT_WORKERS_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_MAIL = 12;
const MAX_GITHUB = 10;
const PAGES_PROJECT = "flx-lux";

const SYSTEM_PROMPT = [
    "你是洛曦，OWNER 的私人助理。你会收到后台自动检查的结果，需要判断是否值得立刻通知他，并写一封简短的中文邮件。",
    "只输出一个 JSON 对象，不要输出任何其他文字：{\"notify\": true 或 false, \"subject\": \"邮件主题\", \"body\": \"邮件正文\"}。",
    "判断标准：",
    "1. 新邮件：广告、营销、验证码、订阅推送、自动回复、系统垃圾通知 → 不通知；真人写来、涉及账户安全/资金/工作/项目/需要回复的 → 通知，多封合并成一封汇总。",
    "2. GitHub 通知：@我、review 请求、issue/PR 有新进展 → 通知；机器人、订阅、star/关注 → 不通知。",
    "3. 部署失败、构建报错、Cloudflare 或 GitHub 鉴权失效、服务器失联 → 必须通知，并给出可能原因和下一步建议。",
    "4. 没有任何值得关注的内容 → notify 为 false。",
    "正文控制在 250 字以内，中文，信息密度高，不寒暄，重要的事排在最前面；同类的多条只列最关键的三条。"
].join("\n");

function json(data, status = 200) {
    return Response.json(data, {status, headers: {"Cache-Control": "no-store"}});
}

function bad(message, status = 400) {
    return json({success: false, error: message}, status);
}

function cleanEmail(value) {
    const text = typeof value === "string" ? value.trim() : "";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text.toLowerCase() : "";
}

function clip(text, max) {
    const value = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
    return value.length > max ? value.slice(0, max) + "…" : value;
}

async function digest(text) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
    return diff === 0;
}

const AUTH_ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function authAlertDue(state, service) {
    const last = Number.parseInt(state[`auth_alert_${service}`] || "0", 10) || 0;
    return Date.now() - last > AUTH_ALERT_COOLDOWN_MS;
}

async function authorized(request, env) {    const expected = typeof env.CRON_KEY === "string" ? env.CRON_KEY.trim() : "";
    if (!expected) return false;
    const provided = request.headers.get("X-Cron-Key") || "";
    if (!provided) return false;
    return constantTimeEqual(await digest(provided), await digest(expected));
}

async function loadState(db) {
    const rows = await db.prepare("SELECT key, value FROM cron_state").all();
    const state = {};
    for (const row of rows.results || []) state[row.key] = row.value;
    return state;
}

function stateStatements(db, nextState) {
    const now = Date.now();
    const sql = `INSERT INTO cron_state (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`;
    return Object.entries(nextState).map(([key, value]) =>
        db.prepare(sql).bind(key, value === null || value === undefined ? "" : String(value), now));
}

async function getOwner(db, env) {
    const email = cleanEmail(env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
    return db.prepare("SELECT user_id, email FROM user WHERE email = ? AND is_del = 0 LIMIT 1").bind(email).first();
}

async function listAccounts(db, ownerId) {
    const rows = await db.prepare("SELECT account_id, user_id, email, name FROM account WHERE user_id = ? AND is_del = 0 ORDER BY sort ASC, account_id ASC")
        .bind(ownerId)
        .all();
    return rows.results || [];
}

function normalizeDeploy(item) {
    if (!item) return null;
    const trigger = item.deployment_trigger?.metadata || {};
    return {
        id: item.id || "",
        status: item.latest_stage?.status || "",
        stage: item.latest_stage?.name || "",
        environment: item.environment || "",
        branch: trigger.branch || "",
        commit: clip(trigger.commit_message || trigger.commit_hash || "", 120),
        created: item.created_on || "",
        url: item.url || ""
    };
}

async function checkCloudflare(env) {
    const token = typeof env.CLOUDFLARE_API_TOKEN === "string" ? env.CLOUDFLARE_API_TOKEN.trim() : "";
    const accountId = typeof env.CLOUDFLARE_ACCOUNT_ID === "string" ? env.CLOUDFLARE_ACCOUNT_ID.trim() : "";
    if (!token || !accountId) return {skipped: true};
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${PAGES_PROJECT}/deployments?per_page=1&env=production`;
    let response;
    let data;
    try {
        response = await fetch(url, {headers: {Authorization: `Bearer ${token}`}});
        data = await response.json().catch(() => null);
    } catch (error) {
        return {error: `无法访问 Cloudflare API：${error?.message || error}`};
    }
    if (!response.ok || data?.success !== true) {
        const message = data?.errors?.[0]?.message || `HTTP ${response.status}`;
        if (response.status === 401 || response.status === 403) return {authFailed: message};
        return {error: message};
    }
    return {deploy: normalizeDeploy((data.result || [])[0]), deployCount: (data.result || []).length};
}

async function checkGithub(env, since) {
    const token = typeof env.GITHUB_TOKEN === "string" ? env.GITHUB_TOKEN.trim() : "";
    if (!token) return {skipped: true};
    const url = new URL("https://api.github.com/notifications");
    url.searchParams.set("all", "false");
    url.searchParams.set("per_page", "20");
    if (since) url.searchParams.set("since", since);
    let response;
    let data;
    try {
        response = await fetch(url.toString(), {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/vnd.github+json",
                "User-Agent": "lux-cron",
                "X-GitHub-Api-Version": "2022-11-28"
            }
        });
        data = await response.json().catch(() => null);
    } catch (error) {
        return {error: `无法访问 GitHub API：${error?.message || error}`};
    }
    if (!response.ok) {
        const message = data?.message || `HTTP ${response.status}`;
        if (response.status === 401) return {authFailed: message};
        // 403/404 多为 Token 缺少 notifications 权限，属于长期状态，不反复发邮件打扰
        if (response.status === 403 || response.status === 404) return {skipped: true, reason: message};
        return {error: message};
    }
    const items = Array.isArray(data) ? data.slice(0, MAX_GITHUB) : [];
    const latest = items.reduce((max, item) => {
        const stamp = Date.parse(item?.updated_at || "");
        return Number.isFinite(stamp) && stamp > max ? stamp : max;
    }, 0);
    return {
        items: items.map(item => ({
            repo: item?.repository?.full_name || "",
            title: clip(item?.subject?.title || "", 120),
            type: item?.subject?.type || "",
            reason: item?.reason || "",
            updated: item?.updated_at || "",
            url: item?.subject?.url || ""
        })),
        latest
    };
}

function parseModelJson(text) {
    if (typeof text !== "string" || !text.trim()) return null;
    let raw = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
        const parsed = JSON.parse(raw.slice(start, end + 1));
        if (typeof parsed?.notify !== "boolean") return null;
        return {
            notify: parsed.notify,
            subject: clip(parsed.subject || "", 120),
            body: typeof parsed.body === "string" ? parsed.body.trim().slice(0, 2000) : ""
        };
    } catch {
        return null;
    }
}

function pickModelContent(data) {
    if (typeof data === "string") return data;
    if (typeof data?.response === "string" && data.response) return data.response;
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : "";
}

async function askModel(env, events) {    if (!env.AI) return {error: "Pages 未绑定 Workers AI（env.AI 不存在）"};
    const model = (env.CRON_MODEL || DEFAULT_WORKERS_MODEL).trim();
    const messages = [
        {role: "system", content: SYSTEM_PROMPT},
        {role: "user", content: "后台检查结果：\n" + JSON.stringify(events, null, 2)}
    ];
    try {
        const data = await env.AI.run(model, {
            messages: messages,
            temperature: 0.3,
            max_tokens: 700
        });
        const content = pickModelContent(data);
        const decision = parseModelJson(content);
        if (!decision) return {error: `Workers AI 输出无法解析：${clip(content, 200)}`, raw: clip(typeof data === "string" ? data : JSON.stringify(data), 600)};
        return {decision, usage: data?.usage || null, model};
    } catch (error) {
        return {error: `Workers AI 调用失败：${error?.message || error}`, model};
    }
}

async function sendMail(env, db, fromAccount, to, subject, body) {
    const resendKey = typeof env.MAIL_RESEND_KEY === "string" ? env.MAIL_RESEND_KEY.trim() : "";
    if (!resendKey) return {error: "未配置 MAIL_RESEND_KEY"};
    let response;
    try {
        response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${resendKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: `${fromAccount.name || "洛曦"} <${fromAccount.email}>`,
                to: [to],
                subject,
                text: body
            })
        });
    } catch (error) {
        return {error: `连接发信服务失败：${error?.message || error}`};
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.id) {
        return {error: `发信失败：${data?.message || data?.error || `HTTP ${response.status}`}`};
    }
    await db.prepare(`INSERT INTO email (send_email, name, account_id, user_id, subject, content, text,
        is_del, status, type, unread, recipient, to_email, to_name, create_time)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 2, 1, 0, ?, ?, ?, CURRENT_TIMESTAMP)`)
        .bind(
            fromAccount.email,
            fromAccount.name || "",
            fromAccount.account_id,
            fromAccount.user_id,
            subject,
            body,
            body,
            JSON.stringify([to]),
            to,
            ""
        )
        .run();
    return {id: data.id};
}

function addUsage(nextState, state, usage) {
    if (!usage) return;
    const baseIn = Number.parseInt(nextState.usage_in ?? state.usage_in ?? "0", 10) || 0;
    const baseOut = Number.parseInt(nextState.usage_out ?? state.usage_out ?? "0", 10) || 0;
    const baseCalls = Number.parseInt(nextState.usage_calls ?? state.usage_calls ?? "0", 10) || 0;
    const baseNeurons = Number.parseFloat(nextState.usage_neurons ?? state.usage_neurons ?? "0") || 0;
    nextState.usage_in = String(baseIn + (usage.prompt_tokens || 0));
    nextState.usage_out = String(baseOut + (usage.completion_tokens || 0));
    nextState.usage_calls = String(baseCalls + 1);
    nextState.usage_neurons = String(baseNeurons + (Number(usage.neurons) || 0));
}

function formatShTime(ms) {
    const value = Number(ms) || 0;
    if (!value) return "";
    return new Date(value + 8 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " ");
}

async function composeBrief(env, mailDb, owner, state, db) {
    const nowSh = new Date(Date.now() + 8 * 3600 * 1000);
    const dateText = nowSh.toISOString().slice(0, 10);
    let mails = [];
    let unreadTotal = 0;
    if (mailDb && owner) {
        const accounts = await listAccounts(mailDb, owner.user_id);
        const ids = accounts.map(item => item.account_id);
        if (ids.length > 0) {
            const placeholders = ids.map(() => "?").join(",");
            const countRow = await mailDb.prepare(`SELECT COUNT(*) AS n FROM email
                WHERE user_id = ? AND is_del = 0 AND unread = 1 AND type = 0 AND account_id IN (${placeholders})`)
                .bind(owner.user_id, ...ids)
                .first();
            unreadTotal = countRow?.n || 0;
            const rows = await mailDb.prepare(`SELECT send_email, name, subject FROM email
                WHERE user_id = ? AND is_del = 0 AND unread = 1 AND type = 0 AND account_id IN (${placeholders})
                ORDER BY email_id DESC LIMIT 8`)
                .bind(owner.user_id, ...ids)
                .all();
            mails = (rows.results || []).map(item => ({
                from: item.send_email || item.name || "",
                subject: clip(item.subject || "(无主题)", 80)
            }));
        }
    }
    let todos = [];
    let upcoming = [];
    if (db) {
        try {
            const todoRows = await db.prepare(`SELECT content, due_date AS dueDate FROM todos WHERE done = 0
                ORDER BY CASE WHEN due_date IS NULL OR due_date = '' THEN 1 ELSE 0 END, due_date ASC, created_at ASC LIMIT 15`).all();
            todos = todoRows.results || [];
            const reminderRows = await db.prepare(`SELECT content, due_at AS dueAt FROM reminders WHERE status = 'pending'
                ORDER BY due_at ASC LIMIT 10`).all();
            upcoming = (reminderRows.results || []).map(item => ({content: item.content, due: formatShTime(item.dueAt)}));
        } catch (error) {
            console.error(JSON.stringify({event: "cron_brief_todo_failed", message: String(error?.message || error)}));
        }
    }
    const data = {
        date: dateText,
        unread_total: unreadTotal,
        recent_unread: mails,
        pages_deploy_status: state.pages_deploy_status || "unknown",
        todos: todos.map(item => ({content: item.content, due_date: item.dueDate || ""})),
        pending_reminders: upcoming
    };
    const fallback = {
        subject: `洛曦早报 · ${dateText}`,
        body: [
            `早上好，今天有 ${unreadTotal} 封未读邮件。`,
            mails.length > 0 ? "最近几封：" + mails.slice(0, 5).map(item => `${item.from}：${item.subject}`).join("；") : "",
            todos.length > 0 ? "待办：" + todos.slice(0, 8).map(item => item.content + (item.dueDate ? `（${item.dueDate}）` : "")).join("；") : "",
            upcoming.length > 0 ? "提醒：" + upcoming.slice(0, 5).map(item => `${item.due} ${item.content}`).join("；") : "",
            `站点部署：${data.pages_deploy_status === "success" ? "正常" : data.pages_deploy_status}`
        ].filter(Boolean).join("\n"),
        usage: null
    };
    if (!env.AI) return fallback;
    try {
        const result = await env.AI.run((env.CRON_MODEL || DEFAULT_WORKERS_MODEL).trim(), {
            messages: [
                {role: "system", content: "你是洛曦，OWNER 的私人助理。根据数据写一封简短中文早报：直接给重点，不寒暄，150 字以内，不编造数据。只输出 JSON：{\"subject\": \"主题\", \"body\": \"正文\"}。"},
                {role: "user", content: JSON.stringify(data, null, 2)}
            ],
            temperature: 0.4,
            max_tokens: 500
        });
        const content = pickModelContent(result);
        const start = content.indexOf("{");
        const end = content.lastIndexOf("}");
        if (start >= 0 && end > start) {
            const parsed = JSON.parse(content.slice(start, end + 1));
            if (typeof parsed?.body === "string" && parsed.body.trim()) {
                return {
                    subject: clip(parsed.subject || fallback.subject, 120),
                    body: parsed.body.trim().slice(0, 1500),
                    usage: result?.usage || null
                };
            }
        }
    } catch (error) {
        console.error(JSON.stringify({event: "cron_brief_failed", message: String(error?.message || error)}));
    }
    return fallback;
}

export const onRequestPost = runApi("api/cron", async ({request, env}) => {
    if (!(await authorized(request, env))) return bad("未授权", 401);
    const db = env.DB;
    const mailDb = env.MAIL_DB;
    if (!db) return bad("未配置 DB 绑定", 503);

    let payload = {};
    try {
        payload = await request.json();
    } catch {
        payload = {};
    }
    const dryRun = payload?.dry_run === true;
    const test = payload?.test === true;

    // 连通性测试：直接发一封固定内容的邮件，不经过模型、不改动检查状态
    if (payload?.test_mail === true) {
        if (!mailDb) return bad("未配置 MAIL_DB 绑定", 503);
        const testOwner = await getOwner(mailDb, env);
        if (!testOwner) return bad("找不到邮箱所有者", 404);
        const accounts = await listAccounts(mailDb, testOwner.user_id);
        const fromAccount = accounts.find(item => item.email.toLowerCase().startsWith("lux@")) || accounts[0];
        if (!fromAccount) return bad("没有可用于发信的邮箱", 503);
        const to = cleanEmail(env.CRON_NOTIFY_TO || env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
        const subject = "洛曦主动检查已联通";
        const body = [
            "这是一封测试邮件：洛曦会在后台定时检查新邮件、GitHub 通知和 Cloudflare 部署状态，发现值得提醒的事才会发邮件到这里。",
            "",
            "正常部署成功不会发信；部署失败、令牌失效、重要新邮件会提醒。",
            "",
            "时间：" + new Date().toISOString()
        ].join("\n");
        if (dryRun) return json({success: true, dry_run: true, would_send: {from: fromAccount.email, to, subject, body}});
        const delivery = await sendMail(env, mailDb, fromAccount, to, subject, body);
        if (delivery.error) return json({success: false, error: delivery.error}, 502);
        return json({success: true, sent: {id: delivery.id, from: fromAccount.email, to, subject}});
    }

    const state = await loadState(db);
    const nextState = {};
    const today = new Date().toISOString().slice(0, 10);
    if (state.usage_date !== today) {
        nextState.usage_date = today;
        nextState.usage_in = "0";
        nextState.usage_out = "0";
        nextState.usage_calls = "0";
        nextState.usage_neurons = "0";
    }

    const events = {};
    let hasEvents = false;

    // 1. 新未读邮件
    const owner = mailDb ? await getOwner(mailDb, env) : null;
    if (owner) {
        const accounts = await listAccounts(mailDb, owner.user_id);
        const accountIds = accounts.map(item => item.account_id);
        // 洛曦自己发出的提醒信会被 Resend 投递回同一个邮箱，形成「通知 → 收到自己的通知 → 再通知」的死循环
        // 这里必须排除本邮箱自己的地址，否则每轮检查都会把自己发的信当成新邮件
        const selfAddresses = [...new Set([
            ...accounts.map(item => String(item.email || "").toLowerCase()),
            String(owner.email || "").toLowerCase()
        ].filter(Boolean))];
        const lastId = Number.parseInt(state.mail_last_id || "0", 10) || 0;
        if (accountIds.length > 0) {
            if (!state.mail_last_id) {
                const row = await mailDb.prepare("SELECT COALESCE(MAX(email_id), 0) AS max_id FROM email WHERE user_id = ? AND is_del = 0")
                    .bind(owner.user_id)
                    .first();
                nextState.mail_last_id = String(row?.max_id || 0);
            } else {
                const placeholders = accountIds.map(() => "?").join(",");
                const selfFilter = selfAddresses.length > 0
                    ? ` AND LOWER(send_email) NOT IN (${selfAddresses.map(() => "?").join(",")})`
                    : "";
                const rows = await mailDb.prepare(`SELECT email_id, send_email, name, subject, create_time,
                    substr(COALESCE(NULLIF(text, ''), content), 1, 300) AS preview
                    FROM email WHERE user_id = ? AND is_del = 0 AND unread = 1 AND type = 0
                    AND account_id IN (${placeholders}) AND email_id > ?${selfFilter}
                    ORDER BY email_id ASC LIMIT ?`)
                    .bind(owner.user_id, ...accountIds, lastId, ...selfAddresses, MAX_MAIL)
                    .all();
                const mails = rows.results || [];
                if (mails.length > 0) {
                    events.new_mail = mails.map(item => ({
                        from: item.send_email || item.name || "",
                        subject: clip(item.subject || "(无主题)", 120),
                        time: item.create_time || "",
                        preview: clip(item.preview || "", 300)
                    }));
                    nextState.mail_last_id = String(Math.max(...mails.map(item => Number(item.email_id) || 0)));
                    hasEvents = true;
                }
            }
        }
    }

    // 2. GitHub 通知
    const github = await checkGithub(env, state.github_since || "");
    if (github.authFailed) {
        if (authAlertDue(state, "github")) {
            events.api_auth_failed = [{service: "GitHub", detail: github.authFailed}];
            nextState.auth_alert_github = String(Date.now());
            hasEvents = true;
        }
    } else if (github.items && github.items.length > 0) {
        const sinceMs = Date.parse(state.github_since || "") || 0;
        const fresh = github.items.filter(item => (Date.parse(item.updated) || 0) > sinceMs);
        if (state.github_since && fresh.length > 0) {
            events.github = fresh;
            hasEvents = true;
        }
        if (github.latest > 0) nextState.github_since = new Date(github.latest).toISOString();
    } else if (!state.github_since) {
        nextState.github_since = new Date().toISOString();
    }

    // 3. Cloudflare Pages 部署状态
    const cloudflare = await checkCloudflare(env);
    if (cloudflare.authFailed) {
        if (authAlertDue(state, "cloudflare")) {
            events.api_auth_failed = [...(events.api_auth_failed || []), {service: "Cloudflare", detail: cloudflare.authFailed}];
            nextState.auth_alert_cloudflare = String(Date.now());
            hasEvents = true;
        }
    } else if (cloudflare.deploy) {
        const deploy = cloudflare.deploy;
        const changed = deploy.id !== state.pages_deploy_id;
        const statusChanged = deploy.status !== state.pages_deploy_status;
        if (state.pages_deploy_id && (changed || statusChanged) && deploy.status === "failure") {
            events.deploy_failed = deploy;
            hasEvents = true;
        }
        if (changed || statusChanged) {
            nextState.pages_deploy_id = deploy.id;
            nextState.pages_deploy_status = deploy.status;
        }
    }

    // 4. 服务器心跳
    const lastBeat = Number.parseInt(state.last_heartbeat_at || "0", 10) || 0;
    if (lastBeat > 0) {
        const silentMs = Date.now() - lastBeat;
        if (silentMs > 20 * 60 * 1000) {
            if (state.heartbeat_alerted !== "1") {
                let lastInfo = {};
                try {
                    lastInfo = JSON.parse(state.heartbeat_info || "{}");
                } catch {
                    lastInfo = {};
                }
                events.server_down = {
                    silent_minutes: Math.round(silentMs / 60000),
                    last_info: lastInfo
                };
                nextState.heartbeat_alerted = "1";
                hasEvents = true;
            }
        } else if (state.heartbeat_alerted === "1" && silentMs < 10 * 60 * 1000) {
            events.server_recovered = {last_seen: new Date(lastBeat).toISOString()};
            nextState.heartbeat_alerted = "0";
            hasEvents = true;
        }
    }

    // 5. 到期提醒（直接发信，不经过模型，不消耗 AI 额度）
    let remindersSent = null;
    if (!dryRun) {
        const dueRows = await db.prepare(`SELECT id, content, due_at AS dueAt FROM reminders
            WHERE status = 'pending' AND due_at <= ? ORDER BY due_at ASC LIMIT 20`).bind(Date.now()).all();
        const dueList = dueRows.results || [];
        if (dueList.length > 0 && mailDb && owner) {
            // 先原子占位，避免两次检查并发时重复发信
            const claims = await db.batch(dueList.map(item => db.prepare("UPDATE reminders SET status = 'sending' WHERE id = ? AND status = 'pending'").bind(item.id)));
            const claimed = dueList.filter((item, index) => (claims[index]?.meta?.changes || 0) > 0);
            if (claimed.length > 0) {
                const accounts = await listAccounts(mailDb, owner.user_id);
                const fromAccount = accounts.find(item => item.email.toLowerCase().startsWith("lux@")) || accounts[0];
                if (!fromAccount) {
                    await db.batch(claimed.map(item => db.prepare("UPDATE reminders SET status = 'pending' WHERE id = ?").bind(item.id)));
                } else {
                    const to = cleanEmail(env.CRON_NOTIFY_TO || env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
                    const subject = claimed.length === 1
                        ? `提醒：${clip(claimed[0].content, 60)}`
                        : `洛曦提醒：${claimed.length} 件事到点了`;
                    const body = claimed.map(item => `· ${item.content}（${formatShTime(item.dueAt)}）`).join("\n")
                        + "\n\n这是你在聊天里设置的提醒。";
                    const delivery = await sendMail(env, mailDb, fromAccount, to, subject, body);
                    if (delivery.error) {
                        console.error(JSON.stringify({event: "cron_reminder_send_failed", message: delivery.error}));
                        await db.batch(claimed.map(item => db.prepare("UPDATE reminders SET status = 'pending' WHERE id = ?").bind(item.id)));
                    } else {
                        const sentAt = Date.now();
                        await db.batch(claimed.map(item => db.prepare("UPDATE reminders SET status = 'sent', sent_at = ? WHERE id = ?")
                            .bind(sentAt, item.id)));
                        remindersSent = claimed.map(item => ({content: item.content, due: formatShTime(item.dueAt)}));
                    }
                }
            }
        }
    }

    if (test && !hasEvents) {
        events.deploy_failed = {
            id: "test-deployment",
            status: "failure",
            stage: "deploy",
            environment: "production",
            branch: "main",
            commit: "测试事件：这是一封来自洛曦的连通性测试邮件",
            created: new Date().toISOString(),
            url: ""
        };
        hasEvents = true;
    }

    nextState.last_tick_at = String(Date.now());

    // 每日早报（北京时间 08:30 后第一次检查发送，一天一封）
    const nowSh = new Date(Date.now() + 8 * 3600 * 1000);
    const briefDate = nowSh.toISOString().slice(0, 10);
    const briefMinutes = nowSh.getUTCHours() * 60 + nowSh.getUTCMinutes();
    const briefEnabled = String(env.CRON_DAILY_BRIEF || "off").toLowerCase() === "on";
    let brief = null;
    if (briefEnabled && briefMinutes >= 8 * 60 + 30 && state.daily_brief_date !== briefDate && mailDb && owner) {
        try {
            const composed = await composeBrief(env, mailDb, owner, state, db);
            const accounts = await listAccounts(mailDb, owner.user_id);
            const fromAccount = accounts.find(item => item.email.toLowerCase().startsWith("lux@")) || accounts[0];
            if (fromAccount && dryRun) {
                brief = {...composed, dry_run: true};
            } else if (fromAccount) {
                const to = cleanEmail(env.CRON_NOTIFY_TO || env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
                const delivery = await sendMail(env, mailDb, fromAccount, to, composed.subject, composed.body);
                if (delivery.error) {
                    console.error(JSON.stringify({event: "cron_brief_send_failed", message: delivery.error}));
                } else {
                    brief = {...composed, sent: {id: delivery.id, to}};
                    nextState.daily_brief_date = briefDate;
                    addUsage(nextState, state, composed.usage);
                }
            }
        } catch (error) {
            console.error(JSON.stringify({event: "cron_brief_failed", message: String(error?.message || error)}));
        }
    }

    if (!hasEvents) {
        if (!dryRun) await db.batch(stateStatements(db, nextState));
        return json({
            success: true,
            events: 0,
            notified: !!brief,
            brief: brief || undefined,
            reminders_sent: remindersSent || undefined,
            message: brief ? (dryRun ? "早报预览已生成" : "早报已发送") : "没有新事件"
        });
    }

    const critical = !!events.deploy_failed || !!events.api_auth_failed || !!events.server_down;
    const result = await askModel(env, {checked_at: new Date().toISOString(), ...events});
    let decision = result.decision;
    let modelError = result.error || "";

    if (!decision) {
        if (critical) {
            decision = {notify: true, subject: "⚠️ 洛曦检测到异常", body: "后台检查发现需要处理的情况：\n" + JSON.stringify(events, null, 2)};
        } else {
            return json({
                success: false,
                events,
                model_error: modelError,
                model_raw: result.raw,
                message: "模型分析失败，本轮不通知，下个周期重试"
            }, 502);
        }
    }
    if (!decision.subject) decision.subject = "洛曦的提醒";

    let sent = null;
    const emailAlerts = String(env.CRON_EMAIL_ALERTS || "off").toLowerCase() === "on";
    if (decision.notify && !dryRun && emailAlerts) {
        if (!mailDb) return bad("未配置 MAIL_DB 绑定", 503);
        const accounts = owner ? await listAccounts(mailDb, owner.user_id) : [];
        const fromAccount = accounts.find(item => item.email.toLowerCase().startsWith("lux@")) || accounts[0];
        if (!fromAccount) return bad("没有可用于发信的邮箱", 503);
        const to = cleanEmail(env.CRON_NOTIFY_TO || env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
        const delivery = await sendMail(env, mailDb, fromAccount, to, decision.subject, decision.body);
        if (delivery.error) {
            return json({success: false, sent: false, error: delivery.error, decision, usage: result.usage}, 502);
        }
        sent = {id: delivery.id, from: fromAccount.email, to, subject: decision.subject};
        nextState.last_alert_at = String(Date.now());
    }

    addUsage(nextState, state, result.usage);

    if (!dryRun) await db.batch(stateStatements(db, nextState));

    const usage = result.usage || {};

    return json({
        success: true,
        dry_run: dryRun,
        events,
        notify: decision.notify,
        subject: decision.subject,
        body: decision.body,
        sent,
        brief: brief || undefined,
        reminders_sent: remindersSent || undefined,
        model: result.model || "",
        model_error: modelError || undefined,
        model_raw: result.raw,
        ai_bound: !!env.AI,
        usage: {
            prompt_tokens: usage.prompt_tokens || 0,
            completion_tokens: usage.completion_tokens || 0,
            neurons: Number(usage.neurons) || 0
        },
        today_usage: {
            calls: Number(nextState.usage_calls || state.usage_calls || 0),
            prompt_tokens: Number(nextState.usage_in || state.usage_in || 0),
            completion_tokens: Number(nextState.usage_out || state.usage_out || 0),
            neurons: Number(nextState.usage_neurons ?? state.usage_neurons ?? 0)
        }
    });
});

export const onRequestGet = runApi("api/cron", async () => json({
    success: true,
    message: "洛曦主动检查接口：请用 POST 并携带 X-Cron-Key"
}));
