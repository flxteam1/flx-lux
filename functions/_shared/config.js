// 自定义配置层：所有上游 API、模型、音色、功能开关都可通过环境变量覆盖，
// 不绑定任何特定供应商。默认值只用于让项目开箱可跑。

function text(value) {
    return typeof value === "string" ? value.trim() : "";
}

function parseJsonEnv(env, key) {
    const raw = text(env[key]);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch (error) {
        console.error(`${key} 解析失败:`, error);
        return null;
    }
}

const DEFAULT_CHAT_PROVIDERS = [
    {
        id: "deepseek",
        label: "DeepSeek",
        base: "https://api.deepseek.com",
        path: "/chat/completions",
        keyEnv: "DEEPSEEK_API_KEY",
        models: ["deepseek-flash"]
    },
    {
        id: "9527",
        label: "9527",
        base: "https://9527.codes",
        path: "/v1/chat/completions",
        keyEnv: "API_9527_KEY",
        models: ["gpt-6-astra", "gpt-6-sol", "gpt-5.6-luna", "claude-opus-5", "grok-4.7"]
    },
    {
        id: "siliconflow",
        label: "SiliconFlow",
        base: "https://api.siliconflow.cn",
        path: "/v1/chat/completions",
        keyEnv: "SILICONFLOW_API_KEY",
        models: ["*"]
    }
];

const DEFAULT_CHAT_MODELS = [
    {
        id: "deepseek-flash",
        label: "DeepSeek V4.1 Flash",
        vision: true,
        tools: true,
        reasoning: ["low", "medium", "high", "max"],
        defaultReasoning: "high",
        reasoningFormat: "reasoning_effort",
        default: true
    },
    {
        id: "Qwen/Qwen3-8B",
        label: "Qwen3 8B",
        tools: true,
        capabilities: ["推理", "工具调用"],
        reasoning: [],
        reasoningFormat: "enable_thinking"
    },
    {
        id: "gpt-5.6-luna",
        label: "gpt-5.6-luna",
        vision: true,
        tools: true,
        reasoning: ["low", "medium", "high", "xhigh", "max"],
        defaultReasoning: "medium",
        endpoint: "/api/chat9527"
    },
    {
        id: "grok-4.7",
        label: "grok-4.7（视觉）",
        vision: true,
        tools: true,
        reasoning: ["low", "medium", "high", "xhigh"],
        defaultReasoning: "high",
        endpoint: "/api/chat9527"
    },
    {
        id: "claude-opus-5",
        label: "claude-opus-5（视觉）",
        vision: true,
        tools: true,
        reasoning: ["low", "medium", "high", "xhigh", "max"],
        defaultReasoning: "high",
        endpoint: "/api/chat9527"
    },
    {
        id: "gpt-6-sol",
        label: "gpt-6-sol",
        vision: true,
        tools: true,
        reasoning: ["none", "low", "medium", "high", "xhigh", "max"],
        defaultReasoning: "medium",
        endpoint: "/api/chat9527"
    },
    {
        id: "gpt-6-astra",
        label: "gpt-6-astra",
        vision: true,
        tools: true,
        reasoning: ["low", "medium", "high", "xhigh", "max"],
        defaultReasoning: "low",
        endpoint: "/api/chat9527"
    }
];

const DEFAULT_VOICES = [
    { id: "fnlp/MOSS-TTSD-v0.5:anna", label: "Anna（自然女声）", default: true },
    { id: "fnlp/MOSS-TTSD-v0.5:alex", label: "Alex（自然男声）" },
    { id: "fnlp/MOSS-TTSD-v0.5:bella", label: "Bella（自然女声）" },
    { id: "FunAudioLLM/CosyVoice2-0.5B:anna", label: "Cosy Anna（稳定女声）" },
    { id: "FunAudioLLM/CosyVoice2-0.5B:alex", label: "Cosy Alex（稳定男声）" }
];

function normalizeChatProvider(item) {
    if (!item || typeof item !== "object") return null;
    const base = text(item.base);
    if (!base) return null;
    const models = Array.isArray(item.models)
        ? item.models.map(model => text(model)).filter(Boolean)
        : ["*"];
    return {
        id: text(item.id) || base,
        label: text(item.label) || text(item.id) || base,
        base,
        path: text(item.path),
        keyEnv: text(item.keyEnv),
        key: text(item.key),
        models: models.length ? models : ["*"]
    };
}

