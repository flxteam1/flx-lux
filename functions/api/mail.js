import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";
import { runApi } from "../_shared/api.js";

const DEFAULT_OWNER_EMAIL = "owner@example.com";
const DEFAULT_DOMAIN = "example.com";
const MAX_LIST = 50;
const MAX_DELETE = 50;
const MAX_BODY_CHARS = 18000;

function json(data, status = 200) {
    return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function bad(message, status = 400) {
    return json({ success: false, error: message }, status);
}

function cleanEmail(value) {
    const text = typeof value === "string" ? value.trim() : "";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text.toLowerCase() : "";
}

function truncate(text, max = MAX_BODY_CHARS) {
    const value = typeof text === "string" ? text : "";
    return value.length > max ? value.slice(0, max) + "\n…（内容过长已截断）" : value;
}

async function getOwner(db, env) {
    const email = cleanEmail(env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
    const row = await db.prepare("SELECT user_id, email FROM user WHERE email = ? AND is_del = 0 LIMIT 1")
        .bind(email)
        .first();
    return row || null;
}

async function listAccounts(db, ownerId) {
    const rows = await db.prepare("SELECT account_id, email, name, all_receive FROM account WHERE user_id = ? AND is_del = 0 ORDER BY sort ASC, account_id ASC")
        .bind(ownerId)
        .all();
    return rows.results || [];
}

export const onRequestPost = runApi("api/mail", async ({ request, env }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    const db = env.MAIL_DB;
    if (!db) return bad("服务器未配置邮件数据库绑定 MAIL_DB", 503);

    let payload;
    try {
        payload = await request.json();
    } catch {
        return bad("请求体不是合法 JSON");
    }
    const action = typeof payload?.action === "string" ? payload.action : "";
    if (!action) return bad("缺少 action 参数");

    const owner = await getOwner(db, env);
    if (!owner) return bad(`找不到邮箱所有者 ${env.MAIL_OWNER_EMAIL || DEFAULT_OWNER_EMAIL}`, 404);
    const ownerId = owner.user_id;

    if (action === "accounts") {
        return json({ success: true, accounts: await listAccounts(db, ownerId) });
    }

    if (action === "list") {
        const accounts = await listAccounts(db, ownerId);
        let accountIds = accounts.map(a => a.account_id);
        const target = typeof payload?.account === "string" ? payload.account.trim().toLowerCase() : "";
        if (target && target !== "all") {
            const matched = accounts.find(a => a.email.toLowerCase() === target);
            if (!matched) return bad(`没有找到邮箱 ${target}`);
            accountIds = [matched.account_id];
        }
        if (accountIds.length === 0) return json({ success: true, emails: [], total: 0 });

        const limit = Math.min(Math.max(Number(payload?.limit) || 20, 1), MAX_LIST);
        const query = typeof payload?.query === "string" ? payload.query.trim() : "";
        const unreadOnly = payload?.unreadOnly === true;
        const placeholders = accountIds.map(() => "?").join(",");
        const conditions = [`user_id = ?`, `is_del = 0`, `account_id IN (${placeholders})`];
        const params = [ownerId, ...accountIds];
        if (unreadOnly) conditions.push("unread = 1");
        if (query) {
            conditions.push("(subject LIKE ? OR send_email LIKE ? OR name LIKE ? OR text LIKE ?)");
            const like = `%${query}%`;
            params.push(like, like, like, like);
        }
        params.push(limit);
        const sql = `SELECT email_id, account_id, send_email, name, subject, create_time, unread, type, status,
            substr(COALESCE(text, ''), 1, 200) AS preview
            FROM email WHERE ${conditions.join(" AND ")} ORDER BY create_time DESC LIMIT ?`;
        const rows = await db.prepare(sql).bind(...params).all();
        return json({ success: true, emails: rows.results || [], accounts });
    }

    if (action === "read") {
        const emailId = Number(payload?.email_id);
        if (!Number.isInteger(emailId) || emailId <= 0) return bad("email_id 无效");
        const row = await db.prepare(`SELECT email_id, account_id, send_email, name, subject, create_time, unread,
            is_del, type, status, to_email, to_name, recipient, cc, bcc, text, content, message_id
            FROM email WHERE email_id = ? AND user_id = ? LIMIT 1`).bind(emailId, ownerId).first();
        if (!row || row.is_del) return bad("邮件不存在或已删除", 404);
        await db.prepare("UPDATE email SET unread = 0 WHERE email_id = ? AND user_id = ?").bind(emailId, ownerId).run();
        return json({
            success: true,
            email: {
                ...row,
                text: truncate(row.text),
                content: truncate(row.content),
                unread: 0
            }
        });
    }

    if (action === "delete") {
        const ids = Array.isArray(payload?.email_ids) ? payload.email_ids.map(Number).filter(n => Number.isInteger(n) && n > 0) : [];
        if (ids.length === 0) return bad("email_ids 不能为空");
        if (ids.length > MAX_DELETE) return bad(`一次最多删除 ${MAX_DELETE} 封邮件`);
        const placeholders = ids.map(() => "?").join(",");
        const result = await db.prepare(`UPDATE email SET is_del = 1 WHERE email_id IN (${placeholders}) AND user_id = ? AND is_del = 0`)
            .bind(...ids, ownerId)
            .run();
        return json({ success: true, deleted: result.meta?.changes ?? ids.length });
    }

    if (action === "send") {
        const resendKey = typeof env.MAIL_RESEND_KEY === "string" ? env.MAIL_RESEND_KEY.trim() : "";
        if (!resendKey) return bad("服务器未配置发信密钥 MAIL_RESEND_KEY", 503);

        const accounts = await listAccounts(db, ownerId);
        const fromRaw = typeof payload?.from === "string" ? payload.from.trim().toLowerCase() : "";
        const fromAccount = fromRaw
            ? accounts.find(a => a.email.toLowerCase() === fromRaw)
            : accounts.find(a => a.email.toLowerCase().startsWith("lux@")) || accounts[0];
        if (!fromAccount) return bad("没有可用于发信的邮箱");

        const domain = (env.MAIL_DOMAIN || DEFAULT_DOMAIN).toLowerCase();
        if (!fromAccount.email.toLowerCase().endsWith(`@${domain}`)) return bad(`只能使用 @${domain} 的邮箱发信`);

        const toList = (Array.isArray(payload?.to) ? payload.to : [payload?.to])
            .map(cleanEmail)
            .filter(Boolean);
        if (toList.length === 0) return bad("收件人地址无效");
        if (toList.length > 10) return bad("一次最多 10 个收件人");

        const subject = typeof payload?.subject === "string" ? payload.subject.trim() : "";
        if (!subject) return bad("邮件主题不能为空");

        const text = typeof payload?.text === "string" ? payload.text : "";
        const html = typeof payload?.html === "string" ? payload.html : "";
        if (!text && !html) return bad("邮件正文不能为空");

        const body = {
            from: `${fromAccount.name || "洛曦"} <${fromAccount.email}>`,
            to: toList,
            subject
        };
        if (html) body.html = html;
        if (text) body.text = text;
        if (payload?.reply_to && cleanEmail(payload.reply_to)) body.reply_to = cleanEmail(payload.reply_to);

        let upstream;
        try {
            upstream = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${resendKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(body)
            });
        } catch (error) {
            return bad(`连接发信服务失败：${error.message}`, 502);
        }
        const data = await upstream.json().catch(() => null);
        if (!upstream.ok || !data?.id) {
            const reason = data?.message || data?.error || `HTTP ${upstream.status}`;
            return bad(`发信失败：${reason}`, 502);
        }

        await db.prepare(`INSERT INTO email (send_email, name, account_id, user_id, subject, content, text,
            is_del, status, type, unread, recipient, to_email, to_name, create_time)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 2, 1, 0, ?, ?, ?, CURRENT_TIMESTAMP)`)
            .bind(
                fromAccount.email,
                fromAccount.name || "",
                fromAccount.account_id,
                ownerId,
                subject,
                html || text,
                text || "",
                JSON.stringify(toList),
                toList[0],
                ""
            )
            .run();

        return json({ success: true, id: data.id, from: fromAccount.email, to: toList, subject });
    }

    return bad(`不支持的操作 ${action}`);
});