export function getChatProviders(env) {
    const custom = parseJsonEnv(env, "CHAT_PROVIDERS_JSON");
    if (Array.isArray(custom) && custom.length > 0) {
        const list = custom.map(normalizeChatProvider).filter(Boolean);
        if (list.length > 0) return list;
    }
    return DEFAULT_CHAT_PROVIDERS;
}

function providerKey(env, provider) {
    if (provider.key) return provider.key;
    return provider.keyEnv ? text(env[provider.keyEnv]) : "";
}

export function resolveChatProvider(env, model) {
    const target = text(model);
    if (!target) return null;
    const providers = getChatProviders(env);
    const exact = providers.find(provider => provider.models.includes(target));
    const provider = exact || providers.find(item => item.models.includes("*"));
    if (!provider) return null;
    const suffix = provider.path && !provider.base.endsWith(provider.path) ? provider.path : "";
    return {
        provider,
        key: providerKey(env, provider),
        url: provider.base.replace(/\/+$/, "") + suffix
    };
}

export function getMediaProvider(env) {
    const keyEnv = text(env.MEDIA_API_KEY_ENV) || "SILICONFLOW_API_KEY";
    return {
        base: text(env.MEDIA_API_BASE) || "https://api.siliconflow.cn",
        name: text(env.MEDIA_PROVIDER_NAME) || "SiliconFlow",
        keyEnv,
        key: text(env.MEDIA_API_KEY) || text(env[keyEnv])
    };
}

function hasEnv(env, name) {
    return text(env[name]).length > 0;
}

export function getFeatureFlags(env) {
    const mediaEnabled = Boolean(getMediaProvider(env).key);
    const db = Boolean(env.DB);
    const auto = {
        chat: true,
        images: mediaEnabled,
        tts: mediaEnabled,
        stt: mediaEnabled,
        video: mediaEnabled,
        knowledge: Boolean(env.VECTORIZE) && db,
        reminders: db,
        todos: db,
        mail: Boolean(env.MAIL_DB),
        github: hasEnv(env, "GITHUB_TOKEN"),
        cloudflare: hasEnv(env, "CLOUDFLARE_API_TOKEN"),
        localTools: hasEnv(env, "LOCAL_TOOLS_URL") || hasEnv(env, "LOCAL_TOOLS_CONTROL_TOKEN"),
        wake: db,
        webSearch: hasEnv(env, "TAVILY_API_KEY"),
        usage: db,
        night: db && hasEnv(env, "DEEPSEEK_API_KEY")
    };
    const overrides = parseJsonEnv(env, "FEATURES_JSON");
    if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
        for (const key of Object.keys(auto)) {
            if (typeof overrides[key] === "boolean") auto[key] = overrides[key];
        }
    }
    return auto;
}

export function getChatModels(env) {
    const custom = parseJsonEnv(env, "CHAT_MODELS_JSON");
    const source = Array.isArray(custom) && custom.length > 0 ? custom : DEFAULT_CHAT_MODELS;
    const seen = new Set();
    return source
        .filter(item => item && typeof item === "object" && text(item.id))
        .map(item => {
            const id = text(item.id);
            if (seen.has(id)) return null;
            seen.add(id);
            const reasoning = Array.isArray(item.reasoning)
                ? item.reasoning.map(value => text(value)).filter(Boolean)
                : [];
            return {
                id,
                label: text(item.label) || id,
                vision: item.vision === true,
                tools: item.tools === true,
                capabilities: Array.isArray(item.capabilities)
                    ? item.capabilities.map(value => text(value)).filter(Boolean)
                    : [],
                reasoning,
                defaultReasoning: text(item.defaultReasoning) || reasoning[0] || "",
                reasoningFormat: text(item.reasoningFormat) || (reasoning.length ? "reasoning_effort" : ""),
                endpoint: text(item.endpoint) || "/api/chat",
                default: item.default === true
            };
        })
        .filter(Boolean);
}

export function getDefaultChatModel(env) {
    const models = getChatModels(env);
    const explicit = text(env.CHAT_DEFAULT_MODEL);
    if (explicit && models.some(model => model.id === explicit)) return explicit;
    const marked = models.find(model => model.default);
    return marked ? marked.id : models[0]?.id || "";
}

export function getVoices(env) {
    const custom = parseJsonEnv(env, "TTS_VOICES_JSON");
    const source = Array.isArray(custom) && custom.length > 0 ? custom : DEFAULT_VOICES;
    return source
        .filter(item => item && typeof item === "object" && text(item.id))
        .map(item => ({
            id: text(item.id),
            label: text(item.label) || text(item.id),
            default: item.default === true
        }));
}
