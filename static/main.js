document.addEventListener("DOMContentLoaded", () => {
    const chatForm = document.getElementById("chat-form");
    const modelSelect = document.getElementById("model-select");
    const promptInput = document.getElementById("prompt");
    const submitBtn = document.getElementById("submit-btn");
    const chatHistory = document.getElementById("chat-history");
    const chatEmptyState = document.getElementById("chat-empty-state");
    const chatEmptyTitle = document.getElementById("chat-empty-title");
    const emptyGreetings = [
        "洛曦待命。",
        "洛曦在。",
        "洛曦已上线。",
        "洛曦准备就绪。",
        "洛曦听候吩咐。",
        "洛曦，随时开始。"
    ];
    if (chatEmptyTitle) {
        chatEmptyTitle.textContent = emptyGreetings[Math.floor(Math.random() * emptyGreetings.length)];
    }
    const starterList = document.getElementById("starter-list");
    const refreshStartersBtn = document.getElementById("refresh-starters-btn");
    const workspaceTitle = document.getElementById("workspace-title");
    const attachImageBtn = document.getElementById("attach-image-btn");
    const cameraBtn = document.getElementById("camera-btn");
    const chatImageInput = document.getElementById("chat-image-input");
    const chatImagePreviews = document.getElementById("chat-image-previews");
    const attachFileBtn = document.getElementById("attach-file-btn");
    const chatFileInput = document.getElementById("chat-file-input");
    const chatFileAttachments = document.getElementById("chat-file-attachments");
    const voiceInputBtn = document.getElementById("voice-input-btn");
    const clearMemoryBtn = document.getElementById("clear-memory-btn");
    const settingsBtn = document.getElementById("settings-btn");
    const settingsCloseBtn = document.getElementById("settings-close-btn");
    async function syncNativeReminders() {
        if (!window.LuxNative || typeof window.LuxNative.scheduleNotify !== "function") return;
        try {
            const response = await fetch("/api/reminders", {credentials: "same-origin"});
            if (!response.ok) return;
            const data = await response.json();
            const now = Date.now();
            const week = 7 * 24 * 60 * 60 * 1000;
            (data.reminders || []).forEach(item => {
                if (item && item.dueAt && item.dueAt > now && item.dueAt < now + week) {
                    window.LuxNative.scheduleNotify(item.id, "洛曦提醒", item.content, item.dueAt);
                }
            });
        } catch (error) {
            console.warn("同步本机提醒失败", error);
        }
    }
    syncNativeReminders();

    async function showNightSummary() {
        try {
            const response = await fetch("/api/night-latest", {credentials: "same-origin"});
            if (!response.ok) return;
            const data = await response.json();
            const message = data?.message;
            if (!message || !message.summary) return;
            const seenKey = "lux-night-seen";
            if (localStorage.getItem(seenKey) === message.day) return;
            localStorage.setItem(seenKey, message.day);
            const text = message.summary.length > 140 ? `${message.summary.slice(0, 140)}…` : message.summary;
            showToast(`洛曦昨晚（${message.day}）：${text}`, "info");
        } catch (error) {
            console.warn("读取洛曦夜间日志失败", error);
        }
    }
    showNightSummary();

    const advancedSettings = document.querySelector(".advanced-settings");
    const newChatBtn = document.getElementById("new-chat-btn");
    const conversationList = document.getElementById("conversation-list");
    const conversationCount = document.getElementById("conversation-count");
    const renameDialog = document.getElementById("rename-dialog");
    const renameForm = document.getElementById("rename-form");
    const renameInput = document.getElementById("rename-input");
    const renameCancelBtn = document.getElementById("rename-cancel-btn");
    const deleteDialog = document.getElementById("delete-dialog");
    const deleteForm = document.getElementById("delete-form");
    const deleteDialogMessage = document.getElementById("delete-dialog-message");
    const deleteCancelBtn = document.getElementById("delete-cancel-btn");
    const serverOperationDialog = document.getElementById("server-operation-dialog");
    const serverOperationTitle = document.getElementById("server-operation-title");
    const serverOperationMessage = document.getElementById("server-operation-message");
    const serverOperationWarning = document.getElementById("server-operation-warning");
    const serverOperationContent = document.getElementById("server-operation-content");
    let renameTargetId = null;
    let deleteTargetId = null;
    const reportedUnknownDeltaKeys = new Set();
    const sidebar = document.querySelector(".sidebar");
    const sidebarToggleBtn = document.getElementById("sidebar-toggle-btn");
    const mainContent = document.querySelector(".main-content");
    const customPrompt = document.getElementById("custom-prompt");
    const deepThought = document.getElementById("deepThought");
    const reasoningEffort = document.getElementById("reasoning-effort");
    const autoSpeechEnabled = document.getElementById("auto-speech-enabled");
    const localToolsEnabled = document.getElementById("local-tools-enabled");
    const localToolsUrl = document.getElementById("local-tools-url");
    const localToolsToken = document.getElementById("local-tools-token");
    const localToolsTestBtn = document.getElementById("local-tools-test-btn");
    const localToolsStatus = document.getElementById("local-tools-status");
    const webSearchEnabled = document.getElementById("web-search-enabled");
    const deepResearchEnabled = document.getElementById("deep-research-enabled");
    const voiceModeBtn = document.getElementById("voice-mode-btn");
    const coderMode = document.getElementById("coder-mode");
    const mathMode = document.getElementById("math-mode");
    const jsonMode = document.getElementById("json-mode");
    const toolChoice = document.getElementById("tool-choice");
    const modelCapabilities = document.getElementById("model-capabilities");
    const imagePromptInput = document.getElementById("image-prompt");
    const imageModelSelect = document.getElementById("image-model-select");
    const imageSizeSelect = document.getElementById("image-size-select");
    const generateImageBtn = document.getElementById("generate-image-btn");
    const imageResult = document.getElementById("image-result");
    const imagePreviewDialog = document.getElementById("image-preview-dialog");
    const imagePreview = document.getElementById("image-preview");
    const closeImagePreviewBtn = document.getElementById("close-image-preview-btn");
    const ttsTextInput = document.getElementById("tts-text");
    const ttsVoiceSelect = document.getElementById("tts-voice-select");
    const generateAudioBtn = document.getElementById("generate-audio-btn");
    const audioResult = document.getElementById("audio-result");
    const transcriptionResult = document.getElementById("transcription-result");
    const startRecordBtn = document.getElementById("start-record-btn");
    const stopRecordBtn = document.getElementById("stop-record-btn");
    const recordingStatus = document.getElementById("recording-status");
    const videoPromptInput = document.getElementById("video-prompt");
    const videoImageInput = document.getElementById("video-image-input");
    const videoImageBtn = document.getElementById("video-image-btn");
    const videoImageName = document.getElementById("video-image-name");
    const generateVideoBtn = document.getElementById("generate-video-btn");
    const videoResult = document.getElementById("video-result");
    const authScreen = document.getElementById("auth-screen");
    const authBrandName = document.getElementById("auth-brand-name");
    const authLoginForm = document.getElementById("auth-login-form");
    const authLoginUsername = document.getElementById("auth-login-username");
    const authLoginPassword = document.getElementById("auth-login-password");
    const authLoginError = document.getElementById("auth-login-error");
    const authLoginSubmit = document.getElementById("auth-login-submit");
    const authTogglePwd = document.getElementById("auth-toggle-pwd");
    const turnstileContainer = document.getElementById("turnstile-container");
    const userBlock = document.getElementById("user-block");
    const userName = document.getElementById("user-name");
    const logoutBtn = document.getElementById("logout-btn");
    const toastContainer = document.getElementById("toast-container");
    const scrollBottomBtn = document.getElementById("scroll-bottom-btn");
    const conversationSearch = document.getElementById("conversation-search");
    const exportChatBtn = document.getElementById("export-chat-btn");
    const themeBtn = document.getElementById("theme-btn");
    const themeColorMeta = document.getElementById("theme-color-meta");
    const tabs = document.querySelectorAll(".tab");
    const tabContents = document.querySelectorAll(".tab-content");
    let conversations = {};
    let currentConversationId = null;
    let streamAbortController = null;
    let chatAbortRequested = false;
    let videoAbortController = null;
    let savedReasoningEffort = "";
    let mediaRecorder;
    let audioChunks = [];
    let pendingImageFiles = [];
    let imagePreviewUrls = [];
    let pendingFileAttachments = [];
    let lastUserText = "";
    let homeVoiceRecorder = null;
    let homeVoiceChunks = [];
    let homeVoiceState = "idle";
    const voiceMode = {
        active: false,
        stream: null,
        ctx: null,
        analyser: null,
        data: null,
        recorder: null,
        chunks: [],
        phase: "idle",
        lastSpeech: null,
        monitor: null,
        generation: 0,
        turnGen: 0,
        barged: false
    };
    const voiceSpeech = {
        queue: [],
        pending: "",
        cursor: 0,
        running: false,
        generation: 0,
        finished: false,
        muted: false,
        donePromise: null,
        doneResolve: null,
        audio: null,
        audioUrl: "",
        stopResolve: null,
        prefetch: null,
        ducked: false
    };
    const THEME_MODES = [ "auto", "dark", "light" ];
    const THEME_LABELS = {
        auto: "跟随系统",
        dark: "深色",
        light: "浅色"
    };
    let themeMode = "auto";
    const darkMediaQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    let authUser = null;
    let clientConfig = null;
    let syncSaveTimer = null;
    let syncSettingsTimer = null;
    let cloudSyncTimer = null;
    let cloudSyncInProgress = false;
    let settingsPushInProgress = false;
    let applyingCloudSettings = false;
    let isChatSubmitting = false;
    let activeRunStatus = null;
    let runStatusTimer = null;
    let lastCloudSettingsUpdatedAt = 0;
    let turnstileSiteKey = "";
    let turnstileWidgetId = null;
    let turnstileToken = "";
    let turnstileScriptPromise = null;
    const CLOUD_SYNC_INTERVAL_MS = 15000;
    const starterRequests = new Set;
    const starterVersion = 11;
    const fallbackStarters = [
        { label: "聊聊近况", prompt: "最近有什么想跟我聊聊的事吗？" },
        { label: "帮我出主意", prompt: "我有个想法，帮我一起分析一下可行性吧。" }
    ];
    const customVisionModels = new Set();
    const customReasoningFormats = {};
    const customEndpoints = {};
    let customModelsActive = false;
    const verifiedModelCapabilities = {
        "Qwen/Qwen3-8B": [ "推理", "工具调用" ],
        "deepseek-flash": [ "推理", "视觉", "工具调用" ],
        "gpt-5.6-luna": [ "推理", "视觉", "工具调用" ],
        "gpt-6-sol": [ "推理", "视觉", "工具调用" ],
        "gpt-6-astra": [ "推理", "视觉", "工具调用" ],
        "claude-opus-5": [ "推理", "视觉", "工具调用" ],
        "grok-4.7": [ "推理", "视觉", "工具调用" ]
    };
    const modelReasoningEfforts = {
        "gpt-6-sol": {
            options: [ "none", "low", "medium", "high", "xhigh", "max" ],
            defaultValue: "medium"
        },
        "gpt-6-astra": {
            options: [ "low", "medium", "high", "xhigh", "max" ],
            defaultValue: "low"
        },
        "gpt-5.6-luna": {
            options: [ "low", "medium", "high", "xhigh", "max" ],
            defaultValue: "medium"
        },
        "claude-opus-5": {
            options: [ "low", "medium", "high", "xhigh", "max" ],
            defaultValue: "high"
        },
        "deepseek-ai/DeepSeek-V4-Pro": {
            options: [ "none", "high", "max" ],
            defaultValue: "high"
        },
        "deepseek-flash": {
            options: [ "low", "medium", "high", "max" ],
            defaultValue: "high"
        },
        "grok-4.7": {
            options: [ "low", "medium", "high", "xhigh" ],
            defaultValue: "high"
        }
    };
    const effortLabels = {
        none: "关闭",
        low: "低",
        medium: "中",
        high: "高",
        xhigh: "极高",
        max: "最大"
    };
    function initialize() {
        loadSettings();
        loadLocalToolSettings();
        applyTheme(readThemeMode(), false);
        if (darkMediaQuery) {
            const onSystemThemeChange = () => {
                if (themeMode === "auto") applyTheme("auto", false);
            };
            if (typeof darkMediaQuery.addEventListener === "function") {
                darkMediaQuery.addEventListener("change", onSystemThemeChange);
            } else if (typeof darkMediaQuery.addListener === "function") {
                darkMediaQuery.addListener(onSystemThemeChange);
            }
        }
        localToolsToken.value = sessionStorage.getItem("localToolsControlToken") || localStorage.getItem("localToolsControlToken") || "";
        updateModelCapabilities();
        loadConversations();
        renderConversationList();
        const allConversationIds = Object.keys(conversations);
        const activeConversation = currentConversationId ? conversations[currentConversationId] : null;
        if (allConversationIds.length === 0) {
            createNewConversation();
        } else if (activeConversation && (activeConversation.messages || []).length > 0) {
            loadConversation(currentConversationId);
        } else {
            // 当前没有对话或停在空对话时，直接打开最近有内容的对话，不再自动新建
            const withMessages = allConversationIds.filter(id => (conversations[id].messages || []).length > 0);
            const pool = withMessages.length > 0 ? withMessages : allConversationIds;
            const latestId = pool.reduce((a, b) => (conversations[a].updatedAt || 0) >= (conversations[b].updatedAt || 0) ? a : b);
            currentConversationId = latestId;
            localStorage.setItem("currentConversationId", latestId);
            loadConversation(latestId);
        }
        setupEventListeners();
        // 回答里的外部链接一律交给系统浏览器，避免在 App 内打开新页面
        document.addEventListener("click", event => {
            const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
            if (!anchor) return;
            const href = anchor.getAttribute("href") || "";
            if (!/^https?:\/\//i.test(href)) return;
            let target;
            try {
                target = new URL(href, location.href);
            } catch {
                return;
            }
            if (target.host === location.host) return;
            if (window.LuxNative && typeof window.LuxNative.openExternal === "function") {
                event.preventDefault();
                window.LuxNative.openExternal(target.href);
            }
        }, true);
        // 从别的 App「分享到洛曦」时，安卓壳会把内容交给这里：自动发出去让它读/总结
        window.__luxShare = payload => {
            const text = String(payload || "").trim();
            if (!text) return;
            const clipped = text.length > 4000 ? text.slice(0, 4000) + "…" : text;
            const onlyLink = /^https?:\/\/\S+$/i.test(clipped);
            const hasLink = /https?:\/\/\S+/i.test(clipped);
            promptInput.value = onlyLink
                ? "帮我读一下这个链接，总结要点，并说说值不值得细看：\n" + clipped
                : hasLink
                    ? "帮我总结一下这段内容；如果里面有链接，就读一下链接再回答：\n" + clipped
                    : "帮我总结一下这段内容：\n" + clipped;
            promptInput.dispatchEvent(new Event("input", {bubbles: true}));
            if (typeof chatForm.requestSubmit === "function") chatForm.requestSubmit();
            else chatForm.dispatchEvent(new Event("submit", {cancelable: true, bubbles: true}));
        };
        // 安卓桌面长按图标的快捷方式，会调用这里切到对应功能
        window.__luxShortcut = action => {
            const target = action === "new_chat" ? "new-chat-btn"
                : action === "voice" ? "voice-mode-btn"
                    : action === "camera" ? "camera-btn" : "";
            if (!target) return false;
            const button = document.getElementById(target);
            if (!button) return false;
            button.click();
            return true;
        };
        // 安卓返回键先交给网页：能关的弹窗/面板先关，关不掉再走系统返回
        window.__luxHandleBack = () => {
            const cameraDialog = document.getElementById("camera-dialog");
            if (cameraDialog && cameraDialog.open) {
                const closeCamera = document.getElementById("close-camera-btn");
                if (closeCamera) closeCamera.click();
                else cameraDialog.close();
                return true;
            }
            const imagePreviewDialog = document.getElementById("image-preview-dialog");
            if (imagePreviewDialog && imagePreviewDialog.open) {
                const closePreview = document.getElementById("close-image-preview-btn");
                if (closePreview) closePreview.click();
                else imagePreviewDialog.close();
                return true;
            }
            const openDialogs = Array.from(document.querySelectorAll("dialog[open]"));
            if (openDialogs.length > 0) {
                openDialogs[openDialogs.length - 1].close();
                return true;
            }
            if (advancedSettings && advancedSettings.classList.contains("active")) {
                closeAdvancedSettings();
                return true;
            }
            if (sidebar && sidebar.classList.contains("open")) {
                closeSidebar();
                return true;
            }
            if (voiceMode.active) {
                stopVoiceMode(false);
                return true;
            }
            return false;
        };
        startCloudSync();
        const initialConversation = conversations[currentConversationId];
        if (initialConversation && Array.isArray(initialConversation.messages) && initialConversation.messages.length === 0) {
            regenerateStarters(currentConversationId);
        }
    }
    function regenerateStarters(conversationId) {
        const conversation = conversations[conversationId];
        if (!conversation || conversation.messages.length > 0) return;
        delete conversation.starterSuggestions;
        starterRequests.delete(conversationId);
        renderConversationStarters(null);
        void generateConversationStarters(conversationId);
    }
    function saveSettings() {
        const controlToken = getControlToken();
        const settings = {
            customPrompt: customPrompt.value,
            model: modelSelect.value,
            deepThought: deepThought.checked,
            reasoningEffort: reasoningEffort.value,
            autoSpeechEnabled: autoSpeechEnabled.checked,
            webSearchEnabled: webSearchEnabled.checked,
            deepResearch: deepResearchEnabled.checked,
            coderMode: coderMode.checked,
            mathMode: mathMode.checked,
            jsonMode: jsonMode.checked,
            toolChoice: toolChoice.value
        };
        if (controlToken) settings.localToolsToken = controlToken;
        localStorage.setItem("advancedSettings", JSON.stringify(settings));
        if (!applyingCloudSettings) schedulePushSettings(settings);
    }
    function loadLocalToolSettings() {
        try {
            const settings = JSON.parse(localStorage.getItem("localToolSettings") || "{}");
            const configUrl = clientConfig?.localTools?.url || "";
            const legacyUrls = Array.isArray(clientConfig?.localTools?.legacyUrls) ? clientConfig.localTools.legacyUrls : [];
            localToolsEnabled.checked = settings.enabled !== false;
            const savedUrl = typeof settings.url === "string" ? settings.url.replace(/\/+$/, "") : "";
            localToolsUrl.value = savedUrl && !legacyUrls.includes(savedUrl) ? savedUrl : configUrl || savedUrl;
        } catch (error) {
            console.warn("读取本地工具设置失败:", error);
            localToolsEnabled.checked = false;
            localToolsUrl.value = clientConfig?.localTools?.url || "";
        }
    }
    function getControlToken() {
        return localToolsToken.value.trim()
            || localStorage.getItem("localToolsControlToken")
            || clientConfig?.localTools?.token
            || "";
    }
    async function loadClientConfig() {
        try {
            const response = await fetch("/api/client-config", {credentials: "same-origin", cache: "no-store"});
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            clientConfig = data && typeof data === "object" ? data : null;
        } catch (error) {
            console.warn("加载客户端配置失败:", error);
            clientConfig = null;
        }
        applyClientConfig();
    }
    function applyClientConfig() {
        const config = clientConfig || {};
        const models = Array.isArray(config.chat?.models) ? config.chat.models.filter(item => item && item.id) : [];
        if (models.length > 0) {
            customModelsActive = true;
            modelSelect.innerHTML = "";
            models.forEach(item => {
                const id = String(item.id);
                const option = document.createElement("option");
                option.value = id;
                option.textContent = item.label || id;
                modelSelect.appendChild(option);
                if (Array.isArray(item.capabilities) && item.capabilities.length) {
                    verifiedModelCapabilities[id] = item.capabilities.slice();
                } else {
                    const capabilities = [];
                    if (Array.isArray(item.reasoning) && item.reasoning.length) capabilities.push("推理");
                    if (item.vision) capabilities.push("视觉");
                    if (item.tools) capabilities.push("工具调用");
                    verifiedModelCapabilities[id] = capabilities;
                }
                if (item.vision) customVisionModels.add(id);
                if (Array.isArray(item.reasoning) && item.reasoning.length) {
                    modelReasoningEfforts[id] = {
                        options: item.reasoning.slice(),
                        defaultValue: item.defaultReasoning || item.reasoning[0]
                    };
                }
                customReasoningFormats[id] = item.reasoningFormat || "";
                if (item.endpoint) customEndpoints[id] = item.endpoint;
            });
            const wanted = config.chat?.defaultModel
                || models.find(item => item.default)?.id
                || models[0].id;
            modelSelect.value = models.some(item => item.id === wanted) ? wanted : models[0].id;
            updateModelCapabilities();
            updateReasoningEffortOptions(modelSelect.value);
        }
        const voices = Array.isArray(config.media?.voices) ? config.media.voices.filter(item => item && item.id) : [];
        if (voices.length > 0) {
            const previousVoice = ttsVoiceSelect.value;
            ttsVoiceSelect.innerHTML = "";
            voices.forEach(item => {
                const option = document.createElement("option");
                option.value = item.id;
                option.textContent = item.label || item.id;
                if (item.default) option.selected = true;
                ttsVoiceSelect.appendChild(option);
            });
            if (voices.some(item => item.id === previousVoice)) ttsVoiceSelect.value = previousVoice;
        }
        applyFeatureVisibility(config.features || {});
    }
    function applyFeatureVisibility(features) {
        const enabled = key => features[key] !== false;
        const toggle = (selector, show) => {
            document.querySelectorAll(selector).forEach(element => {
                element.style.display = show ? "" : "none";
            });
        };
        toggle('[data-tab="image"]', enabled("images"));
        toggle('[data-tab="tts"]', enabled("tts"));
        toggle('[data-tab="stt"]', enabled("stt"));
        toggle('[data-tab="video"]', enabled("video"));
        toggle("#memory-btn", enabled("knowledge"));
        toggle("#usage-btn", enabled("usage"));
        toggle(".local-tools-group", enabled("localTools"));
        toggle("#voice-mode-btn", enabled("tts") && enabled("stt"));
    }
    function saveLocalToolSettings() {
        const settings = {
            enabled: localToolsEnabled.checked,
            url: localToolsUrl.value.trim()
        };
        localStorage.setItem("localToolSettings", JSON.stringify(settings));
    }
    function getLocalToolsBaseUrl() {
        const raw = localToolsUrl.value.trim();
        if (raw.startsWith("/") && !raw.startsWith("//")) {
            return raw.replace(/\/+$/, "");
        }
        let url;
        try {
            url = new URL(raw);
        } catch {
            throw new Error("请填写有效的局域网 HTTPS 地址");
        }
        if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
            throw new Error("局域网工具地址必须是无账号信息的 HTTPS 地址");
        }
        return url.href.replace(/\/+$/, "");
    }
    function loadSettings(settingsOverride) {
        const settings = settingsOverride || JSON.parse(localStorage.getItem("advancedSettings"));
        if (settings) {
            if (typeof settings.localToolsToken === "string" && settings.localToolsToken.trim()) {
                const token = settings.localToolsToken.trim();
                localToolsToken.value = token;
                try {
                    sessionStorage.setItem("localToolsControlToken", token);
                    localStorage.setItem("localToolsControlToken", token);
                } catch (error) {
                    console.warn("保存服务器控制令牌失败:", error);
                }
            }
            modelSelect.value = settings.model || "gpt-6-astra";
            if (!modelSelect.value) modelSelect.value = "gpt-6-astra";
            const savedPrompt = settings.customPrompt ?? "";
            customPrompt.value = savedPrompt;
            deepThought.checked = settings.deepThought || false;
            savedReasoningEffort = settings.reasoningEffort || "";
            autoSpeechEnabled.checked = settings.autoSpeechEnabled ?? true;
            webSearchEnabled.checked = settings.webSearchEnabled || false;
            deepResearchEnabled.checked = settings.deepResearch || false;
            coderMode.checked = settings.coderMode || false;
            mathMode.checked = settings.mathMode || false;
            jsonMode.checked = settings.jsonMode || false;
            toolChoice.value = settings.toolChoice || "auto";
        } else {
            modelSelect.value = "gpt-6-astra";
            customPrompt.value = "";
            deepThought.checked = false;
            reasoningEffort.value = "";
            autoSpeechEnabled.checked = true;
            webSearchEnabled.checked = false;
            deepResearchEnabled.checked = false;
            coderMode.checked = false;
            mathMode.checked = false;
            jsonMode.checked = false;
            toolChoice.value = "auto";
        }
        updateDeepThoughtState();
        syncCustomSelect(modelSelect);
        syncCustomSelect(reasoningEffort);
        syncCustomSelect(toolChoice);
    }
    function readThemeMode() {
        try {
            const saved = localStorage.getItem("lux-theme");
            return THEME_MODES.includes(saved) ? saved : "auto";
        } catch {
            return "auto";
        }
    }
    function prefersDark() {
        return !!(darkMediaQuery && darkMediaQuery.matches);
    }
    function applyTheme(mode, persist = true) {
        themeMode = THEME_MODES.includes(mode) ? mode : "auto";
        const isDark = themeMode === "dark" || themeMode === "auto" && prefersDark();
        document.documentElement.dataset.theme = isDark ? "dark" : "light";
        if (themeColorMeta) themeColorMeta.setAttribute("content", isDark ? "#0c0c0c" : "#f1f1ee");
        if (themeBtn) {
            themeBtn.textContent = `主题：${THEME_LABELS[themeMode]}`;
            themeBtn.title = "点击切换：跟随系统 / 深色 / 浅色";
        }
        if (persist) {
            try {
                localStorage.setItem("lux-theme", themeMode);
            } catch (error) {
                console.warn("保存主题设置失败:", error);
            }
        }
    }
    function cycleTheme() {
        const nextIndex = (THEME_MODES.indexOf(themeMode) + 1) % THEME_MODES.length;
        applyTheme(THEME_MODES[nextIndex]);
        showToast(`主题已切换为${THEME_LABELS[themeMode]}`, "info");
    }
    function exportCurrentConversation() {
        const conversation = conversations[currentConversationId];
        const messages = conversation?.messages;
        if (!conversation || !Array.isArray(messages) || messages.length === 0) {
            showToast("当前对话还没有内容可以导出", "info");
            return;
        }
        window.LuxExport.download(conversation, messagePlainText);
        showToast(`已导出 ${messages.length} 条消息`, "success");
    }
    function createNewConversation() {
        const newId = `conv_${Date.now()}`;
        const newName = `新对话 ${Object.keys(conversations).length + 1}`;
        conversations[newId] = {
            id: newId,
            name: newName,
            messages: [],
            starterVersion: starterVersion,
            updatedAt: Date.now()
        };
        currentConversationId = newId;
        saveConversations();
        loadConversation(newId);
        renderConversationList();
        if (window.innerWidth < 768) {
            closeSidebar();
        }
    }
    function loadConversation(id) {
        if (!conversations[id]) return;
        stopActiveSpeech();
        currentConversationId = id;
        const conversation = conversations[id];
        chatHistory.replaceChildren();
        chatHistory.scrollTop = 0;
        if (conversation.messages.length === 0) {
            if (conversation.starterVersion !== starterVersion) {
                delete conversation.starterSuggestions;
                conversation.starterVersion = starterVersion;
                saveConversations();
            }
            chatHistory.appendChild(chatEmptyState);
            renderConversationStarters(conversation.starterSuggestions);
            if (!Array.isArray(conversation.starterSuggestions)) {
                void generateConversationStarters(id);
            }
        }
        conversation.messages.forEach((msg, index) => addMessage(msg.role, msg.content, msg.usage, msg.reasoning, msg.sources, msg.tools, index));
        renderConversationList();
        if (window.innerWidth < 768) {
            closeSidebar();
        }
    }
    function renameConversation(id) {
        if (!conversations[id]) return;
        renameTargetId = id;
        renameInput.value = conversations[id].name || "";
        renameDialog.showModal();
        renameInput.focus();
        renameInput.select();
    }
    function deleteConversation(id) {
        if (!conversations[id]) return;
        deleteTargetId = id;
        deleteDialogMessage.textContent = `确定要删除对话「${conversations[id].name}」吗？此操作不可撤销。`;
        deleteDialog.showModal();
    }
    function confirmRenameConversation() {
        if (!renameTargetId || !conversations[renameTargetId]) return;
        const newName = renameInput.value.trim();
        if (newName) {
            conversations[renameTargetId].name = newName;
            touchConversation(renameTargetId);
            saveConversations();
            renderConversationList();
        }
        renameTargetId = null;
    }
    function confirmDeleteConversation() {
        if (!deleteTargetId || !conversations[deleteTargetId]) return;
        const id = deleteTargetId;
        deleteTargetId = null;
        delete conversations[id];
        saveConversations();
        if (currentConversationId === id) {
            const remainingIds = Object.keys(conversations);
            if (remainingIds.length > 0) {
                const latestId = remainingIds.reduce((a, b) => (conversations[a].updatedAt || 0) >= (conversations[b].updatedAt || 0) ? a : b);
                loadConversation(latestId);
            } else {
                createNewConversation();
            }
        }
        renderConversationList();
        void deleteCloudConversation(id);
    }
    function formatConversationTime(timestamp) {
        if (!timestamp) return "";
        const diff = Date.now() - timestamp;
        const minute = 60000;
        const hour = 3600000;
        const day = 86400000;
        if (diff < minute) return "刚刚";
        if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
        if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
        if (diff < 2 * day) return "昨天";
        if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
        const date = new Date(timestamp);
        return `${date.getMonth() + 1}月${date.getDate()}日`;
    }
    function renderConversationList() {
        conversationList.innerHTML = "";
        const query = (conversationSearch?.value || "").trim().toLowerCase();
        const conversationEntries = Object.values(conversations).filter(conv => {
            if (!query) return true;
            return (conv.name || "").toLowerCase().includes(query) || (conv.messages || []).some(msg => {
                const text = typeof msg.content === "string" ? msg.content : Array.isArray(msg.content) ? msg.content.map(p => p?.text || "").join(" ") : "";
                return text.toLowerCase().includes(query);
            });
        }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        conversationCount.textContent = String(conversationEntries.length).padStart(2, "0");
        conversationEntries.forEach(conv => {
            const item = document.createElement("div");
            item.classList.add("conversation-item");
            item.dataset.id = conv.id;
            if (conv.id === currentConversationId) {
                item.classList.add("active");
            }
            const mainDiv = document.createElement("div");
            mainDiv.classList.add("conversation-item-main");
            const nameSpan = document.createElement("span");
            nameSpan.textContent = conv.name || "新对话";
            const timeSmall = document.createElement("small");
            timeSmall.classList.add("conversation-item-time");
            timeSmall.textContent = formatConversationTime(conv.updatedAt);
            mainDiv.appendChild(nameSpan);
            mainDiv.appendChild(timeSmall);
            mainDiv.addEventListener("click", () => {
                loadConversation(conv.id);
            });
            const actionsDiv = document.createElement("div");
            actionsDiv.classList.add("conversation-item-actions");
            const renameBtn = document.createElement("button");
            renameBtn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
            renameBtn.title = "重命名";
            renameBtn.classList.add("rename-btn");
            renameBtn.addEventListener("click", e => {
                e.stopPropagation();
                renameConversation(conv.id);
            });
            const deleteBtn = document.createElement("button");
            deleteBtn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';
            deleteBtn.title = "删除";
            deleteBtn.classList.add("delete-btn");
            deleteBtn.addEventListener("click", e => {
                e.stopPropagation();
                deleteConversation(conv.id);
            });
            actionsDiv.appendChild(renameBtn);
            actionsDiv.appendChild(deleteBtn);
            item.appendChild(mainDiv);
            item.appendChild(actionsDiv);
            conversationList.appendChild(item);
        });
    }
    function renderConversationStarters(suggestions) {
        starterList.replaceChildren();
        if (!Array.isArray(suggestions) || suggestions.length === 0) {
            const loading = document.createElement("p");
            loading.className = "starter-loading";
            loading.setAttribute("role", "status");
            loading.textContent = "让我想想……";
            starterList.appendChild(loading);
            return;
        }
        suggestions.slice(0, 2).forEach(suggestion => {
            const button = document.createElement("button");
            const label = document.createElement("span");
            button.type = "button";
            button.dataset.prompt = suggestion.prompt;
            label.textContent = suggestion.label;
            button.appendChild(label);
            starterList.appendChild(button);
        });
    }
    async function generateConversationStarters(conversationId) {
        const conversation = conversations[conversationId];
        if (!conversation || conversation.messages.length > 0 || starterRequests.has(conversationId)) return;
        starterRequests.add(conversationId);
        const recentTopics = Object.values(conversations).filter(item => item.id !== conversationId && item.messages?.length && item.name?.trim().length >= 4 && !item.name.startsWith("新对话")).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6).map(item => item.name.slice(0, 48));
        const interests = await loadInterestTopics();
        const controller = new AbortController;
        const timeoutId = window.setTimeout(() => controller.abort(), 3e4);
        try {
            const response = await fetch("/api/quick-text", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                signal: controller.signal,
                body: JSON.stringify({
                    task: "starters",
                    recentTopics: recentTopics,
                    interests: interests
                })
            });
            const responseBody = await response.json();
            if (!response.ok) {
                throw new Error(responseBody.error?.message || responseBody.message || `HTTP ${response.status}`);
            }
            const content = responseBody.content;
            const suggestions = parseConversationStarters(content);
            if (!suggestions?.length) throw new Error("模型没有返回有效的开场建议");
            if (!conversations[conversationId] || conversations[conversationId].messages.length > 0) return;
            conversations[conversationId].starterSuggestions = suggestions;
            delete conversations[conversationId].starterPreview;
            conversations[conversationId].starterVersion = starterVersion;
            saveConversations();
            if (currentConversationId === conversationId && !promptInput.value.trim()) {
                renderConversationStarters(suggestions);
            }
        } catch (error) {
            console.warn("生成新对话开场失败:", error);
            if (currentConversationId === conversationId && conversations[conversationId] && conversations[conversationId].messages.length === 0 && !conversations[conversationId].starterSuggestions) {
                renderConversationStarters(fallbackStarters);
            }
        } finally {
            window.clearTimeout(timeoutId);
            starterRequests.delete(conversationId);
        }
    }
    async function loadInterestTopics() {
        try {
            const response = await fetch("/api/knowledge", {
                cache: "no-store"
            });
            if (!response.ok) return [];
            const items = await response.json();
            return (Array.isArray(items) ? items : []).map(item => item?.title).filter(title => typeof title === "string" && title.trim()).map(title => title.trim().slice(0, 40)).slice(0, 10);
        } catch {
            return [];
        }
    }
    function parseConversationStarters(content) {
        if (typeof content !== "string") return null;
        const start = content.indexOf("[");
        const end = content.lastIndexOf("]");
        if (start < 0 || end <= start) return null;
        try {
            const parsed = JSON.parse(content.slice(start, end + 1));
            if (!Array.isArray(parsed)) return null;
            const suggestions = parsed.map(item => ({
                label: typeof item?.label === "string" ? item.label.trim() : "",
                prompt: typeof item?.prompt === "string" ? item.prompt.trim() : ""
            })).filter(item => item.label.length > 0 && item.label.length <= 28 && item.prompt.length >= 4 && item.prompt.length <= 240);
            const seenIntents = new Set;
            const uniqueSuggestions = suggestions.filter(item => {
                const intent = getConversationStarterIntent(item);
                if (seenIntents.has(intent)) return false;
                seenIntents.add(intent);
                return true;
            });
            return uniqueSuggestions.length > 0 ? uniqueSuggestions.slice(0, 2) : null;
        } catch {
            return null;
        }
    }
    function getConversationStarterIntent(suggestion) {
        const text = `${suggestion.label} ${suggestion.prompt}`;
        if (/(比较|选择|方案|利弊|取舍)/.test(text)) return "compare";
        if (/(角度|观点|视角|看法)/.test(text)) return "perspective";
        if (/(整理|梳理|理清|思路|头绪)/.test(text)) return "organize";
        if (/(计划|安排|下一步|先后)/.test(text)) return "plan";
        if (/(解释|弄明白|原理|原因|问题)/.test(text)) return "explain";
        if (/(想法|展开|推进|话题)/.test(text)) return "develop";
        return `other:${suggestion.label.toLowerCase()}`;
    }
    function saveConversations() {
        localStorage.setItem("conversations", JSON.stringify(conversations));
        localStorage.setItem("currentConversationId", currentConversationId);
        schedulePushConversations();
    }
    function touchConversation(id) {
        const conversation = conversations[id];
        if (!conversation) return;
        conversation.updatedAt = Math.max(Date.now(), (Number(conversation.updatedAt) || 0) + 1);
    }
    function loadConversations() {
        const raw = localStorage.getItem("conversations");
        try {
            const parsed = raw ? JSON.parse(raw) : null;
            conversations = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        } catch (error) {
            console.warn("本地对话数据损坏，已备份后重置:", error);
            try {
                if (raw) localStorage.setItem(`conversations_corrupt_${Date.now()}`, raw);
            } catch {}
            conversations = {};
        }
        Object.keys(conversations).forEach(id => {
            const conv = conversations[id];
            if (!conv || typeof conv !== "object") {
                delete conversations[id];
                return;
            }
            if (typeof conv.id !== "string") conv.id = id;
            if (!Array.isArray(conv.messages)) conv.messages = [];
            if (typeof conv.updatedAt !== "number") {
                const match = /^conv_(\d+)$/.exec(conv.id || "");
                conv.updatedAt = match ? Number(match[1]) : 0;
            }
        });
        currentConversationId = localStorage.getItem("currentConversationId");
        if (currentConversationId && !conversations[currentConversationId]) currentConversationId = null;
    }
    function openSidebar() {
        sidebar.classList.add("open");
        mainContent.classList.add("sidebar-open");
    }
    function closeSidebar() {
        sidebar.classList.remove("open");
        mainContent.classList.remove("sidebar-open");
    }
    function toggleSidebar() {
        sidebar.classList.toggle("open");
        mainContent.classList.toggle("sidebar-open");
    }
    function updateDeepThoughtState() {
        syncSearchReasoningConflict();
        saveSettings();
    }
    function closeAdvancedSettings() {
        advancedSettings.classList.remove("active");
        settingsBtn.setAttribute("aria-expanded", "false");
    }
    function setupCustomSelects() {
        document.querySelectorAll(".select-control").forEach(control => {
            const select = control.querySelector("select");
            const trigger = document.createElement("button");
            const menu = document.createElement("div");
            const label = select.labels?.[0]?.textContent.trim() || select.id;
            trigger.type = "button";
            trigger.id = `${select.id}-trigger`;
            trigger.className = "select-trigger";
            trigger.setAttribute("aria-label", label);
            trigger.setAttribute("aria-haspopup", "listbox");
            trigger.setAttribute("aria-expanded", "false");
            trigger.setAttribute("aria-controls", `${select.id}-options`);
            trigger.disabled = select.disabled;
            menu.id = `${select.id}-options`;
            menu.className = "select-menu";
            menu.hidden = true;
            menu.setAttribute("role", "listbox");
            menu.setAttribute("aria-label", label);
            Array.from(select.options).forEach(option => {
                const item = document.createElement("button");
                item.type = "button";
                item.className = "select-option";
                item.setAttribute("role", "option");
                item.dataset.value = option.value;
                item.textContent = option.textContent;
                item.addEventListener("click", () => {
                    select.value = option.value;
                    select.dispatchEvent(new Event("change", {
                        bubbles: true
                    }));
                    closeMenu();
                    trigger.focus();
                });
                menu.appendChild(item);
            });
            function syncSelection() {
                const selectedOption = select.options[select.selectedIndex];
                trigger.textContent = selectedOption?.textContent || "选择";
                menu.querySelectorAll(".select-option").forEach(item => {
                    const selected = item.dataset.value === select.value;
                    item.setAttribute("aria-selected", String(selected));
                });
            }
            function closeMenu() {
                menu.hidden = true;
                trigger.setAttribute("aria-expanded", "false");
                control.classList.remove("open");
            }
            trigger.addEventListener("click", () => {
                const shouldOpen = menu.hidden;
                document.querySelectorAll(".select-control.open").forEach(openControl => {
                    openControl.classList.remove("open");
                    openControl.querySelector(".select-menu").hidden = true;
                    openControl.querySelector(".select-trigger").setAttribute("aria-expanded", "false");
                });
                menu.hidden = !shouldOpen;
                trigger.setAttribute("aria-expanded", String(shouldOpen));
                control.classList.toggle("open", shouldOpen);
                if (shouldOpen) {
                    menu.querySelector('[aria-selected="true"]')?.focus();
                }
            });
            menu.addEventListener("keydown", event => {
                const items = Array.from(menu.querySelectorAll(".select-option"));
                const currentIndex = items.indexOf(document.activeElement);
                if (event.key === "Escape") {
                    closeMenu();
                    trigger.focus();
                } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const direction = event.key === "ArrowDown" ? 1 : -1;
                    items[(currentIndex + direction + items.length) % items.length]?.focus();
                }
            });
            select.addEventListener("change", syncSelection);
            select.hidden = true;
            select.setAttribute("aria-hidden", "true");
            control.append(trigger, menu);
            syncSelection();
        });
        document.addEventListener("click", event => {
            document.querySelectorAll(".select-control.open").forEach(control => {
                if (control.contains(event.target)) return;
                control.classList.remove("open");
                control.querySelector(".select-menu").hidden = true;
                control.querySelector(".select-trigger").setAttribute("aria-expanded", "false");
            });
        });
    }
    function setupEventListeners() {
        setupCustomSelects();
        sidebarToggleBtn.addEventListener("click", toggleSidebar);
        const toolsHeadingEl = document.getElementById("tools-heading");
        const sidebarToolsEl = document.getElementById("sidebar-tools");
        const conversationHeadingEl = document.getElementById("conversation-heading");
        const setToolsOpen = open => {
            if (!toolsHeadingEl || !sidebarToolsEl) return;
            sidebarToolsEl.hidden = !open;
            toolsHeadingEl.setAttribute("aria-expanded", String(open));
        };
        const setConversationsCollapsed = collapsed => {
            if (!conversationHeadingEl || !sidebar) return;
            sidebar.classList.toggle("conversations-collapsed", collapsed);
            conversationHeadingEl.setAttribute("aria-expanded", String(!collapsed));
        };
        if (toolsHeadingEl && sidebarToolsEl) {
            const toggleTools = () => {
                const open = sidebarToolsEl.hidden;
                setToolsOpen(open);
                if (open) setConversationsCollapsed(true);
            };
            toolsHeadingEl.addEventListener("click", toggleTools);
            toolsHeadingEl.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleTools();
                }
            });
        }
        if (conversationHeadingEl && sidebar) {
            const toggleConversations = () => {
                const collapsed = !sidebar.classList.contains("conversations-collapsed");
                setConversationsCollapsed(collapsed);
                if (!collapsed) setToolsOpen(false);
            };
            conversationHeadingEl.addEventListener("click", toggleConversations);
            conversationHeadingEl.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleConversations();
                }
            });
        }
        document.querySelectorAll("#sidebar-tools button").forEach(button => {
            button.addEventListener("click", () => {
                if (window.matchMedia("(max-width: 767px)").matches) closeSidebar();
            });
        });
        if (exportChatBtn) exportChatBtn.addEventListener("click", exportCurrentConversation);
        if (themeBtn) themeBtn.addEventListener("click", cycleTheme);
        videoImageBtn.addEventListener("click", () => videoImageInput.click());
        videoImageInput.addEventListener("change", () => {
            videoImageName.textContent = videoImageInput.files?.[0]?.name || "尚未选择";
        });
        attachImageBtn.addEventListener("click", () => chatImageInput.click());
        if (window.LuxCamera) {
            window.LuxCamera.init({
                max: 3,
                count: () => pendingImageFiles.length,
                add: file => {
                    pendingImageFiles.push(file);
                    renderChatImagePreviews();
                },
                toast: showToast
            });
        }
        refreshStartersBtn.addEventListener("click", () => regenerateStarters(currentConversationId));
        chatImageInput.addEventListener("change", () => {
            const selectedFiles = Array.from(chatImageInput.files || []);
            if (selectedFiles.length > 3) showToast("每次最多添加3张图片", "error");
            pendingImageFiles = selectedFiles.slice(0, 3);
            renderChatImagePreviews();
        });
        if (attachFileBtn && chatFileInput) {
            attachFileBtn.addEventListener("click", () => chatFileInput.click());
            chatFileInput.addEventListener("change", () => {
                const selectedFiles = Array.from(chatFileInput.files || []);
                chatFileInput.value = "";
                void addChatFiles(selectedFiles);
            });
        }
        if (voiceInputBtn) voiceInputBtn.addEventListener("click", toggleHomeVoiceInput);
        if (voiceModeBtn) voiceModeBtn.addEventListener("click", toggleVoiceMode);
        promptInput.addEventListener("input", autoGrowPromptInput);
        promptInput.addEventListener("keydown", event => {
            if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
            if (window.matchMedia("(pointer: coarse)").matches) return;
            event.preventDefault();
            void handleChatSubmit(null);
        });
        document.addEventListener("click", e => {
            if (window.innerWidth < 768 && sidebar.classList.contains("open")) {
                if (!sidebar.contains(e.target) && !sidebarToggleBtn.contains(e.target)) {
                    closeSidebar();
                }
            }
        });
        settingsBtn.addEventListener("click", () => {
            const isOpen = advancedSettings.classList.toggle("active");
            settingsBtn.setAttribute("aria-expanded", String(isOpen));
        });
        settingsCloseBtn.addEventListener("click", closeAdvancedSettings);
        document.addEventListener("click", event => {
            if (advancedSettings.classList.contains("active") && !advancedSettings.contains(event.target) && !settingsBtn.contains(event.target)) {
                closeAdvancedSettings();
            }
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && advancedSettings.classList.contains("active")) {
                closeAdvancedSettings();
                settingsBtn.focus();
            }
        });
        deepResearchEnabled.addEventListener("change", () => {
            if (deepResearchEnabled.checked && !webSearchEnabled.checked) webSearchEnabled.checked = true;
        });
        const settingsInputs = [ customPrompt, deepThought, reasoningEffort, autoSpeechEnabled, webSearchEnabled, deepResearchEnabled, coderMode, mathMode, jsonMode, toolChoice ];
        settingsInputs.forEach(input => {
            input.addEventListener("change", saveSettings);
        });
        localToolsEnabled.addEventListener("change", saveLocalToolSettings);
        localToolsUrl.addEventListener("change", saveLocalToolSettings);
        localToolsToken.addEventListener("input", () => {
            const token = localToolsToken.value.trim();
            sessionStorage.setItem("localToolsControlToken", token);
            try {
                if (token) localStorage.setItem("localToolsControlToken", token);
                else localStorage.removeItem("localToolsControlToken");
            } catch (error) {
                console.warn("保存服务器控制令牌失败:", error);
            }
        });
        localToolsToken.addEventListener("change", () => {
            if (localToolsToken.value.trim()) saveSettings();
        });
        localToolsTestBtn.addEventListener("click", testLocalToolConnection);
        modelSelect.addEventListener("change", () => {
            const currentConversation = currentConversationId ? conversations[currentConversationId] : null;
            const hasImageHistory = !!currentConversation && currentConversation.messages.some(message => Array.isArray(message.content) && message.content.some(part => part && part.type === "image_url"));
            if (!isVisionModel(modelSelect.value) && hasImageHistory) {
                showToast("Qwen3 等文本模型只能在新对话中使用。已为你创建一个新对话。", "info");
                createNewConversation();
            }
            updateModelCapabilities();
            saveSettings();
        });
        deepThought.addEventListener("change", updateDeepThoughtState);
        webSearchEnabled.addEventListener("change", syncSearchReasoningConflict);
        tabs.forEach(tab => {
            tab.addEventListener("click", () => {
                tabs.forEach(t => t.classList.remove("active"));
                tabs.forEach(t => t.setAttribute("aria-selected", "false"));
                tab.classList.add("active");
                tab.setAttribute("aria-selected", "true");
                const tabName = tab.getAttribute("data-tab");
                workspaceTitle.textContent = tab.textContent.trim();
                tabContents.forEach(content => {
                    content.id === `${tabName}-content` ? content.classList.add("active") : content.classList.remove("active");
                });
                if (tabName !== "chat" && advancedSettings.classList.contains("active")) {
                    advancedSettings.classList.remove("active");
                    settingsBtn.setAttribute("aria-expanded", "false");
                }
                if (window.innerWidth < 768) closeSidebar();
            });
        });
        chatEmptyState.addEventListener("click", event => {
            const starter = event.target.closest("[data-prompt]");
            if (!starter) return;
            promptInput.value = starter.dataset.prompt;
            promptInput.focus();
        });
        chatForm.addEventListener("submit", handleChatSubmit);
        newChatBtn.addEventListener("click", createNewConversation);
        renameForm.addEventListener("submit", confirmRenameConversation);
        renameCancelBtn.addEventListener("click", () => renameDialog.close());
        renameDialog.addEventListener("click", event => {
            if (event.target === renameDialog) renameDialog.close();
        });
        deleteForm.addEventListener("submit", confirmDeleteConversation);
        deleteCancelBtn.addEventListener("click", () => deleteDialog.close());
        deleteDialog.addEventListener("click", event => {
            if (event.target === deleteDialog) deleteDialog.close();
        });
        clearMemoryBtn?.addEventListener("click", () => {
            if (currentConversationId && conversations[currentConversationId]) {
                if (confirm("确定要清除当前对话的所有记忆吗?")) {
                    conversations[currentConversationId].messages = [];
                    delete conversations[currentConversationId].starterSuggestions;
                    conversations[currentConversationId].starterVersion = starterVersion;
                    touchConversation(currentConversationId);
                    saveConversations();
                    loadConversation(currentConversationId);
                    showToast("当前对话记忆已清除", "success");
                }
            }
        });
        if (generateImageBtn) generateImageBtn.addEventListener("click", handleImageGeneration);
        closeImagePreviewBtn.addEventListener("click", () => imagePreviewDialog.close());
        imagePreviewDialog.addEventListener("click", event => {
            if (event.target === imagePreviewDialog) imagePreviewDialog.close();
        });
        if (generateAudioBtn) generateAudioBtn.addEventListener("click", handleAudioGeneration);
        if (startRecordBtn) startRecordBtn.addEventListener("click", startRecording);
        if (stopRecordBtn) stopRecordBtn.addEventListener("click", stopRecording);
        if (generateVideoBtn) generateVideoBtn.addEventListener("click", handleVideoGeneration);
        if (conversationSearch) {
            conversationSearch.addEventListener("input", () => renderConversationList());
        }
        submitBtn.addEventListener("click", event => {
            if (submitBtn.dataset.mode === "stop") {
                event.preventDefault();
                chatAbortRequested = true;
                streamAbortController?.abort();
            }
        });
        if (authTogglePwd) {
            authTogglePwd.addEventListener("click", () => {
                const type = authLoginPassword.type === "password" ? "text" : "password";
                authLoginPassword.type = type;
                authTogglePwd.textContent = type === "password" ? "👁" : "🙈";
            });
        }
        scrollBottomBtn.addEventListener("click", () => {
            chatHistory.scrollTop = chatHistory.scrollHeight;
            scrollBottomBtn.hidden = true;
        });
        chatHistory.addEventListener("scroll", updateScrollBottomBtn);
    }
    async function handleChatSubmit(e, promptOverride, options = {}) {
        if (e) e.preventDefault();
        const replayUserContent = options && Object.prototype.hasOwnProperty.call(options, "replayUserContent") ? options.replayUserContent : null;
        const isReplay = replayUserContent !== null;
        if (!currentConversationId || !conversations[currentConversationId]) {
            createNewConversation();
        }
        if (isChatSubmitting) {
            showToast("上一条回复还在生成中，请先等待或点击停止", "info");
            return;
        }
        const prompt = (promptOverride ?? promptInput.value).trim();
        const imageFiles = [ ...pendingImageFiles ];
        const fileAttachments = pendingFileAttachments.filter(item => !item.error && item.text);
        if (pendingFileAttachments.some(item => item.loading)) {
            showToast("文件还在解析中，请稍候再发送", "info");
            return;
        }
        if (!prompt && imageFiles.length === 0 && fileAttachments.length === 0 && !isReplay) {
            showToast("请输入内容", "error");
            return;
        }
        if (imageFiles.length > 0 && !isVisionModel(modelSelect.value)) {
            showToast("当前模型不支持图片。请选择 claude-opus-5 或 grok-4.7 再发送图片。", "error");
            return;
        }
        isChatSubmitting = true;
        chatAbortRequested = false;
        const submittedConversationId = currentConversationId;
        stopActiveSpeech();
        const initialStatus = imageFiles.length > 0 ? "正在识别图片" : deepThought.checked ? "正在深入思考" : "正在准备请求";
        const statusMessage = addChatStatus(initialStatus);
        toggleSubmitButton(true, initialStatus);
        const runStartedAt = Date.now();
        const currentMessages = conversations[submittedConversationId]?.messages || [];
        if (!conversations[submittedConversationId]) {
            conversations[submittedConversationId] = {
                id: submittedConversationId,
                name: "新对话",
                messages: []
            };
        }
        let toolRuns = [];
        let liveMessage = null;
        let partialContent = "";
        let partialReasoning = "";
        let searchResults = [];
        let usage = null;
        activeRunStatus = {
            label: initialStatus,
            detail: imageFiles.length > 0 ? `${imageFiles.length} 张图片` : ""
        };
        updateChatStatus(statusMessage, activeRunStatus.label, activeRunStatus.detail);
        const setStatus = (label, detail = "") => {
            activeRunStatus = label ? {
                label: label,
                detail: detail
            } : null;
            updateChatStatus(statusMessage, label, detail);
            if (liveMessage) setLiveStatus(liveMessage, label, detail);
        };
        clearRunStatusTimer();
        runStatusTimer = setInterval(() => {
            if (!statusMessage.isConnected || !activeRunStatus) return;
            const seconds = Math.round((Date.now() - runStartedAt) / 1000);
            if (seconds < 2) return;
            const detail = activeRunStatus.detail ? `${activeRunStatus.detail} · 已用 ${seconds} 秒` : `已用 ${seconds} 秒`;
            const labelEl = statusMessage.querySelector(".status-label");
            const detailEl = statusMessage.querySelector(".status-detail");
            if (labelEl && labelEl.textContent !== activeRunStatus.label) labelEl.textContent = activeRunStatus.label;
            if (detailEl) detailEl.textContent = ` · ${detail}`;
            if (liveMessage) setLiveStatus(liveMessage, activeRunStatus.label, activeRunStatus.detail);
        }, 1000);
        try {
            const attachmentText = buildFileAttachmentText(fileAttachments);
            const promptWithFiles = attachmentText ? [ prompt, attachmentText ].filter(Boolean).join("\n\n") : prompt;
            let userContent = promptWithFiles;
            if (isReplay) {
                userContent = replayUserContent;
            } else if (imageFiles.length > 0) {
                const imageUrls = await Promise.all(imageFiles.map(prepareChatImage));
                userContent = [ ...promptWithFiles ? [ {
                    type: "text",
                    text: promptWithFiles
                } ] : [], ...imageUrls.map(url => ({
                    type: "image_url",
                    image_url: {
                        url: url
                    }
                })) ];
                pendingImageFiles = [];
                chatImageInput.value = "";
                renderChatImagePreviews();
            }
            if (fileAttachments.length > 0) {
                pendingFileAttachments = [];
                chatFileInput.value = "";
                renderChatFileAttachments();
            }
            if (!isReplay) {
                addMessage("user", userContent, null, "", null, null, currentMessages.length);
            }
            chatHistory.appendChild(statusMessage);
            if (!isReplay) promptInput.value = "";
            autoGrowPromptInput();
            if (!isReplay) {
                currentMessages.push({
                    role: "user",
                    content: userContent
                });
                touchConversation(submittedConversationId);
                saveConversations();
                renderConversationList();
            }
            const promptConfig = clientConfig?.prompts || {};
            const features = clientConfig?.features || {};
            const featureOn = key => features[key] !== false;
            lastUserText = Array.isArray(userContent)
                ? userContent.filter(item => item && item.type === "text").map(item => item.text).join(" ")
                : (typeof userContent === "string" ? userContent : "");
            const nowText = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
            let systemInstructions = [
                promptConfig.base,
                featureOn("knowledge") ? promptConfig.knowledge : "",
                featureOn("localTools") ? promptConfig.serverBase : "",
                featureOn("localTools") && localToolsEnabled.checked ? (getControlToken() ? promptConfig.serverEnabled : promptConfig.serverNoToken) : "",
                coderMode.checked ? promptConfig.coder : "",
                mathMode.checked ? promptConfig.math : "",
                featureOn("webSearch") && webSearchEnabled.checked ? promptConfig.webSearch : "",
                deepResearchEnabled.checked ? "深度研究模式已开启。遇到需要查证的问题：先把问题拆成 2-4 个子问题；用 web_search 从不同角度检索，共 3-6 次，不要只搜一次就下结论；对关键来源用 read_webpage 读正文核对；最后输出结构化报告：先给结论，再列要点与数据，有争议就写清不同说法，末尾列出用到的来源链接。信息不足时明确说明，不要编造。" : "",
                voiceMode.active ? "当前是语音通话模式：用口语回答，1-3 句话，先给结论，不要列表、表格和代码块；需要查资料先用工具，再用一两句话播报结果。" : "",
                clientConfig?.cloudflare?.enabled ? promptConfig.cloudflare : "",
                clientConfig?.mail?.enabled ? promptConfig.mail : "",
                clientConfig?.github?.enabled ? promptConfig.github : "",
                featureOn("reminders") || featureOn("todos") ? promptConfig.planner?.replaceAll("{{NOW}}", "见最后一条用户消息末尾的【当前时间】") : "",
                promptConfig.utility || ""
            ].filter(Boolean).join("\n\n");
            if (localToolsEnabled.checked && promptConfig.operationNote) {
                systemInstructions += "\n\n" + promptConfig.operationNote;
            }
            const requestMessages = sanitizeMessagesForModel(systemInstructions ? [ {
                role: "system",
                content: systemInstructions
            }, ...annotateToolHistory(currentMessages) ] : [ ...annotateToolHistory(currentMessages) ]);
            // 当前时间放在最后一条用户消息里，系统提示保持逐字节稳定，命中 DeepSeek 前缀缓存
            const lastUserForTime = [...requestMessages].reverse().find(message => message && message.role === "user");
            if (lastUserForTime) {
                const timeNote = `\n\n【当前时间】${nowText}（北京时间）`;
                if (typeof lastUserForTime.content === "string") lastUserForTime.content += timeNote;
                else if (Array.isArray(lastUserForTime.content)) lastUserForTime.content.push({type: "text", text: timeNote});
            }
                        const knowledgeTools = featureOn("knowledge") ? window.LuxToolDefs.knowledge : [];
                        const searchTools = featureOn("webSearch") && (webSearchEnabled.checked || deepResearchEnabled.checked) ? window.LuxToolDefs.search : [];
                        const localTargetParam = {type: "string", enum: ["pc", "server"], description: "必须明确指定。用户说「服务器」「小主机」「armbian」「NAS」时填 'server'；说「电脑」「本机」「这台」或没提机器时填 'pc'。提到服务器时绝不能省略，省略会打到电脑上。"};
                        const localTools = featureOn("localTools") && localToolsEnabled.checked ? [
                {
                    type: "function",
                    function: {
                        name: "list_server_files",
                        description: "List files and folders in the shared folder on the user's computer (the local bridge reports its exact path). For any path outside the shared folder use run_server_command.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                path: {type: "string", description: "Directory to list: relative to the shared folder, or an absolute path (C:\\, D:\\Users, /mnt). Omit for the shared root."}
                            },
                            additionalProperties: false
                        }
                    }
                },
                {
                    type: "function",
                    function: {
                        name: "search_server_files",
                        description: "Full-text search inside the shared folder only (fast, no confirmation). To search system logs, configs or anywhere else on the server, use run_server_command with grep/find.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                query: {type: "string", description: "Text to find in shared files."},
                                path: {type: "string", description: "Optional relative directory path."}
                            },
                            required: ["query"],
                            additionalProperties: false
                        }
                    }
                },
                {
                    type: "function",
                    function: {
                        name: "read_server_file",
                        description: "Read a text file inside the shared folder. For files outside it use run_server_command (cat, sed -n, head, tail).",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                path: {type: "string", description: "File path: relative to the shared folder, or an absolute path (C:\\Users\\...\\x.txt)."}
                            },
                            required: ["path"],
                            additionalProperties: false
                        }
                    }
                },
                ...(getControlToken() ? [{
                    type: "function",
                    function: {
                        name: "get_server_status",
                        description: "Read basic metrics of either machine (platform, uptime, memory, disk). Read-only; use run_server_command for anything deeper.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam
                            },
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "write_server_file",
                        description: "Create or replace a text file inside the shared folder; the user confirms the full path and content in a dialog. For paths outside the shared folder or system config files, use run_server_command (also confirmed).",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                path: {type: "string", description: "Relative text-file path inside the shared directory."},
                                content: {type: "string", description: "Complete replacement file contents, maximum 128 KB UTF-8."}
                            },
                            required: ["path", "content"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "delete_server_file",
                        description: "Delete a supported text file in the shared directory. The web app will require explicit user confirmation before deletion.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                path: {type: "string", description: "Relative text-file path inside the shared directory."}
                            },
                            required: ["path"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "run_server_command",
                        description: "Run any non-interactive shell command on the user's computer as the logged-in user (bash -lc on Linux, PowerShell on Windows). This is the general-purpose terminal: inspect files, search, read logs, check services/processes/ports/disk, and fix problems. Every command is shown to the user for approval, so keep it self-contained and non-interactive (use -y/--noconfirm or -Force deliberately) and explain your intent first. Default cwd is the user's home; timeout 120 seconds; up to 24000 characters per output stream are returned, longer output is truncated (narrow it with Select-Object -First / head / grep). Prefer read-only diagnostics first; state impact and rollback before destructive or irreversible commands.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                command: {type: "string", description: "Complete shell command to execute (PowerShell on Windows, bash on Linux)."},
                                cwd: {type: "string", description: "Optional absolute working directory."}
                            },
                            required: ["command"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "create_document",
                        description: "Generate a Word (.docx) or Excel (.xlsx) file into the shared folder on the user's server. Use this whenever the user asks for a document, report, table or spreadsheet file. The web app shows the user a confirmation dialog with the file name and content preview before generating. Content limits: docx up to 5000 paragraphs and 20 tables; xlsx up to 20 sheets with 5000 rows each.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                type: {type: "string", enum: ["docx", "xlsx"], description: "Document type."},
                                filename: {type: "string", description: "File name only, e.g. 工作报告.docx or 数据表.xlsx (no directories)."},
                                title: {type: "string", description: "Optional heading shown at the top of a docx file."},
                                paragraphs: {type: "array", items: {type: "string"}, description: "docx body paragraphs in order."},
                                tables: {type: "array", description: "docx tables; each table is an array of rows, each row an array of cell strings.", items: {type: "array", items: {type: "array", items: {type: "string"}}}},
                                sheets: {type: "array", description: "xlsx worksheets.", items: {type: "object", properties: {name: {type: "string"}, rows: {type: "array", items: {type: "array", items: {type: "string"}}}}, additionalProperties: false}}
                            },
                            required: ["type", "filename"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "download_server_file",
                        description: "Download a file from the shared folder to the user's current browser/device. Use after create_document or when the user asks to get/save a shared file locally.",
                        parameters: {
                            type: "object",
                            properties: {
                                target: localTargetParam,
                                path: {type: "string", description: "Relative file path inside the shared directory, e.g. 工作报告.docx."}
                            },
                            required: ["path"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "pc_desktop",
                        description: "Control the desktop of the user's Windows computer through the local bridge: info (screen size + active window), windows (list open windows with title, process, pid and position), screenshot (save a PNG into the shared folder for the user), focus (bring a window to front by title fragment), click (mouse click at x,y), move (move cursor), type (paste text into the focused window), key (send a SendKeys combo such as \"^s\" or \"{ENTER}\"), open (launch a program, file or URL). Every call is confirmed by the user in a dialog. Prefer run_server_command for anything a PowerShell command can do; use this only for real GUI actions, and state coordinates or the window title before acting.",
                        parameters: {
                            type: "object",
                            properties: {
                                action: {type: "string", enum: ["info", "windows", "screenshot", "focus", "click", "move", "type", "key", "open"], description: "Desktop action to perform."},
                                title: {type: "string", description: "Window title fragment for action=focus."},
                                x: {type: "integer", description: "Screen X coordinate for click/move."},
                                y: {type: "integer", description: "Screen Y coordinate for click/move."},
                                button: {type: "string", enum: ["left", "right", "middle"], description: "Mouse button for click, default left."},
                                double: {type: "boolean", description: "Double click when true."},
                                text: {type: "string", description: "Text to paste for action=type (supports Chinese)."},
                                keys: {type: "string", description: "SendKeys combo for action=key, e.g. ^s, %{F4}, {ENTER}."},
                                target: {type: "string", description: "Program, file path or URL for action=open."}
                            },
                            required: ["action"],
                            additionalProperties: false
                        }
                    }
                }, {
                    type: "function",
                    function: {
                        name: "wake_pc",
                        description: "Power on the user's Windows computer when it is off, without going through the bridge. The always-on Linux server sends the wake packet and waits for the PC to come online. Use this first whenever the user asks to turn the computer on or the local tools fail with 530 / connection errors. Do not poll get_server_status repeatedly before calling it. Returns status ready with PC_READY when the bridge port is up (the public tunnel may need ~30 more seconds; if tools still fail right after, wait briefly and retry once), or pending while it keeps booting — in that case tell the user to wait a minute or two.",
                        parameters: {
                            type: "object",
                            properties: {},
                            additionalProperties: false
                        }
                    }
                }] : [])
            ] : [];
                        const cloudflareTools = clientConfig?.cloudflare?.enabled ? window.LuxToolDefs.cloudflare : [];
                        const mailTools = clientConfig?.mail?.enabled ? window.LuxToolDefs.mail : [];
                        const githubTools = clientConfig?.github?.enabled ? window.LuxToolDefs.github : [];
                        const plannerTools = featureOn("reminders") || featureOn("todos") ? window.LuxToolDefs.planner : [];
                        const utilityTools = window.LuxToolDefs.utility;
            const availableTools = [...knowledgeTools, ...(searchTools || []), ...localTools, ...cloudflareTools, ...mailTools, ...githubTools, ...plannerTools, ...utilityTools];
            let toolCallsExecuted = 0;
            let knowledgeActionsExecuted = 0;
            let toolRounds = 0;
            let emptyRetries = 0;
            let assistantMessage = "";
            let reasoningText = "";
            let accumulatedReasoning = "";
            let accumulatedContent = "";
            while (true) {
                toolRounds += 1;
                partialContent = "";
                partialReasoning = "";
                if (chatAbortRequested) {
                    const abortError = new Error("已停止生成");
                    abortError.name = "AbortError";
                    throw abortError;
                }
                if (toolRounds > (deepResearchEnabled.checked ? 36 : 24)) throw new Error("工具调用次数过多，已停止本轮请求");
                const suppressReasoning = !!searchTools && CHAT_9527_MODELS.has(modelSelect.value);
                if (toolRounds > 1) {
                    setStatus("继续深入推理", `第 ${toolRounds} 轮 · 已收到 ${toolRuns.length} 个工具结果`);
                }
                let reasoningOptions;
                if (suppressReasoning) {
                    const efforts = modelReasoningEfforts[modelSelect.value];
                    const lowestEffort = efforts?.options.includes("none") ? "none" : efforts?.options[0] || "low";
                    reasoningOptions = efforts ? {
                        reasoning_effort: lowestEffort
                    } : {};
                } else {
                    reasoningOptions = buildReasoningOptions(modelSelect.value, deepThought.checked && !voiceMode.active);
                }
                const endpoint = getChatEndpoint(modelSelect.value);
                const isSiliconFlow = endpoint === "/api/chat";
                if (voiceMode.active) voiceSpeechBeginTurn();
                const acc = await streamChatCompletion(endpoint, {
                    model: modelSelect.value,
                    messages: requestMessages,
                    custom_prompt: customPrompt.value.trim(),
                    ...reasoningOptions,
                    ...voiceMode.active ? {max_tokens: 400} : {},
                    ...availableTools.length > 0 ? {
                        tools: availableTools,
                        tool_choice: toolChoice.value
                    } : {},
                    ...isSiliconFlow ? {
                        stream_options: {
                            include_usage: true
                        }
                    } : {},
                    ...jsonMode.checked ? {
                        response_format: {
                            type: "json_object"
                        }
                    } : {}
                }, (kind, text) => {
                    if (kind === "reasoning") {
                        partialReasoning = text;
                        setStatus(deepThought.checked && !suppressReasoning ? "正在深入思考" : "正在推演思路", `已推演 ${text.length} 字`);
                    } else {
                        partialContent = text;
                        if (voiceMode.active) voiceSpeechFeed(text);
                        setStatus("正在组织回答", `已写 ${text.length} 字`);
                    }
                    liveMessage = updateLiveMessage(liveMessage, kind, text, statusMessage);
                }, (retryAttempt) => {
                    setStatus("重新连接模型", `第 ${retryAttempt} 次重试`);
                });
                usage = acc.usage || usage;
                if (acc.usage) reportUsage(acc.usage);
                const toolCalls = acc.toolCalls.filter(Boolean);
                if (toolCalls.length === 0) {
                    const emptyReply = !String(acc.content || "").trim() && !String(acc.reasoning || "").trim();
                    if (emptyReply && emptyRetries < 2) {
                        emptyRetries += 1;
                        discardLiveMessage(liveMessage);
                        liveMessage = null;
                        setStatus("模型这次没有返回内容", `自动重试 ${emptyRetries}/2`);
                        await new Promise(resolve => setTimeout(resolve, 800));
                        continue;
                    }
                    if (emptyReply) throw new Error("模型没有返回内容（上游可能临时故障），请再发一次或换个模型");
                    let finalContent = acc.content;
                    let finalReasoning = acc.reasoning;
                    if (!finalReasoning) {
                        const thinkMatch = finalContent.match(/<thinking>([\s\S]*?)<\/thinking>/i);
                        if (thinkMatch) {
                            finalReasoning = thinkMatch[1].trim();
                            finalContent = finalContent.replace(/<thinking>[\s\S]*?<\/thinking>/i, "").trim();
                        }
                    }
                    assistantMessage = accumulatedContent ? `${accumulatedContent}\n\n${finalContent}`.trim() : finalContent;
                    reasoningText = [accumulatedReasoning, finalReasoning].filter(Boolean).join("\n\n");
                    if (liveMessage && reasoningText) liveMessage.fullReasoning = reasoningText;
                    if (voiceMode.active) {
                        voiceSpeechFinish();
                        voiceMode.lastSpeech = voiceSpeech.donePromise;
                    }
                    break;
                }
                if (availableTools.length === 0) throw new Error("模型请求了未启用的工具");
                if (voiceMode.active) voiceSpeechReset();
                const truncatedToolCalls = toolCalls.map(tc => ({
                    ...tc,
                    id: (tc.id || "").slice(0, 64)
                }));
                requestMessages.push({
                    role: "assistant",
                    content: acc.content || "",
                    tool_calls: truncatedToolCalls
                });
                for (const toolCall of toolCalls) {
                    const toolCallId = (toolCall.id || "").slice(0, 64);
                    const toolName = toolCall.function?.name;
                    if (["list_server_files", "search_server_files", "read_server_file", "get_server_status", "write_server_file", "delete_server_file", "run_server_command", "create_document", "download_server_file", "pc_desktop"].includes(toolName)) {
                        let result;
                        const localToolLabels = {
                            list_server_files: "查看共享目录",
                            search_server_files: "搜索共享文件",
                            read_server_file: "读取文件",
                            get_server_status: "检查状态",
                            write_server_file: "写入文件",
                            delete_server_file: "删除文件",
                            run_server_command: "执行命令",
                            create_document: "生成文档",
                            download_server_file: "下载文件",
                            pc_desktop: "操控电脑桌面"
                        };
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            const machine = args.target === "server" ? "服务器" : "电脑";
                            const baseLabel = localToolLabels[toolName] || "调用本地工具";
                            const shownLabel = toolName === "pc_desktop" ? baseLabel : `${baseLabel} · ${machine}`;
                            const argDetail = args.path || args.query || args.filename || args.title || (args.action ? `桌面操作：${args.action}` : "") || (Array.isArray(args.command) ? args.command.join(" ") : args.command) || "";
                            setStatus(shownLabel, String(argDetail).slice(0, 60));
                            if (["write_server_file", "delete_server_file", "run_server_command", "create_document", "pc_desktop"].includes(toolName)) {
                                setStatus("等待你在弹窗中确认", shownLabel);
                                const confirmed = await confirmServerOperation(toolName, args);
                                if (!confirmed) {
                                    result = {cancelled: true, instruction: clientConfig?.prompts?.toolCancelled || ""};
                                    toolRuns.push({name: toolName, status: "cancelled", detail: "用户取消"});
                                    requestMessages.push({
                                        role: "tool",
                                        tool_call_id: toolCallId,
                                        content: JSON.stringify(result)
                                    });
                                    continue;
                                }
                                setStatus(`已确认，正在${localToolLabels[toolName]}`, String(argDetail).slice(0, 40));
                            }
                            result = await executeLocalServerTool(toolName, args);
                            toolRuns.push({name: toolName, status: "ok"});
                        } catch (error) {
                            console.error("本地服务器工具调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: clientConfig?.prompts?.localToolFailed || ""
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (toolName === "wake_pc") {
                        let result;
                        try {
                            setStatus("唤醒电脑", "服务器正在发开机包");
                            const response = await fetch("/api/wake", {
                                method: "POST",
                                headers: {"Content-Type": "application/json"},
                                credentials: "same-origin",
                                body: JSON.stringify({action: "request"})
                            });
                            const data = await response.json().catch(() => ({}));
                            if (!response.ok) throw new Error(data?.error || `唤醒接口返回 HTTP ${response.status}`);
                            toolRuns.push({name: toolName, status: "ok", detail: String(data.status || "")});
                            result = data;
                        } catch (error) {
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: clientConfig?.prompts?.localToolFailed || ""
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (toolName === "cloudflare_api") {
                        let result;
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            const method = String(args.method || "GET").toUpperCase();
                            const apiPath = String(args.path || "");
                            setStatus("调用 Cloudflare API", `${method} ${apiPath}`.slice(0, 60));
                            if (method !== "GET") {
                                setStatus("等待你在弹窗中确认", "Cloudflare 修改操作");
                                const confirmed = await confirmCloudflareOperation(method, apiPath, args.body);
                                if (!confirmed) {
                                    toolRuns.push({name: toolName, status: "cancelled", detail: "用户取消"});
                                    requestMessages.push({
                                        role: "tool",
                                        tool_call_id: toolCallId,
                                        content: JSON.stringify({cancelled: true, instruction: clientConfig?.prompts?.toolCancelled || ""})
                                    });
                                    continue;
                                }
                            }
                            result = await executeCloudflareTool({method, path: apiPath, body: args.body});
                            toolRuns.push({name: toolName, status: "ok", detail: `${method} ${apiPath}`.slice(0, 40)});
                        } catch (error) {
                            console.error("Cloudflare API 调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "Cloudflare 操作未成功。不要声称已完成；向用户说明具体错误原因。如果错误是 Authentication error、403 或权限不足，说明当前 Token 没有这个接口的权限：立刻换其他办法或如实说明，不要重试同一个接口。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (["mail_list", "mail_read", "mail_delete", "mail_send"].includes(toolName)) {
                        let result;
                        const mailLabels = {
                            mail_list: "查询邮件",
                            mail_read: "读取邮件",
                            mail_delete: "删除邮件",
                            mail_send: "发送邮件"
                        };
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            const mailDetail = toolName === "mail_list"
                                ? String(args.query || args.account || "")
                                : toolName === "mail_send"
                                    ? String(args.subject || "")
                                    : toolName === "mail_delete"
                                        ? `${Array.isArray(args.email_ids) ? args.email_ids.length : 0} 封`
                                        : "";
                            setStatus(mailLabels[toolName] || "处理邮件", mailDetail);
                            if (toolName === "mail_delete" || toolName === "mail_send") {
                                setStatus("等待你在弹窗中确认", mailLabels[toolName]);
                                const confirmed = await confirmMailOperation(toolName, args);
                                if (!confirmed) {
                                    toolRuns.push({name: toolName, status: "cancelled", detail: "用户取消"});
                                    requestMessages.push({
                                        role: "tool",
                                        tool_call_id: toolCallId,
                                        content: JSON.stringify({cancelled: true, instruction: clientConfig?.prompts?.toolCancelled || ""})
                                    });
                                    continue;
                                }
                            }
                            result = await executeMailTool(toolName, args);
                            toolRuns.push({name: toolName, status: "ok", detail: mailDetail.slice(0, 40)});
                        } catch (error) {
                            console.error("邮件工具调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "邮件操作没有成功。不要声称已完成；向用户说明具体错误原因。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (toolName === "github_api") {
                        let result;
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            const method = String(args.method || "GET").toUpperCase();
                            const apiPath = String(args.path || "");
                            const detail = `${method} ${apiPath}`.slice(0, 60);
                            setStatus("调用 GitHub API", detail);
                            if (method !== "GET") {
                                setStatus("等待你在弹窗中确认", "GitHub 修改操作");
                                const confirmed = await confirmGitHubOperation(method, apiPath, args.body);
                                if (!confirmed) {
                                    toolRuns.push({name: toolName, status: "cancelled", detail: "用户取消"});
                                    requestMessages.push({
                                        role: "tool",
                                        tool_call_id: toolCallId,
                                        content: JSON.stringify({cancelled: true, instruction: clientConfig?.prompts?.toolCancelled || ""})
                                    });
                                    continue;
                                }
                            }
                            result = await executeGitHubTool({method, path: apiPath, body: args.body});
                            if (result && result.success === false) {
                                toolRuns.push({name: toolName, status: "error", detail: `HTTP ${result.status}`});
                            } else {
                                toolRuns.push({name: toolName, status: "ok", detail: detail.slice(0, 40)});
                            }
                        } catch (error) {
                            console.error("GitHub API 调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "GitHub 操作未成功。不要声称已完成；向用户说明具体错误原因。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (toolName === "knowledge_search" || toolName === "knowledge_add" || toolName === "knowledge_update") {
                        if (knowledgeActionsExecuted >= 8) {
                            toolRuns.push({name: toolName, status: "skipped", detail: "本轮次数已达上限"});
                            requestMessages.push({
                                role: "tool",
                                tool_call_id: toolCallId,
                                content: "本轮知识库操作次数已达上限。请根据已有结果回答。"
                            });
                            continue;
                        }
                        knowledgeActionsExecuted += 1;
                        let knowledgeDetail = "";
                        try {
                            const knowledgeArgs = JSON.parse(toolCall.function?.arguments || "{}");
                            knowledgeDetail = String(knowledgeArgs.query || knowledgeArgs.title || "").slice(0, 40);
                        } catch {
                            knowledgeDetail = "";
                        }
                        setStatus(toolName === "knowledge_search" ? "查询记忆库" : toolName === "knowledge_add" ? "保存到记忆库" : "更新记忆库", knowledgeDetail);
                        let result;
                        try {
                            result = await executeKnowledgeTool(toolName, toolCall.function?.arguments || "");
                            toolRuns.push({name: toolName, status: result?.verified === false ? "error" : "ok", detail: result?.verified === false ? "保存后校验未通过" : ""});
                        } catch (error) {
                            console.error("知识库工具操作失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "操作未成功。请勿声称已查询、保存或更新；如可安全修正参数，可重试一次，否则向用户说明失败原因。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (["create_reminder", "list_reminders", "cancel_reminder", "add_todo", "list_todos", "complete_todo"].includes(toolName)) {
                        let result;
                        const plannerLabels = {
                            create_reminder: "设置提醒",
                            list_reminders: "查看提醒",
                            cancel_reminder: "取消提醒",
                            add_todo: "记录待办",
                            list_todos: "查看待办",
                            complete_todo: "完成待办"
                        };
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            const detail = String(args.content || args.id || "").slice(0, 40);
                            setStatus(plannerLabels[toolName] || "处理提醒和待办", detail);
                            result = await executePlannerTool(toolName, args);
                            toolRuns.push({name: toolName, status: "ok", detail});
                        } catch (error) {
                            console.error("提醒/待办工具调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "提醒或待办操作没有成功。不要声称已完成；向用户说明具体原因。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (["get_current_time", "get_weather", "read_webpage", "get_trending", "get_exchange_rates", "get_route", "calculate"].includes(toolName)) {
                        const utilityLabels = {
                            get_current_time: "看时间",
                            get_weather: "查天气",
                            read_webpage: "读取网页",
                            get_trending: "查热榜",
                            get_exchange_rates: "查汇率",
                            get_route: "算路程",
                            calculate: "计算"
                        };
                        let result;
                        try {
                            const args = JSON.parse(toolCall.function?.arguments || "{}");
                            if (toolName === "get_weather" && /当前位置|这[里边儿]|本地|附近|我这儿|我这|我所在/.test(String(args.city || ""))) {
                                setStatus("获取定位", "正在读取手机当前位置");
                                const deviceLocation = await getDeviceLocation();
                                args.latitude = deviceLocation.latitude;
                                args.longitude = deviceLocation.longitude;
                                args.label = "当前位置";
                            }
                            const detail = String(args.city || args.url || args.expression || args.base || args.from || "").slice(0, 60);
                            setStatus(utilityLabels[toolName] || "调用工具", detail);
                            if (toolName === "get_current_time") {
                                const stamp = new Date(Date.now() + 8 * 3600 * 1000);
                                const iso = stamp.toISOString();
                                result = {
                                    datetime: iso.slice(0, 10) + " " + iso.slice(11, 19),
                                    date: iso.slice(0, 10),
                                    time: iso.slice(11, 19),
                                    weekday: "星期" + "日一二三四五六"[stamp.getUTCDay()],
                                    timezone: "Asia/Shanghai (UTC+8)",
                                    unix_ms: Date.now()
                                };
                            } else if (toolName === "calculate") {
                                result = {expression: args.expression, value: calculateExpression(args.expression)};
                            } else {
                                const response = await fetch("/api/tools", {
                                    method: "POST",
                                    credentials: "same-origin",
                                    headers: {"Content-Type": "application/json"},
                                    body: JSON.stringify({name: toolName, args})
                                });
                                const data = await response.json().catch(() => ({}));
                                if (!response.ok) throw new Error(data?.error?.message || `HTTP ${response.status}`);
                                if (!data.ok) throw new Error(data?.error?.message || "工具调用失败");
                                result = data.result;
                            }
                            toolRuns.push({name: toolName, status: "ok", detail});
                        } catch (error) {
                            console.error("实用工具调用失败:", error);
                            toolRuns.push({name: toolName, status: "error", detail: error.message});
                            result = {
                                error: error.message,
                                instruction: "工具没有取到数据。不要编造天气、热榜或汇率数字，向用户说明原因。如果用户问的是本地天气而定位失败，请让用户直接说出城市名。"
                            };
                        }
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify(result)
                        });
                        continue;
                    }
                    if (toolName !== "web_search") {
                        toolRuns.push({name: toolName || "未知工具", status: "skipped", detail: "当前不可用"});
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: `工具 "${toolName || "未知"}" 不可用。请仅使用本轮提供的知识库工具或联网搜索工具。`
                        });
                        continue;
                    }
                    if (!searchTools) {
                        toolRuns.push({name: "web_search", status: "skipped", detail: "联网搜索未启用"});
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: "联网搜索未启用。请使用已有知识库和对话信息回答。"
                        });
                        continue;
                    }
                    if (toolCallsExecuted >= (deepResearchEnabled.checked ? 18 : 10)) {
                        toolRuns.push({name: "web_search", status: "skipped", detail: "本轮搜索次数已达上限"});
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: clientConfig?.prompts?.searchLimit || ""
                        });
                        continue;
                    }
                    toolCallsExecuted += 1;
                    setStatus("准备联网搜索", `第 ${toolCallsExecuted} 次`);
                    let argumentsObject = {};
                    const rawArgs = toolCall.function?.arguments || "";
                    try {
                        argumentsObject = JSON.parse(rawArgs);
                    } catch {
                        const queryMatch = rawArgs.match(/"query"\s*:\s*"((?:\\.|[^"\\])*)"/);
                        if (queryMatch) {
                            argumentsObject = { query: queryMatch[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\") };
                        }
                    }
                    const searchQuery = argumentsObject.query || argumentsObject.q || argumentsObject.keyword || argumentsObject.search_query;
                    if (!searchQuery) throw new Error("模型返回了无效的搜索参数");
                    setStatus("联网搜索中", `“${String(searchQuery).slice(0, 30)}”`);
                    let results;
                    try {
                        const searchResponse = await fetchSearchApi({
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                query: searchQuery
                            })
                        });
                        const searchBody = await searchResponse.json();
                        if (!searchResponse.ok) {
                            throw new Error(searchBody.error?.message || `联网搜索失败（HTTP ${searchResponse.status}）`);
                        }
                        results = Array.isArray(searchBody.results) ? searchBody.results : [];
                    } catch (error) {
                        console.error("联网搜索工具调用失败:", error);
                        toolRuns.push({name: "web_search", status: "error", detail: error.message});
                        requestMessages.push({
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: JSON.stringify({
                                error: error.message,
                                instruction: clientConfig?.prompts?.searchFailed || ""
                            })
                        });
                        continue;
                    }
                    results.forEach(result => {
                        if (result.url && !searchResults.some(existing => existing.url === result.url)) {
                            searchResults.push(result);
                        }
                    });
                    toolRuns.push({name: "web_search", status: "ok", detail: String(searchQuery).slice(0, 80)});
                    setStatus("阅读搜索结果", `本轮 ${results.length} 条 · 累计 ${searchResults.length} 条`);
                    requestMessages.push({
                        role: "tool",
                        tool_call_id: toolCallId,
                        content: JSON.stringify({
                            results: results.map(result => ({
                                index: searchResults.findIndex(existing => existing.url === result.url) + 1,
                                title: result.title,
                                url: result.url,
                                content: result.content
                            }))
                        })
                    });
                }
                if (liveMessage) {
                    const roundReasoning = String(partialReasoning || "").trim();
                    if (roundReasoning) {
                        accumulatedReasoning = accumulatedReasoning ? `${accumulatedReasoning}\n\n${roundReasoning}` : roundReasoning;
                    }
                    const roundContent = String(acc.content || "").trim();
                    if (roundContent) {
                        accumulatedContent = accumulatedContent ? `${accumulatedContent}\n\n${roundContent}` : roundContent;
                    }
                    liveMessage.accumReasoning = accumulatedReasoning;
                    liveMessage.accumContent = accumulatedContent;
                    liveMessage.reasoningBody.textContent = accumulatedReasoning;
                    if (accumulatedReasoning) {
                        liveMessage.reasoningBlock.hidden = false;
                        liveMessage.summaryEl.textContent = `思考过程 · ${accumulatedReasoning.length} 字 · 继续中`;
                        liveMessage.reasoningBlock.open = false;
                        liveMessage.reasoningStatus.textContent = "上一段思考已保留，正在继续";
                    }
                }
            }
            const finishDetail = [];
            if (searchResults.length > 0) finishDetail.push(`${searchResults.length} 条来源`);
            if (toolRuns.length > 0) finishDetail.push(`${toolRuns.length} 个工具`);
            setStatus("正在收尾整理", finishDetail.join(" · "));
            currentMessages.push({
                role: "assistant",
                content: assistantMessage,
                usage: usage,
                reasoning: reasoningText,
                ...searchResults.length > 0 ? {sources: searchResults} : {},
                ...toolRuns.length > 0 ? {tools: toolRuns} : {}
            });
            statusMessage.remove();
            if (liveMessage) {
                finalizeLiveMessage(liveMessage, assistantMessage, usage, searchResults, toolRuns, currentMessages.length - 1);
            } else {
                addMessage("assistant", assistantMessage, usage, reasoningText, searchResults, toolRuns, currentMessages.length - 1);
            }
            if (!voiceMode.active && autoSpeechEnabled.checked) void playTextAsAudio(assistantMessage);
            touchConversation(submittedConversationId);
            saveConversations();
            if (currentMessages.length === 2 && conversations[submittedConversationId].name.startsWith("新对话")) {
                void generateConversationTitle(submittedConversationId);
            }
        } catch (error) {
            statusMessage.remove();
            if (isAbortError(error)) {
                const kept = String([accumulatedContent, partialContent].filter(Boolean).join("\n\n")).trim();
                const keptReasoning = [accumulatedReasoning, partialReasoning].filter(Boolean).join("\n\n");
                if (liveMessage && kept) {
                    currentMessages.push({
                        role: "assistant",
                        content: kept,
                        reasoning: keptReasoning,
                        ...searchResults.length > 0 ? {sources: searchResults} : {},
                        ...toolRuns.length > 0 ? {tools: toolRuns} : {}
                    });
                    finalizeLiveMessage(liveMessage, kept, usage, searchResults, toolRuns, currentMessages.length - 1);
                    touchConversation(submittedConversationId);
                    saveConversations();
                } else {
                    discardLiveMessage(liveMessage);
                }
                liveMessage = null;
                showToast("已停止生成", "info");
            } else {
                console.error("请求错误:", error);
                const kept = String([accumulatedContent, partialContent].filter(Boolean).join("\n\n")).trim();
                if (liveMessage && kept) {
                    finalizeLiveMessage(liveMessage, kept, usage, searchResults, toolRuns);
                } else {
                    discardLiveMessage(liveMessage);
                }
                liveMessage = null;
                addMessage("assistant", `出现错误: ${error.message}`, null, "", null, toolRuns);
            }
            if (currentMessages.length === 1 && conversations[submittedConversationId] && conversations[submittedConversationId].name.startsWith("新对话")) {
                void generateConversationTitle(submittedConversationId);
            }
        } finally {
            clearRunStatusTimer();
            activeRunStatus = null;
            chatAbortRequested = false;
            toggleSubmitButton(false);
            isChatSubmitting = false;
            void syncFromCloud();
        }
    }
    function reportUsage(usage) {
        if (!usage || typeof usage !== "object") return;
        const promptTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0) || 0;
        const completionTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? 0) || 0;
        if (promptTokens <= 0 && completionTokens <= 0) return;
        fetch("/api/usage", {
            method: "POST",
            credentials: "same-origin",
            keepalive: true,
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                model: modelSelect.value,
                prompt_tokens: promptTokens,
                completion_tokens: completionTokens
            })
        }).catch(() => {});
    }
    function calculateExpression(expression) {
        const source = String(expression || "")
            .replace(/[×xX]/g, "*")
            .replace(/÷/g, "/")
            .replace(/[，,\s]/g, "");
        if (!source) throw new Error("表达式为空");
        if (!/^[\d+\-*/%.()]+$/.test(source)) throw new Error("表达式只能包含数字和 + - * / % ( )");
        const value = Function(`"use strict"; return (${source})`)();
        if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("算不出有效结果");
        return Math.round(value * 1e10) / 1e10;
    }

    // 手机定位：App 内优先用安卓原生定位（WebView 自带的在国产 ROM 上经常拿不到）
    function getDeviceLocation() {
        if (window.LuxNative && typeof window.LuxNative.requestLocation === "function") {
            return new Promise((resolve, reject) => {
                const callbackId = "geo-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
                let settled = false;
                const finish = (error, latitude, longitude) => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(timer);
                    delete window.__luxGeoResult;
                    if (error) reject(new Error(error));
                    else resolve({latitude, longitude});
                };
                const timer = setTimeout(() => finish("定位超时，请让用户直接说出城市名"), 15000);
                window.__luxGeoResult = (id, latitude, longitude, error) => {
                    if (id !== callbackId) return;
                    finish(error || null, latitude, longitude);
                };
                try {
                    window.LuxNative.requestLocation(callbackId);
                } catch (error) {
                    finish("定位失败，请让用户直接说出城市名");
                }
            });
        }
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error("这台设备不支持定位，请让用户直接说出城市名"));
                return;
            }
            navigator.geolocation.getCurrentPosition(
                position => resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                }),
                error => {
                    const reason = error && error.code === 1
                        ? "定位权限被拒绝"
                        : error && error.code === 3
                            ? "定位超时"
                            : "定位失败";
                    reject(new Error(reason + "，请让用户直接说出城市名"));
                },
                {enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000}
            );
        });
    }

    async function executePlannerTool(name, args) {
        let response;
        if (name === "create_reminder") {
            response = await fetch("/api/reminders", {
                method: "POST",
                credentials: "same-origin",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({content: args.content, due_at: args.due_at})
            });
        } else if (name === "list_reminders") {
            response = await fetch("/api/reminders", {credentials: "same-origin"});
        } else if (name === "cancel_reminder") {
            if (typeof args.id !== "string" || !args.id) throw new Error("取消提醒需要有效 ID，请先查看提醒列表");
            response = await fetch(`/api/reminders?id=${encodeURIComponent(args.id)}`, {method: "DELETE", credentials: "same-origin"});
        } else if (name === "add_todo") {
            response = await fetch("/api/todos", {
                method: "POST",
                credentials: "same-origin",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({content: args.content, due_date: args.due_date})
            });
        } else if (name === "list_todos") {
            response = await fetch("/api/todos", {credentials: "same-origin"});
        } else if (name === "complete_todo") {
            if (typeof args.id !== "string" || !args.id) throw new Error("完成待办需要有效 ID，请先查看待办列表");
            response = await fetch(`/api/todos?id=${encodeURIComponent(args.id)}`, {method: "PATCH", credentials: "same-origin"});
        } else {
            throw new Error(`未知提醒/待办操作：${name}`);
        }
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error?.message || "提醒/待办操作失败");
        return result;
    }
    async function executeKnowledgeTool(name, rawArguments) {
        let args;
        try {
            args = JSON.parse(rawArguments);
        } catch {
            throw new Error("知识库工具参数格式无效");
        }
        let response;
        if (name === "knowledge_search") {
            const query = typeof args.query === "string" ? args.query.trim() : "";
            if (!query) throw new Error("知识库搜索需要查询内容");
            response = await fetchKnowledgeApi(`/api/knowledge?q=${encodeURIComponent(query)}`, {credentials: "same-origin"});
        } else if (name === "knowledge_add") {
            response = await fetchKnowledgeApi("/api/knowledge", {
                method: "POST",
                credentials: "same-origin",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({title: args.title, content: args.content})
            });
        } else if (name === "knowledge_update") {
            if (typeof args.id !== "string" || !args.id) throw new Error("更新知识需要有效的条目 ID");
            if (args.title === undefined && args.content === undefined) throw new Error("更新知识时必须提供新的标题或内容");
            response = await fetchKnowledgeApi(`/api/knowledge?id=${encodeURIComponent(args.id)}`, {
                method: "PUT",
                credentials: "same-origin",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({title: args.title, content: args.content})
            });
        } else {
            throw new Error(`未知知识库操作：${name}`);
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || "知识库操作失败");
        if (name !== "knowledge_search" && result && result.id) {
            const verifyTitle = String(result.title || args.title || "").trim();
            if (verifyTitle) {
                try {
                    const check = await fetchKnowledgeApi(`/api/knowledge?q=${encodeURIComponent(verifyTitle)}`, {credentials: "same-origin"});
                    const entries = await check.json();
                    const list = Array.isArray(entries) ? entries : Array.isArray(entries.results) ? entries.results : [];
                    result.verified = list.some(entry => entry && entry.id === result.id);
                } catch {
                    result.verified = false;
                }
            }
        }
        return result;
    }
    async function fetchKnowledgeApi(url, options) {
        for (let attempt = 0; attempt < 2; attempt += 1) {
            let response;
            try {
                response = await fetch(url, options);
            } catch (error) {
                if (attempt === 1 || error.name === "AbortError") throw error;
                await new Promise(resolve => setTimeout(resolve, 300));
                continue;
            }
            if (response.status < 500 && response.status !== 429) return response;
            if (attempt === 1) return response;
            await response.body?.cancel();
            await new Promise(resolve => setTimeout(resolve, 300));
        }
        throw new Error("知识库请求重试失败");
    }
    const memoryBtn = document.getElementById("memory-btn");
    const memoryDialog = document.getElementById("memory-dialog");
    const memoryList = document.getElementById("memory-list");
    const memoryStatus = document.getElementById("memory-status");
    const memoryForm = document.getElementById("memory-form");
    const memoryTitleInput = document.getElementById("memory-title-input");
    const memoryContentInput = document.getElementById("memory-content-input");
    const memoryNewBtn = document.getElementById("memory-new-btn");
    const memoryCloseBtn = document.getElementById("memory-close-btn");
    const memoryFormCancel = document.getElementById("memory-form-cancel");
    const memoryFormSave = document.getElementById("memory-form-save");
    let memoryEntries = [];
    let memoryEditingId = null;
    let memoryQuery = "";
    const memorySearchInput = document.getElementById("memory-search-input");

    function filterMemoryEntries() {
        const query = memoryQuery.trim().toLowerCase();
        if (!query) return memoryEntries;
        return memoryEntries.filter(entry => String(entry.title || "").toLowerCase().includes(query) || String(entry.content || "").toLowerCase().includes(query));
    }

    function resetMemoryForm() {
        memoryEditingId = null;
        memoryTitleInput.value = "";
        memoryContentInput.value = "";
        memoryForm.hidden = true;
        memoryFormSave.textContent = "保存";
        memoryFormSave.disabled = false;
    }

    function renderMemoryEntries() {
        memoryList.textContent = "";
        const visible = filterMemoryEntries();
        if (!memoryEntries.length) {
            const empty = document.createElement("p");
            empty.className = "memory-empty";
            empty.textContent = "还没有记忆。点「新增记忆」记下第一件事。";
            memoryList.appendChild(empty);
            memoryStatus.textContent = "共 0 条";
            return;
        }
        if (!visible.length) {
            const empty = document.createElement("p");
            empty.className = "memory-empty";
            empty.textContent = `没有匹配「${memoryQuery.trim()}」的记忆。`;
            memoryList.appendChild(empty);
            memoryStatus.textContent = `共 ${memoryEntries.length} 条 · 无匹配`;
            return;
        }
        visible.forEach((entry) => {
            const item = document.createElement("div");
            item.className = "memory-item";
            const head = document.createElement("div");
            head.className = "memory-item-head";
            const title = document.createElement("strong");
            title.textContent = entry.title;
            const isBuiltIn = entry.source === "builtin";
            const badge = document.createElement("span");
            badge.className = "memory-badge" + (isBuiltIn ? " is-builtin" : "");
            badge.textContent = isBuiltIn ? "内置" : "我的";
            head.append(title, badge);
            const content = document.createElement("p");
            content.className = "memory-item-content";
            content.textContent = entry.content;
            content.title = "点击展开或收起";
            content.addEventListener("click", () => item.classList.toggle("is-expanded"));
            item.append(head, content);
            if (!isBuiltIn) {
                const actions = document.createElement("div");
                actions.className = "memory-item-actions";
                const editBtn = document.createElement("button");
                editBtn.type = "button";
                editBtn.textContent = "编辑";
                editBtn.addEventListener("click", () => startMemoryEdit(entry));
                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.textContent = "删除";
                deleteBtn.addEventListener("click", () => deleteMemoryEntry(entry));
                actions.append(editBtn, deleteBtn);
                item.append(actions);
            }
            memoryList.appendChild(item);
        });
        memoryStatus.textContent = visible.length === memoryEntries.length ? `共 ${memoryEntries.length} 条` : `显示 ${visible.length} / 共 ${memoryEntries.length} 条`;
    }

    function startMemoryEdit(entry) {
        memoryEditingId = entry.id;
        memoryTitleInput.value = entry.title;
        memoryContentInput.value = entry.content;
        memoryForm.hidden = false;
        memoryFormSave.textContent = "保存修改";
        memoryTitleInput.focus();
    }

    function startMemoryCreate() {
        resetMemoryForm();
        memoryForm.hidden = false;
        memoryTitleInput.focus();
    }

    async function loadMemoryEntries() {
        memoryStatus.textContent = "加载中…";
        memoryList.textContent = "";
        try {
            const response = await fetchKnowledgeApi("/api/knowledge", {
                credentials: "same-origin",
                cache: "no-store"
            });
            if (!response.ok) throw new Error(`加载失败（${response.status}）`);
            const items = await response.json();
            memoryEntries = (Array.isArray(items) ? items : []).filter(entry =>
                entry && typeof entry.id === "string" && typeof entry.title === "string" && typeof entry.content === "string"
            );
            renderMemoryEntries();
        } catch (error) {
            memoryEntries = [];
            memoryStatus.textContent = "";
            const failed = document.createElement("p");
            failed.className = "memory-empty";
            failed.textContent = `记忆加载失败：${error?.message || "网络错误"}`;
            memoryList.appendChild(failed);
        }
    }

    async function deleteMemoryEntry(entry) {
        if (!window.confirm(`删除记忆「${entry.title}」？AI 之后不会再记得这条。`)) return;
        try {
            const response = await fetchKnowledgeApi(`/api/knowledge?id=${encodeURIComponent(entry.id)}`, {
                method: "DELETE",
                credentials: "same-origin"
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error?.message || `删除失败（${response.status}）`);
            }
            showToast("记忆已删除", "success");
            await loadMemoryEntries();
        } catch (error) {
            showToast(error?.message || "删除失败", "error");
        }
    }

    async function submitMemoryForm(event) {
        event.preventDefault();
        const title = memoryTitleInput.value.trim();
        const content = memoryContentInput.value.trim();
        if (!title || !content) {
            showToast("标题和内容都要填写", "error");
            return;
        }
        if (title.length > 120 || content.length > 5000) {
            showToast("标题最多 120 字，内容最多 5000 字", "error");
            return;
        }
        const editingId = memoryEditingId;
        memoryFormSave.disabled = true;
        try {
            const response = await fetchKnowledgeApi(editingId ? `/api/knowledge?id=${encodeURIComponent(editingId)}` : "/api/knowledge", {
                method: editingId ? "PUT" : "POST",
                headers: {"Content-Type": "application/json"},
                credentials: "same-origin",
                body: JSON.stringify({title, content})
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error?.message || `保存失败（${response.status}）`);
            }
            showToast(editingId ? "记忆已更新" : "记忆已保存", "success");
            resetMemoryForm();
            await loadMemoryEntries();
        } catch (error) {
            showToast(error?.message || "保存失败", "error");
        } finally {
            memoryFormSave.disabled = false;
        }
    }

    if (memoryBtn) {
        memoryBtn.addEventListener("click", () => {
            if (!memoryDialog.open) memoryDialog.showModal();
            resetMemoryForm();
            memoryQuery = "";
            if (memorySearchInput) memorySearchInput.value = "";
            loadMemoryEntries();
        });
        if (memorySearchInput) {
            memorySearchInput.addEventListener("input", () => {
                memoryQuery = memorySearchInput.value;
                renderMemoryEntries();
            });
        }
        memoryNewBtn.addEventListener("click", startMemoryCreate);
        memoryFormCancel.addEventListener("click", resetMemoryForm);
        memoryCloseBtn.addEventListener("click", () => {
            resetMemoryForm();
            memoryDialog.close();
        });
        memoryForm.addEventListener("submit", submitMemoryForm);
        memoryDialog.addEventListener("close", resetMemoryForm);
    }
    async function fetchSearchApi(options) {
        for (let attempt = 0; attempt < 2; attempt += 1) {
            let response;
            try {
                response = await fetch("/api/search", options);
            } catch (error) {
                if (attempt === 1 || error.name === "AbortError") throw error;
                await new Promise(resolve => setTimeout(resolve, 350));
                continue;
            }
            if (response.status < 500 && response.status !== 429) return response;
            if (attempt === 1) return response;
            await response.body?.cancel();
            await new Promise(resolve => setTimeout(resolve, 350));
        }
        throw new Error("联网搜索请求重试失败");
    }
    const DANGEROUS_COMMAND_PATTERNS = [
        {pattern: /(^|[\s;&|])(mkfs(\.\w+)?|wipefs|fdisk|parted|mkswap|shred|dd)\b/, label: "磁盘/分区写入"},
        {pattern: /--no-preserve-root|rm\s+(-[a-zA-Z]+\s+)*-[a-zA-Z]*[rR][a-zA-Z]*f[a-zA-Z]*\s+\/(\s|$)/, label: "递归删除根目录"},
        {pattern: /(^|[\s;&|])(reboot|shutdown|poweroff|halt)\b/, label: "重启或关机"},
        {pattern: /systemctl\s+(stop|disable|mask)\s+/, label: "停止或禁用系统服务"},
        {pattern: /(iptables|nft)\s+.*(-F|flush)/, label: "清空防火墙规则"},
        {pattern: /chmod\s+-R\s+(777|000)\s+\/|chown\s+-R\s+\S+\s+\/(\s|$)/, label: "递归改系统权限/属主"},
        {pattern: /DROP\s+(TABLE|DATABASE)|TRUNCATE\s+TABLE/i, label: "删除数据库对象"},
        {pattern: /apt(-get)?\s+(remove|purge|autoremove|dist-upgrade|full-upgrade)/, label: "卸载或大版本升级软件包"},
        {pattern: /docker\s+(rm|rmi|system\s+prune|volume\s+rm)/, label: "删除容器/镜像/卷"}
    ];
    function detectDangerousCommand(command) {
        const matched = DANGEROUS_COMMAND_PATTERNS.filter(item => item.pattern.test(command)).map(item => item.label);
        return Array.from(new Set(matched));
    }
    function confirmServerOperation(name, argumentsObject) {
        if (name === "run_server_command") {
            const command = typeof argumentsObject.command === "string" ? argumentsObject.command : "(缺少命令)";
            const onServer = argumentsObject.target === "server";
            const cwd = typeof argumentsObject.cwd === "string" && argumentsObject.cwd.trim() ? argumentsObject.cwd.trim() : "默认目录";
            const risks = detectDangerousCommand(command);
            serverOperationTitle.textContent = onServer ? "确认在服务器执行命令" : "确认在电脑上执行命令";
            serverOperationMessage.textContent = onServer
                ? `洛曦请求在你的 Linux 服务器上执行以下命令（工作目录：${cwd}，以桥接服务的普通用户身份运行，没有 root 权限）。请逐字核对后再决定是否执行。`
                : `洛曦请求在你的 Windows 电脑上执行以下命令（工作目录：${cwd}，使用你当前登录账户的权限）。请逐字核对后再决定是否执行。`;
            serverOperationWarning.hidden = risks.length === 0;
            serverOperationWarning.textContent = risks.length
                ? `⚠ 这可能涉及${risks.join("、")}，影响难以撤销。确认前请想清楚是否需要回滚准备。`
                : "";
            serverOperationContent.hidden = false;
            serverOperationContent.textContent = command;
            serverOperationDialog.returnValue = "";
            serverOperationDialog.showModal();
            return new Promise(resolve => {
                serverOperationDialog.addEventListener("close", () => {
                    const approved = serverOperationDialog.returnValue === "approve";
                    serverOperationContent.textContent = "";
                    serverOperationWarning.textContent = "";
                    serverOperationWarning.hidden = true;
                    resolve(approved);
                }, {once: true});
            });
        }
        if (name === "pc_desktop") {
            const action = typeof argumentsObject.action === "string" ? argumentsObject.action : "(缺少动作)";
            const labels = {
                info: "读取屏幕尺寸与当前窗口",
                windows: "列出所有已打开的窗口",
                screenshot: "截取整块屏幕并保存到共享目录",
                focus: "把某个窗口切换到前台",
                click: "在你电脑的屏幕上模拟鼠标点击",
                move: "移动鼠标指针",
                type: "向当前窗口粘贴输入文字",
                key: "向当前窗口发送键盘按键",
                open: "启动程序、文件或网址"
            };
            const details = [];
            if (argumentsObject.title) details.push(`窗口标题包含：${argumentsObject.title}`);
            if (argumentsObject.x !== undefined || argumentsObject.y !== undefined) details.push(`坐标：${argumentsObject.x ?? "?"}, ${argumentsObject.y ?? "?"}`);
            if (argumentsObject.target) details.push(`目标：${argumentsObject.target}`);
            if (argumentsObject.text) details.push(`文字：${argumentsObject.text}`);
            if (argumentsObject.keys) details.push(`按键：${argumentsObject.keys}`);
            serverOperationTitle.textContent = "确认操控电脑桌面";
            serverOperationMessage.textContent = `洛曦请求在你的 Windows 电脑上${labels[action] || action}。此操作会直接作用在正在使用的桌面上，请确认你已经知道它要做什么。`;
            const risky = ["click", "type", "key", "open"].includes(action);
            serverOperationWarning.hidden = !risky;
            serverOperationWarning.textContent = risky ? "⚠ 桌面操作的坐标或焦点可能与预期不符，建议先把鼠标位置和窗口状态核对一遍。" : "";
            serverOperationContent.hidden = details.length === 0;
            serverOperationContent.textContent = details.join("\n");
            serverOperationDialog.returnValue = "";
            serverOperationDialog.showModal();
            return new Promise(resolve => {
                serverOperationDialog.addEventListener("close", () => {
                    const approved = serverOperationDialog.returnValue === "approve";
                    serverOperationContent.textContent = "";
                    serverOperationWarning.textContent = "";
                    serverOperationWarning.hidden = true;
                    resolve(approved);
                }, {once: true});
            });
        }
        const path = typeof argumentsObject.path === "string" ? argumentsObject.path : "(缺少目标路径)";
        if (name === "create_document") {
            const filename = typeof argumentsObject.filename === "string" && argumentsObject.filename.trim()
                ? argumentsObject.filename.trim()
                : "(缺少文件名)";
            const kindLabel = argumentsObject.type === "xlsx" ? "Excel 表格 (.xlsx)" : "Word 文档 (.docx)";
            const paragraphs = Array.isArray(argumentsObject.paragraphs) ? argumentsObject.paragraphs : [];
            const tables = Array.isArray(argumentsObject.tables) ? argumentsObject.tables : [];
            const sheets = Array.isArray(argumentsObject.sheets) ? argumentsObject.sheets : [];
            const machineLabel = argumentsObject.target === "server" ? "服务器" : "电脑";
            serverOperationTitle.textContent = "确认生成文档";
            serverOperationMessage.textContent = `洛曦请求在${machineLabel}的共享目录中生成 ${kindLabel}：${filename}。文件生成后保存在共享目录，可随时下载。`;
            serverOperationWarning.hidden = true;
            serverOperationWarning.textContent = "";
            const preview = [];
            if (typeof argumentsObject.title === "string" && argumentsObject.title.trim()) preview.push(`标题：${argumentsObject.title.trim()}`);
            if (paragraphs.length > 0) preview.push(`正文段落：${paragraphs.length} 段`, "", ...paragraphs.map(item => String(item)));
            tables.forEach((table, index) => {
                if (!Array.isArray(table) || table.length === 0) return;
                preview.push("", `表格 ${index + 1}：`);
                table.forEach(row => preview.push(Array.isArray(row) ? row.map(cell => String(cell)).join(" | ") : String(row)));
            });
            sheets.forEach((sheet, index) => {
                const name = sheet && typeof sheet.name === "string" ? sheet.name : `工作表 ${index + 1}`;
                const rows = sheet && Array.isArray(sheet.rows) ? sheet.rows : [];
                preview.push("", `工作表 ${name}：${rows.length} 行`);
                rows.slice(0, 30).forEach(row => preview.push(Array.isArray(row) ? row.map(cell => String(cell)).join(" | ") : String(row)));
                if (rows.length > 30) preview.push(`…（其余 ${rows.length - 30} 行省略预览）`);
            });
            const previewText = preview.join("\n");
            serverOperationContent.hidden = !previewText;
            serverOperationContent.textContent = previewText;
            serverOperationDialog.returnValue = "";
            serverOperationDialog.showModal();
            return new Promise(resolve => {
                serverOperationDialog.addEventListener("close", () => {
                    const approved = serverOperationDialog.returnValue === "approve";
                    serverOperationContent.textContent = "";
                    resolve(approved);
                }, {once: true});
            });
        }
        const isWrite = name === "write_server_file";
        const fileMachine = argumentsObject.target === "server" ? "服务器" : "电脑";
        serverOperationTitle.textContent = isWrite ? `确认写入${fileMachine}文件` : `确认删除${fileMachine}文件`;
        serverOperationMessage.textContent = isWrite
            ? `洛曦请求创建或覆盖${fileMachine}共享目录中的文件：${path}。请核对完整内容后决定是否执行。`
            : `洛曦请求永久删除${fileMachine}共享目录中的文件：${path}。删除后无法从此工具恢复。`;
        serverOperationWarning.hidden = true;
        serverOperationWarning.textContent = "";
        serverOperationContent.hidden = !isWrite;
        serverOperationContent.textContent = isWrite && typeof argumentsObject.content === "string"
            ? argumentsObject.content
            : "";
        serverOperationDialog.returnValue = "";
        serverOperationDialog.showModal();
        return new Promise(resolve => {
            serverOperationDialog.addEventListener("close", () => {
                const approved = serverOperationDialog.returnValue === "approve";
                serverOperationContent.textContent = "";
                resolve(approved);
            }, {once: true});
        });
    }

    function confirmCloudflareOperation(method, apiPath, body) {
        serverOperationTitle.textContent = "确认 Cloudflare 修改操作";
        serverOperationMessage.textContent = `洛曦请求向你的 Cloudflare 账号发送 ${method} ${apiPath}。这会修改线上资源，请核对请求内容后再决定是否执行。`;
        serverOperationWarning.hidden = method !== "DELETE";
        serverOperationWarning.textContent = method === "DELETE"
            ? "⚠ 删除类操作通常不可恢复，确认前请核对目标是否正确。"
            : "";
        const content = body && typeof body === "object" && Object.keys(body).length > 0
            ? JSON.stringify(body, null, 2)
            : "";
        serverOperationContent.hidden = !content;
        serverOperationContent.textContent = content;
        serverOperationDialog.returnValue = "";
        serverOperationDialog.showModal();
        return new Promise(resolve => {
            serverOperationDialog.addEventListener("close", () => {
                const approved = serverOperationDialog.returnValue === "approve";
                serverOperationContent.textContent = "";
                serverOperationWarning.textContent = "";
                serverOperationWarning.hidden = true;
                resolve(approved);
            }, {once: true});
        });
    }

    async function executeCloudflareTool(payload) {
        const response = await fetch("/api/cloudflare", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data?.success === false) {
            const message = data?.errors?.[0]?.message || data?.error || `Cloudflare 返回 HTTP ${response.status}`;
            throw new Error(message);
        }
        return data;
    }

    function confirmGitHubOperation(method, apiPath, body) {
        serverOperationTitle.textContent = "确认 GitHub 修改操作";
        serverOperationMessage.textContent = `洛曦请求向你的 GitHub 账号发送 ${method} ${apiPath}。这会修改仓库内容、Issue 或 PR，请核对请求内容后再决定是否执行。`;
        serverOperationWarning.hidden = method !== "DELETE";
        serverOperationWarning.textContent = method === "DELETE"
            ? "⚠ 删除类操作通常不可恢复，确认前请核对目标是否正确。"
            : "";
        const content = body && typeof body === "object" && Object.keys(body).length > 0
            ? JSON.stringify(body, null, 2)
            : "";
        serverOperationContent.hidden = !content;
        serverOperationContent.textContent = content;
        serverOperationDialog.returnValue = "";
        serverOperationDialog.showModal();
        return new Promise(resolve => {
            serverOperationDialog.addEventListener("close", () => {
                const approved = serverOperationDialog.returnValue === "approve";
                serverOperationContent.textContent = "";
                serverOperationWarning.textContent = "";
                serverOperationWarning.hidden = true;
                resolve(approved);
            }, {once: true});
        });
    }

    async function executeGitHubTool(payload) {
        const response = await fetch("/api/github", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data?.error || `GitHub 接口返回 HTTP ${response.status}`);
        }
        return data;
    }

    function confirmMailOperation(name, args) {
        const isDelete = name === "mail_delete";
        if (isDelete) {
            const ids = Array.isArray(args.email_ids) ? args.email_ids : [];
            serverOperationTitle.textContent = "确认删除邮件";
            serverOperationMessage.textContent = `洛曦请求把 ${ids.length} 封邮件移到垃圾箱（软删除）。请核对下面的邮件编号后再决定。`;
            serverOperationWarning.hidden = false;
            serverOperationWarning.textContent = "⚠ 删除后邮件会从收件箱消失，请确认不是重要邮件。";
            serverOperationContent.hidden = false;
            serverOperationContent.textContent = `邮件编号：${ids.join(", ") || "(空)"}`;
        } else {
            const to = Array.isArray(args.to) ? args.to.join(", ") : String(args.to || "");
            const lines = [
                `发件邮箱：${args.from || "lux@example.com"}`,
                `收件人：${to}`,
                `主题：${args.subject || ""}`,
                "",
                String(args.text || args.html || "")
            ];
            serverOperationTitle.textContent = "确认发送邮件";
            serverOperationMessage.textContent = "洛曦请求通过你的邮箱系统发送下面这封邮件，请核对收件人和正文。";
            serverOperationWarning.hidden = true;
            serverOperationWarning.textContent = "";
            serverOperationContent.hidden = false;
            serverOperationContent.textContent = lines.join("\n");
        }
        serverOperationDialog.returnValue = "";
        serverOperationDialog.showModal();
        return new Promise(resolve => {
            serverOperationDialog.addEventListener("close", () => {
                const approved = serverOperationDialog.returnValue === "approve";
                serverOperationContent.textContent = "";
                serverOperationWarning.textContent = "";
                serverOperationWarning.hidden = true;
                resolve(approved);
            }, {once: true});
        });
    }

    async function executeMailTool(name, args) {
        const actionMap = {
            mail_list: "list",
            mail_read: "read",
            mail_delete: "delete",
            mail_send: "send"
        };
        const payload = {...args, action: actionMap[name]};
        const response = await fetch("/api/mail", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data?.success === false) {
            throw new Error(data?.error || `邮件接口返回 HTTP ${response.status}`);
        }
        return data;
    }

    const TARGET_TOOLS = new Set(["list_server_files", "search_server_files", "read_server_file", "get_server_status", "write_server_file", "delete_server_file", "run_server_command", "create_document"]);
    function inferTargetFromText(text) {
        const value = typeof text === "string" ? text : "";
        if (!value) return null;
        const mentionsServer = /服务器|小主机|armbian|nas/i.test(value);
        const mentionsPc = /电脑|本机/.test(value);
        if (mentionsServer && !mentionsPc) return "server";
        if (mentionsPc && !mentionsServer) return "pc";
        return null;
    }
    async function executeLocalServerTool(name, argumentsObject) {
        const baseUrl = getLocalToolsBaseUrl();
        if (TARGET_TOOLS.has(name) && !argumentsObject.target) {
            const inferred = inferTargetFromText(lastUserText);
            if (inferred) argumentsObject.target = inferred;
        }
        if (name === "download_server_file") {
            return await downloadSharedFile(argumentsObject.path, argumentsObject.target);
        }
        const isControlTool = ["get_server_status", "write_server_file", "delete_server_file", "run_server_command", "create_document", "pc_desktop"].includes(name);
        const headers = {"Content-Type": "application/json"};
        if (isControlTool) {
            const token = getControlToken();
            if (!token) throw new Error("请先在设置中填写服务器控制令牌");
            headers.Authorization = `Bearer ${token}`;
        }
        const canRetry = [ "list_server_files", "search_server_files", "read_server_file", "get_server_status" ].includes(name);
        const requestInit = {
            method: "POST",
            headers,
            credentials: baseUrl.startsWith("/") ? "same-origin" : "omit",
            body: JSON.stringify({name, arguments: argumentsObject})
        };
        const response = canRetry
            ? await fetchWithRetry(`${baseUrl}${isControlTool ? "/control" : "/tools"}`, requestInit, "本地服务器工具")
            : await fetch(`${baseUrl}${isControlTool ? "/control" : "/tools"}`, requestInit);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(body.error || `本地服务器返回 HTTP ${response.status}`);
        }
        return body.result;
    }
    async function downloadSharedFile(pathValue, targetValue) {
        const filePath = typeof pathValue === "string" ? pathValue.trim() : "";
        if (!filePath) throw new Error("缺少要下载的文件路径");
        const target = typeof targetValue === "string" && targetValue.trim() ? targetValue.trim().toLowerCase() : "pc";
        const token = getControlToken();
        if (!token) throw new Error("请先在设置中填写服务器控制令牌");
        const url = `${getLocalToolsBaseUrl()}/download?path=${encodeURIComponent(filePath)}&target=${encodeURIComponent(target)}`;
        const response = await fetch(url, {
            method: "GET",
            headers: {Authorization: `Bearer ${token}`},
            credentials: url.startsWith("/") ? "same-origin" : "omit"
        });
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.error || `下载服务器文件失败：HTTP ${response.status}`);
        }
        const blob = await response.blob();
        const disposition = response.headers.get("Content-Disposition") || "";
        const match = /filename\*=UTF-8''([^;]+)/i.exec(disposition) || /filename="([^"]+)"/i.exec(disposition);
        let filename = filePath.split("/").pop() || "download";
        if (match) {
            try {
                filename = decodeURIComponent(match[1]);
            } catch {}
        }
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        return {path: filePath, filename, size: blob.size, downloaded: true};
    }
    async function testLocalToolConnection() {
        localToolsTestBtn.disabled = true;
        localToolsStatus.textContent = "正在检查连接...";
        try {
            const baseUrl = getLocalToolsBaseUrl();
            const response = await fetchWithRetry(`${baseUrl}/health`, {
                credentials: baseUrl.startsWith("/") ? "same-origin" : "omit"
            }, "本地服务器连接");
            const body = await response.json().catch(() => ({}));
            if (!response.ok || body.ok !== true) {
                throw new Error(body.error || `服务器返回 HTTP ${response.status}`);
            }
            const listing = await executeLocalServerTool("list_server_files", {});
            const fileCount = Array.isArray(listing.entries) ? listing.entries.length : 0;
            let status = `文件工具可用，共享目录当前列出 ${fileCount} 项`;
            let statusQueryFailed = false;
            if (getControlToken()) {
                try {
                    await executeLocalServerTool("get_server_status", {});
                    const hasFileManagement = Array.isArray(body.tools) &&
                        body.tools.includes("write_server_file") &&
                        body.tools.includes("delete_server_file");
                    const hasTerminal = Array.isArray(body.tools) && body.tools.includes("run_server_command");
                    if (!hasFileManagement) {
                        status += "；服务器未启用共享文件管理，请更新桥接服务";
                    } else if (body.shared_directory_writable !== true) {
                        status += "；服务已更新，但共享目录写权限未配置";
                    } else if (!hasTerminal) {
                        status += "；文件管理可用，但服务器仍是旧版本，未启用终端";
                    } else {
                        status += "；服务器状态正常，文件管理与终端可用（每次操作确认）";
                    }
                } catch (error) {
                    statusQueryFailed = true;
                    status += `；状态查询不可用：${error.message}`;
                }
            }
            localToolsStatus.textContent = status;
            showToast(statusQueryFailed ? "文件工具正常，但状态查询未配置或令牌无效" : "服务器工具测试完成", statusQueryFailed ? "info" : "success");
        } catch (error) {
            localToolsStatus.textContent = `连接失败：${error.message}`;
            showToast(`服务器工具测试失败：${error.message}`, "error");
        } finally {
            localToolsTestBtn.disabled = false;
        }
    }
    async function fetchWithRetry(url, options, label) {
        for (let attempt = 0; attempt < 2; attempt += 1) {
            let response;
            try {
                response = await fetch(url, {...options, credentials: options.credentials || "omit"});
            } catch (error) {
                if (attempt === 1 || error.name === "AbortError") throw error;
                await new Promise(resolve => setTimeout(resolve, 350));
                continue;
            }
            if (response.status < 500 && response.status !== 429) return response;
            if (attempt === 1) return response;
            await response.body?.cancel();
            await new Promise(resolve => setTimeout(resolve, 350));
        }
        throw new Error(`${label}请求重试失败`);
    }
    async function generateConversationTitle(conversationId) {
        const conversation = conversations[conversationId];
        if (!conversation || (conversation.titleGenerated && !conversation.name.startsWith("新对话"))) return;
        const firstUserMessage = conversation.messages.find(m => m.role === "user");
        if (!firstUserMessage) return;
        const firstUserText = getMessageText(firstUserMessage.content);
        if (!firstUserText) return;
        const fallbackTitle = getFallbackConversationTitle(firstUserText);
        if (conversation.name.startsWith("新对话")) {
            conversation.name = fallbackTitle;
            renderConversationList();
        }
        const firstAssistant = conversation.messages.find(m => m.role === "assistant" && !m.isError);
        const excerpt = [ `用户：${firstUserText.slice(0, 300)}`, firstAssistant ? `助手：${getMessageText(firstAssistant.content).slice(0, 300)}` : "" ].filter(Boolean).join("\n");
        try {
            const response = await fetch("/api/quick-text", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    task: "title",
                    excerpt
                })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result?.error?.message || `标题接口错误 ${response.status}`);
            let title = (result.content || "").replace(/["'《》「」『』#*`\n\r：:，,。.!！?？]/g, "").trim();
            title = Array.from(title).slice(0, 12).join("");
            if (!title) throw new Error("标题为空");
            if (conversation.name.startsWith("新对话") || conversation.name === fallbackTitle) {
                conversation.name = title;
            }
        } catch (error) {
            console.warn("标题生成失败，使用本地截取:", error);
            if (conversation.name.startsWith("新对话")) conversation.name = fallbackTitle;
        }
        touchConversation(conversationId);
        conversation.titleGenerated = true;
        saveConversations();
        renderConversationList();
    }
    function getFallbackConversationTitle(content) {
        return Array.from(content.replace(/[\p{P}\p{S}\s]/gu, "")).slice(0, 10).join("") || "聊天记录";
    }
    function splitTextForSpeech(text, maxLen = 160) {
        const segments = text.split(/(?<=[。！？!?；;…：\n])/).filter(s => s.trim());
        const chunks = [];
        let current = "";
        for (const seg of segments) {
            if (current && (current + seg).length > maxLen) {
                chunks.push(current);
                current = seg;
            } else {
                current += seg;
            }
        }
        if (current.trim()) chunks.push(current);
        const result = [];
        for (const chunk of chunks) {
            if (chunk.length <= maxLen * 1.5) {
                result.push(chunk);
                continue;
            }
            for (let i = 0; i < chunk.length; i += maxLen) result.push(chunk.slice(i, i + maxLen));
        }
        return result.map(c => c.trim()).filter(Boolean);
    }
    function planSpeechChunks(text) {
        const clean = String(text || "").trim();
        if (!clean) return [];
        if (clean.length <= 1500) return [clean];
        const chunks = splitTextForSpeech(clean, 1200);
        if (chunks.length > 1 && chunks[0].length > 400) {
            const headParts = splitTextForSpeech(chunks[0], 400);
            if (headParts.length > 1) return [ ...headParts, ...chunks.slice(1) ];
        }
        return chunks;
    }
    let activeSpeech = null;
    function stopActiveSpeech() {
        if (!activeSpeech) return;
        const state = activeSpeech;
        activeSpeech = null;
        state.stopped = true;
        try {
            state.audio?.pause();
            if (typeof state.finish === "function") state.finish();
            if (state.url) URL.revokeObjectURL(state.url);
        } catch (error) {
            console.warn("停止朗读时出错:", error);
        }
    }
    async function playTextAsAudio(text, options = {}) {
        if (!text) return false;
        stopActiveSpeech();
        const speechText = getPlainTextForSpeech(text);
        if (!speechText) {
            showToast("这条消息没有可以朗读的文字", "info");
            return false;
        }
        const chunks = planSpeechChunks(speechText);
        if (!chunks.length) return false;
        const state = {
            stopped: false,
            audio: null,
            url: null,
            finish: null
        };
        activeSpeech = state;
        const fetchBlob = async chunk => (await requestSpeech(chunk)).blob();
        const releaseNext = promise => {
            if (promise && typeof promise.catch === "function") promise.catch(() => {});
        };
        let completed = false;
        try {
            let nextFetch = fetchBlob(chunks[0]);
            for (let i = 0; i < chunks.length; i++) {
                if (state.stopped) {
                    releaseNext(nextFetch);
                    return false;
                }
                const blob = await nextFetch;
                if (state.stopped) {
                    releaseNext(nextFetch);
                    return false;
                }
                nextFetch = i + 1 < chunks.length ? fetchBlob(chunks[i + 1]) : null;
                const url = URL.createObjectURL(blob);
                state.url = url;
                const audio = new Audio(url);
                state.audio = audio;
                await new Promise(resolve => {
                    let settled = false;
                    const finish = () => {
                        if (settled) return;
                        settled = true;
                        resolve();
                    };
                    state.finish = finish;
                    audio.addEventListener("ended", finish, {
                        once: true
                    });
                    audio.addEventListener("error", finish, {
                        once: true
                    });
                    const started = audio.play();
                    if (started && typeof started.then === "function") {
                        started.then(() => {
                            if (typeof options.onStart === "function") options.onStart();
                        }).catch(error => {
                            console.error("音频播放被浏览器拒绝:", error);
                            finish();
                        });
                    } else if (typeof options.onStart === "function") {
                        options.onStart();
                    }
                });
                state.finish = null;
                audio.pause();
                URL.revokeObjectURL(url);
                if (state.audio === audio) {
                    state.audio = null;
                    state.url = null;
                }
            }
            completed = true;
        } catch (error) {
            console.error("朗读失败:", error);
            if (!state.stopped) showToast(`朗读失败：${error.message || "语音服务没有响应"}`, "error");
        } finally {
            if (activeSpeech === state) activeSpeech = null;
        }
        return completed && !state.stopped;
    }
    async function handleImageGeneration() {
        const prompt = imagePromptInput.value.trim();
        if (!prompt) {
            showToast("请输入图像描述", "error");
            return;
        }
        const engine = imageModelSelect ? imageModelSelect.value : "z-image";
        const size = imageSizeSelect ? imageSizeSelect.value : "1024x1024";
        if (engine === "gpt-image-2-token") {
            const confirmed = confirm("gpt-image-2-token 走 9527 通道，单张约 ¥4~12，确定要生成吗？\n\n日常用图请选 Z-Image-Turbo（实惠）。");
            if (!confirmed) return;
        }
        const endpoint = engine === "gpt-image-2-token" ? "/api/images9527" : "/api/images";
        const model = engine === "gpt-image-2-token" ? "gpt-image-2-token" : "Tongyi-MAI/Z-Image-Turbo";
        toggleButton(generateImageBtn, true, "生成中...");
        imageResult.innerHTML = "";
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: model,
                    prompt: prompt,
                    n: 1,
                    size: size,
                    ...(engine === "gpt-image-2-token" ? {
                        quality: "high"
                    } : {})
                })
            });
            if (!response.ok) throw new Error((await response.json()).error.message);
            const data = await response.json();
            const item = data.data?.[0];
            let imageUrl = item?.url;
            if (!imageUrl && item?.b64_json) {
                imageUrl = `data:image/png;base64,${item.b64_json}`;
            }
            if (!imageUrl) throw new Error("图片服务没有返回图片地址");
            const previewCard = document.createElement("div");
            previewCard.className = "image-preview-card";
            const img = document.createElement("img");
            img.src = imageUrl;
            img.alt = prompt;
            img.addEventListener("click", () => openImagePreview(imageUrl, prompt));
            const actions = document.createElement("div");
            actions.className = "image-result-actions";
            const viewButton = document.createElement("button");
            viewButton.type = "button";
            viewButton.textContent = "放大查看";
            viewButton.addEventListener("click", () => openImagePreview(imageUrl, prompt));
            const downloadButton = document.createElement("button");
            downloadButton.type = "button";
            downloadButton.textContent = "下载图片";
            downloadButton.addEventListener("click", () => downloadImage(imageUrl));
            actions.append(viewButton, downloadButton);
            previewCard.append(img, actions);
            imageResult.appendChild(previewCard);
        } catch (error) {
            console.error("请求错误:", error);
            imageResult.textContent = `出现错误: ${error.message}`;
        } finally {
            toggleButton(generateImageBtn, false, "生成图像");
        }
    }
    function openImagePreview(imageUrl, prompt) {
        imagePreview.src = imageUrl;
        imagePreview.alt = prompt || "生成图片预览";
        imagePreviewDialog.showModal();
    }
    async function downloadImage(imageUrl) {
        const fallbackWindow = window.open("about:blank", "_blank");
        try {
            const response = await fetch(imageUrl);
            if (!response.ok) throw new Error("图片下载失败");
            const imageBlob = await response.blob();
            const objectUrl = URL.createObjectURL(imageBlob);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = `generated-image-${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
            fallbackWindow?.close();
        } catch (error) {
            if (fallbackWindow) {
                fallbackWindow.location.href = imageUrl;
            } else {
                window.open(imageUrl, "_blank", "noopener");
            }
            showToast("图片服务器不允许直接下载，已尝试打开原图；可在图片上长按或右键保存。", "info");
        }
    }
    async function handleAudioGeneration() {
        const text = ttsTextInput.value.trim();
        const voice = ttsVoiceSelect.value;
        if (!text) {
            showToast("请输入要转换为语音的文本", "error");
            return;
        }
        toggleButton(generateAudioBtn, true, "生成中...");
        stopActiveSpeech();
        audioResult.querySelectorAll("audio").forEach(existingAudio => {
            existingAudio.pause();
            URL.revokeObjectURL(existingAudio.src);
        });
        audioResult.replaceChildren();
        try {
            const chunks = splitTextForSpeech(text, 1200);
            const blobs = [];
            for (const chunk of chunks) {
                blobs.push(await (await requestSpeech(chunk, voice)).blob());
            }
            const audioUrl = URL.createObjectURL(new Blob(blobs, {
                type: "audio/mpeg"
            }));
            const audio = document.createElement("audio");
            audio.src = audioUrl;
            audio.preload = "metadata";
            const releaseAudioUrl = () => URL.revokeObjectURL(audioUrl);
            audio.addEventListener("ended", releaseAudioUrl, {
                once: true
            });
            audio.addEventListener("error", releaseAudioUrl, {
                once: true
            });
            audioResult.appendChild(createMediaPlayer(audio, "语音"));
        } catch (error) {
            console.error("请求错误:", error);
            audioResult.textContent = `出现错误: ${error.message}`;
        } finally {
            toggleButton(generateAudioBtn, false, "生成音频");
        }
    }
    function createMediaPlayer(media, label) {
        const player = document.createElement("div");
        const controls = document.createElement("div");
        const playButton = document.createElement("button");
        const progress = document.createElement("input");
        const time = document.createElement("span");
        player.className = `media-player ${media.tagName.toLowerCase()}-player`;
        controls.className = "media-controls";
        playButton.type = "button";
        playButton.className = "media-play";
        progress.type = "range";
        progress.className = "media-progress";
        progress.min = "0";
        progress.max = "1000";
        progress.value = "0";
        progress.setAttribute("aria-label", `${label}播放进度`);
        time.className = "media-time";
        time.textContent = "0:00 / 0:00";
        media.controls = false;
        media.preload = "metadata";
        function formatTime(seconds) {
            const value = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
            return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
        }
        function updateControls() {
            const duration = Number.isFinite(media.duration) ? media.duration : 0;
            const current = Number.isFinite(media.currentTime) ? media.currentTime : 0;
            progress.value = duration ? String(Math.round(current / duration * 1e3)) : "0";
            time.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
            playButton.textContent = media.ended ? "重播" : media.paused ? "播放" : "暂停";
            playButton.setAttribute("aria-label", playButton.textContent);
        }
        playButton.addEventListener("click", () => {
            if (media.paused || media.ended) {
                if (media.ended) media.currentTime = 0;
                media.play().catch(error => console.error("媒体播放失败:", error));
            } else {
                media.pause();
            }
        });
        progress.addEventListener("input", () => {
            if (Number.isFinite(media.duration)) {
                media.currentTime = Number(progress.value) / 1e3 * media.duration;
            }
        });
        [ "loadedmetadata", "durationchange", "timeupdate", "play", "pause", "ended" ].forEach(eventName => {
            media.addEventListener(eventName, updateControls);
        });
        controls.append(playButton, progress, time);
        player.append(media, controls);
        updateControls();
        return player;
    }
    async function requestSpeech(text, voice = "fnlp/MOSS-TTSD-v0.5:anna") {
        const model = voice.split(":")[0];
        const isMoss = model.includes("MOSS-TTSD");
        const source = String(text || "").slice(0, 12e4);
        const payload = {
            model: model,
            input: isMoss ? `[S1]${source}` : source,
            voice: voice,
            response_format: "mp3",
            sample_rate: 32e3,
            stream: false
        };
        if (isMoss) payload.max_tokens = Math.min(3e4, Math.max(2e3, Math.ceil(source.length * 6)));
        const response = await fetch("/api/speech", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            throw new Error(errorBody.error?.message || errorBody.message || `语音生成失败（${response.status}）`);
        }
        return response;
    }
    const SPEECH_SKIP_SELECTOR = [ "pre", "code", "table", "thead", "tbody", "tr", "th", "td", "img", "svg", "script", "style", "button", "input", "textarea", "select", "audio", "video", "canvas", "iframe", ".tool-trace", ".message-actions", ".file-attachment" ].join(",");
    const SPEECH_BLOCK_SELECTOR = "p,div,li,h1,h2,h3,h4,h5,h6,blockquote,section,article,header,footer,ul,ol,dl,dt,dd,figcaption";
    function getPlainTextForSpeech(markdown) {
        const raw = String(markdown == null ? "" : markdown);
        if (!raw.trim()) return "";
        const answerOnly = raw.replace(/(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?(?:搜索来源|引用来源|参考来源|资料来源|来源|sources|references|citations)(?:\*\*)?\s*[:：]?\s*\n[\s\S]*$/i, "").replace(/【附件：[\s\S]*?【附件结束】/g, " ").replace(/```[\s\S]*?(?:```|$)/g, " ");
        let html = answerOnly;
        if (typeof window !== "undefined" && window.marked && typeof window.marked.parse === "function") {
            try {
                html = window.marked.parse(answerOnly);
            } catch (error) {
                html = answerOnly;
            }
        }
        const doc = new DOMParser().parseFromString(`<!doctype html><html><body><div id="speech-root">${html}</div></body></html>`, "text/html");
        const root = doc.getElementById("speech-root");
        if (!root) return "";
        root.querySelectorAll("table").forEach(table => {
            table.replaceWith(doc.createTextNode("，这里有一张表格，已跳过，"));
        });
        root.querySelectorAll(SPEECH_SKIP_SELECTOR).forEach(node => node.remove());
        root.querySelectorAll("br").forEach(node => node.replaceWith(doc.createTextNode("，")));
        root.querySelectorAll(SPEECH_BLOCK_SELECTOR).forEach(node => node.append(doc.createTextNode("。")));
        const text = root.textContent || "";
        return text.replace(/[\u00a0\u200b-\u200f\ufeff]/g, " ").replace(/https?:\/\/\S+/gi, " ").replace(/\[\d{1,3}\]/g, " ").replace(/[|｜]/g, "，").replace(/[`*_~^=+<>\[\]{}#$&@\\]/g, " ").replace(/[（(]\s*[）)]/g, " ").replace(/[-–—]{2,}/g, "，").replace(/(^|[\s，。；：、])[-+]\s/g, "$1").replace(/[·•●○◆◇▪■□➤→←↑↓⇒★☆]/g, " ").replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, "").replace(/…+/g, "，").replace(/[~～]+/g, "，").replace(/([，。！？；：、,.!?;:])(?:\s*[，。！？；：、,.!?;:])+/g, "$1").replace(/\s*([，。！？；：、,.!?;:])\s*/g, "$1").replace(/\s+/g, " ").trim().replace(/^[，。！？；：、,.!?;:\s]+/, "").replace(/[，、；;,\s]+$/, "。");
    }
    async function handleAudioTranscription(audioBlob) {
        transcriptionResult.innerHTML = "正在转换...";
        const formData = new FormData;
        const audioType = audioBlob.type || "audio/webm";
        const audioExtension = /mp4|m4a|aac/i.test(audioType) ? "m4a" : /ogg/i.test(audioType) ? "ogg" : /wav/i.test(audioType) ? "wav" : "webm";
        formData.append("file", audioBlob, `recording.${audioExtension}`);
        formData.append("model", "TeleAI/TeleSpeechASR");
        try {
            const response = await fetch("/api/transcriptions", {
                method: "POST",
                body: formData
            });
            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}));
                throw new Error(errorBody.error?.message || errorBody.message || `转写失败（${response.status}）`);
            }
            const data = await response.json();
            transcriptionResult.textContent = `识别结果: ${data.text}`;
            document.querySelector('.tab[data-tab="chat"]').click();
            await handleChatSubmit(null, data.text);
        } catch (error) {
            console.error("请求错误:", error);
            transcriptionResult.textContent = `出现错误: ${error.message}`;
        }
    }
    function pickRecorderMimeType() {
        if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
        return [ "audio/webm;codecs=opus", "audio/webm", "audio/mp4" ].find(type => MediaRecorder.isTypeSupported(type)) || "";
    }
    function autoGrowPromptInput() {
        if (!promptInput) return;
        promptInput.style.height = "auto";
        const maxHeight = 200;
        const nextHeight = Math.min(promptInput.scrollHeight, maxHeight);
        promptInput.style.height = `${nextHeight}px`;
        promptInput.style.overflowY = promptInput.scrollHeight > maxHeight ? "auto" : "hidden";
    }
    function setHomeVoiceState(state) {
        homeVoiceState = state;
        if (!voiceInputBtn) return;
        voiceInputBtn.textContent = state === "recording" ? "结束录音" : state === "transcribing" ? "识别中…" : "语音输入";
        voiceInputBtn.classList.toggle("is-recording", state === "recording");
        voiceInputBtn.disabled = state === "transcribing";
    }
    // ---------- 语音对话模式：点一下进入，说完自然接话，插话即打断 ----------
    function readVoiceLevel() {
        if (!voiceMode.analyser || !voiceMode.data) return 0;
        voiceMode.analyser.getFloatTimeDomainData(voiceMode.data);
        let sum = 0;
        for (let i = 0; i < voiceMode.data.length; i++) sum += voiceMode.data[i] * voiceMode.data[i];
        return Math.sqrt(sum / voiceMode.data.length);
    }
    function stopVoiceMonitor() {
        if (voiceMode.monitor) clearInterval(voiceMode.monitor);
        voiceMode.monitor = null;
    }
    function stopVoiceRecorder() {
        const recorder = voiceMode.recorder;
        voiceMode.recorder = null;
        stopVoiceMonitor();
        if (recorder && recorder.state === "recording") {
            try { recorder.stop(); } catch (error) {}
        }
    }
    function setVoiceModeUI() {
        if (!voiceModeBtn) return;
        voiceModeBtn.classList.toggle("is-active", voiceMode.active);
        voiceModeBtn.setAttribute("aria-pressed", String(voiceMode.active));
        voiceModeBtn.textContent = voiceMode.active ? "● 结束语音对话" : "◉ 语音对话";
    }
    function stopVoiceSpeechAudio() {
        if (voiceSpeech.audio) {
            try { voiceSpeech.audio.pause(); } catch (error) {}
            voiceSpeech.audio = null;
        }
        voiceSpeech.ducked = false;
        if (voiceSpeech.stopResolve) {
            const resolve = voiceSpeech.stopResolve;
            voiceSpeech.stopResolve = null;
            resolve();
        }
        if (voiceSpeech.audioUrl) {
            URL.revokeObjectURL(voiceSpeech.audioUrl);
            voiceSpeech.audioUrl = "";
        }
    }
    function voiceSpeechReset() {
        voiceSpeech.generation += 1;
        voiceSpeech.queue = [];
        voiceSpeech.pending = "";
        voiceSpeech.cursor = 0;
        voiceSpeech.finished = false;
        voiceSpeechDropPrefetch();
        stopVoiceSpeechAudio();
        if (voiceSpeech.doneResolve) {
            const resolve = voiceSpeech.doneResolve;
            voiceSpeech.doneResolve = null;
            resolve();
        }
    }
    function setVoiceDuck(ducked) {
        voiceSpeech.ducked = ducked;
        if (voiceSpeech.audio) voiceSpeech.audio.volume = ducked ? 0.3 : 1;
    }
    function voiceSpeechMaybeDone() {
        if (voiceSpeech.finished && !voiceSpeech.running && voiceSpeech.queue.length === 0 && voiceSpeech.doneResolve) {
            const resolve = voiceSpeech.doneResolve;
            voiceSpeech.doneResolve = null;
            resolve();
        }
    }
    function voiceSpeechBeginTurn() {
        if (!voiceMode.active) return;
        voiceSpeech.generation += 1;
        voiceSpeech.queue = [];
        voiceSpeech.pending = "";
        voiceSpeech.cursor = 0;
        voiceSpeech.finished = false;
        voiceSpeech.muted = false;
        voiceSpeech.donePromise = new Promise(resolve => {
            voiceSpeech.doneResolve = resolve;
        });
    }
    function voiceSpeechFeed(fullText) {
        if (!voiceMode.active || voiceSpeech.muted || voiceSpeech.finished) return;
        const text = String(fullText || "");
        if (text.length <= voiceSpeech.cursor) return;
        voiceSpeech.pending += text.slice(voiceSpeech.cursor);
        voiceSpeech.cursor = text.length;
        const parts = voiceSpeech.pending.split(/(?<=[。！？!?；;])/);
        let rest = parts.pop() || "";
        let merged = "";
        const sentences = [];
        for (const part of parts) {
            merged += part;
            const sentence = getPlainTextForSpeech(merged).trim();
            if (sentence.length >= 8) {
                sentences.push(sentence);
                merged = "";
            }
        }
        voiceSpeech.pending = merged + rest;
        for (const sentence of sentences) voiceSpeech.queue.push(sentence);
        if (sentences.length > 0) {
            if (voiceMode.phase !== "speaking") {
                voiceMode.phase = "speaking";
                startVoiceMonitor(voiceMode.turnGen, null);
            }
            void voiceSpeechPump();
        }
    }
    function voiceSpeechFinish() {
        if (!voiceMode.active) return;
        const tail = getPlainTextForSpeech(voiceSpeech.pending).trim();
        voiceSpeech.pending = "";
        if (tail.length >= 2) voiceSpeech.queue.push(tail);
        voiceSpeech.finished = true;
        if (voiceSpeech.queue.length && !voiceSpeech.muted) {
            if (voiceMode.phase !== "speaking") {
                voiceMode.phase = "speaking";
                startVoiceMonitor(voiceMode.turnGen, null);
            }
            void voiceSpeechPump();
        } else {
            voiceSpeechMaybeDone();
        }
    }
    async function voiceSpeechRequestUrl(sentence) {
        const response = await requestSpeech(sentence);
        const blob = await response.blob();
        return URL.createObjectURL(blob);
    }
    function voiceSpeechDropPrefetch() {
        const entry = voiceSpeech.prefetch;
        voiceSpeech.prefetch = null;
        if (!entry) return;
        if (entry.url) URL.revokeObjectURL(entry.url);
        if (entry.promise) entry.promise.catch(() => {});
    }
    function voiceSpeechStartPrefetch() {
        const next = voiceSpeech.queue[0];
        if (!next) return;
        const gen = voiceSpeech.generation;
        if (voiceSpeech.prefetch && voiceSpeech.prefetch.sentence === next && voiceSpeech.prefetch.gen === gen) return;
        voiceSpeechDropPrefetch();
        const entry = {sentence: next, gen: gen, url: "", promise: null, taken: false};
        entry.promise = voiceSpeechRequestUrl(next).then(url => {
            if (!voiceMode.active || entry.gen !== voiceSpeech.generation || (voiceSpeech.prefetch !== entry && !entry.taken)) {
                URL.revokeObjectURL(url);
                throw new Error("预合成已失效");
            }
            entry.url = url;
            return url;
        });
        entry.promise.catch(() => {});
        voiceSpeech.prefetch = entry;
    }
    async function voiceSpeechPump() {
        if (voiceSpeech.running || !voiceMode.active) return;
        if (!voiceSpeech.queue.length) {
            voiceSpeechMaybeDone();
            return;
        }
        voiceSpeech.running = true;
        const gen = voiceSpeech.generation;
        const sentence = voiceSpeech.queue.shift();
        let url = "";
        try {
            const cached = voiceSpeech.prefetch;
            if (cached && cached.sentence === sentence && cached.gen === gen) {
                cached.taken = true;
                voiceSpeech.prefetch = null;
                try {
                    url = await cached.promise;
                } catch (error) {
                    url = "";
                }
            } else {
                voiceSpeechDropPrefetch();
            }
            if (!url) url = await voiceSpeechRequestUrl(sentence);
            if (!voiceMode.active || gen !== voiceSpeech.generation) return;
            voiceSpeech.audioUrl = url;
            const audio = new Audio(url);
            audio.volume = voiceSpeech.ducked ? 0.3 : 1;
            voiceSpeech.audio = audio;
            const playback = new Promise((resolve, reject) => {
                voiceSpeech.stopResolve = resolve;
                audio.onended = resolve;
                audio.onerror = () => reject(new Error("播放失败"));
                audio.play().catch(reject);
            });
            voiceSpeechStartPrefetch();
            await playback;
        } catch (error) {
            console.error("语音对话播放失败:", error);
        } finally {
            voiceSpeech.stopResolve = null;
            if (voiceSpeech.audioUrl === url) {
                if (voiceSpeech.audio) {
                    try { voiceSpeech.audio.pause(); } catch (error) {}
                    voiceSpeech.audio = null;
                }
                voiceSpeech.audioUrl = "";
                URL.revokeObjectURL(url);
            } else if (url) {
                URL.revokeObjectURL(url);
            }
            voiceSpeech.running = false;
            if (!voiceMode.active || gen !== voiceSpeech.generation) {
                voiceSpeechMaybeDone();
                return;
            }
            if (voiceSpeech.queue.length) void voiceSpeechPump();
            else voiceSpeechMaybeDone();
        }
    }
    async function transcribeAudioBlob(blob) {
        const formData = new FormData();
        const audioType = blob.type || "audio/webm";
        const audioExtension = /mp4|m4a|aac/i.test(audioType) ? "m4a" : /ogg/i.test(audioType) ? "ogg" : /wav/i.test(audioType) ? "wav" : "webm";
        formData.append("file", blob, `voice.${audioExtension}`);
        formData.append("model", "TeleAI/TeleSpeechASR");
        const response = await fetch("/api/transcriptions", {
            method: "POST",
            body: formData
        });
        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            throw new Error(errorBody.error?.message || errorBody.message || `转写失败（${response.status}）`);
        }
        const data = await response.json();
        return String(data.text || "").trim();
    }
    function voiceListen(gen) {
        if (!voiceMode.active || gen !== voiceMode.generation) return;
        if (voiceMode.recorder || !voiceMode.stream) return;
        voiceMode.phase = "listening";
        voiceMode.barged = false;
        let recorder;
        try {
            const mimeType = pickRecorderMimeType();
            recorder = new MediaRecorder(voiceMode.stream, mimeType ? {mimeType} : undefined);
        } catch (error) {
            showToast(`无法开始录音：${error.message || error.name}`, "error");
            return;
        }
        voiceMode.recorder = recorder;
        voiceMode.chunks = [];
        recorder.ondataavailable = event => {
            if (event.data && event.data.size > 0) voiceMode.chunks.push(event.data);
        };
        recorder.onstop = () => {
            stopVoiceMonitor();
            const blob = new Blob(voiceMode.chunks, {type: recorder.mimeType || "audio/webm"});
            voiceMode.chunks = [];
            voiceMode.recorder = null;
            if (!voiceMode.active || gen !== voiceMode.generation) return;
            void voiceHandleUtterance(blob, gen);
        };
        recorder.start();
        startVoiceMonitor(gen, recorder);
    }
    function startVoiceMonitor(gen, recorder) {
        stopVoiceMonitor();
        const startedAt = Date.now();
        let spoken = false;
        let silentSince = 0;
        let loudTicks = 0;
        const echoSamples = [];
        let echoBaseline = 0;
        voiceMode.monitor = setInterval(() => {
            if (!voiceMode.active || gen !== voiceMode.generation) {
                stopVoiceMonitor();
                return;
            }
            const rms = readVoiceLevel();
            if (voiceMode.phase === "listening" && recorder) {
                if (rms > 0.02) {
                    spoken = true;
                    silentSince = 0;
                } else if (spoken) {
                    if (!silentSince) silentSince = Date.now();
                    else if (Date.now() - silentSince > 1200) stopVoiceRecorder();
                }
                if (Date.now() - startedAt > 30000) stopVoiceRecorder();
            } else if (voiceMode.phase === "speaking") {
                if (Date.now() - startedAt < 1000) {
                    echoSamples.push(rms);
                    return;
                }
                if (!echoBaseline) {
                    const sorted = echoSamples.slice().sort((a, b) => a - b);
                    echoBaseline = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0.02;
                }
                const threshold = Math.min(0.15, Math.max(0.05, echoBaseline * 1.6 + 0.01));
                if (rms > threshold) {
                    loudTicks += 1;
                    if (loudTicks === 1) setVoiceDuck(true);
                    if (loudTicks >= 5) voiceBargeIn(gen);
                } else {
                    if (loudTicks > 0) setVoiceDuck(false);
                    loudTicks = 0;
                }
            }
        }, 120);
    }
    function voiceBargeIn(gen) {
        if (!voiceMode.active || gen !== voiceMode.generation || voiceMode.phase !== "speaking") return;
        voiceMode.barged = true;
        voiceSpeech.muted = true;
        voiceSpeechReset();
        stopVoiceMonitor();
        stopActiveSpeech();
        setTimeout(() => {
            if (voiceMode.active && gen === voiceMode.generation) voiceListen(gen);
        }, 150);
    }
    async function voiceHandleUtterance(blob, gen) {
        if (!voiceMode.active || gen !== voiceMode.generation) return;
        if (!blob || blob.size === 0) {
            voiceListen(gen);
            return;
        }
        voiceMode.phase = "thinking";
        let text = "";
        try {
            text = await transcribeAudioBlob(blob);
        } catch (error) {
            console.error("语音对话转写失败:", error);
            showToast(error.message || "语音转写失败", "error");
            if (voiceMode.active && gen === voiceMode.generation) setTimeout(() => voiceListen(gen), 800);
            return;
        }
        if (!voiceMode.active || gen !== voiceMode.generation) return;
        if (!text) {
            voiceListen(gen);
            return;
        }
        showToast(`听到：${text.slice(0, 40)}${text.length > 40 ? "…" : ""}`, "info");
        voiceMode.turnGen = gen;
        voiceMode.lastSpeech = null;
        await handleChatSubmit(null, text);
        if (!voiceMode.active || gen !== voiceMode.generation) return;
        const speech = voiceMode.lastSpeech;
        voiceMode.lastSpeech = null;
        if (speech) {
            voiceMode.phase = "speaking";
            if (!voiceMode.monitor) startVoiceMonitor(gen, null);
            await speech;
            stopVoiceMonitor();
        }
        if (!voiceMode.active || gen !== voiceMode.generation) return;
        if (voiceMode.barged) {
            voiceMode.barged = false;
            return;
        }
        voiceListen(gen);
    }
    async function startVoiceMode() {
        if (voiceMode.active) return;
        if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            showToast("这个浏览器不支持语音对话", "error");
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) throw new Error("浏览器不支持音频分析");
            voiceMode.stream = stream;
            voiceMode.ctx = new AudioCtx();
            if (voiceMode.ctx.state === "suspended") {
                try { void voiceMode.ctx.resume(); } catch (error) {}
            }
            const source = voiceMode.ctx.createMediaStreamSource(stream);
            voiceMode.analyser = voiceMode.ctx.createAnalyser();
            voiceMode.analyser.fftSize = 1024;
            voiceMode.data = new Float32Array(voiceMode.analyser.fftSize);
            source.connect(voiceMode.analyser);
            voiceMode.active = true;
            voiceMode.generation += 1;
            voiceSpeechReset();
            setVoiceModeUI();
            if (window.innerWidth < 768) closeSidebar();
            showToast("语音对话已开启，直接说话，停顿 1.2 秒我就接", "success");
            voiceListen(voiceMode.generation);
        } catch (error) {
            console.error("开启语音对话失败:", error);
            stopVoiceMode(true);
            showToast(`无法使用麦克风：${error.message || error.name}`, "error");
        }
    }
    function stopVoiceMode(silent) {
        const wasActive = voiceMode.active;
        voiceMode.active = false;
        voiceMode.generation += 1;
        voiceMode.phase = "idle";
        voiceMode.barged = false;
        voiceMode.lastSpeech = null;
        stopActiveSpeech();
        voiceSpeech.muted = true;
        voiceSpeechReset();
        const recorder = voiceMode.recorder;
        voiceMode.recorder = null;
        stopVoiceMonitor();
        if (recorder && recorder.state === "recording") {
            try { recorder.stop(); } catch (error) {}
        }
        if (voiceMode.stream) voiceMode.stream.getTracks().forEach(track => track.stop());
        voiceMode.stream = null;
        if (voiceMode.ctx) {
            try { void voiceMode.ctx.close(); } catch (error) {}
            voiceMode.ctx = null;
        }
        voiceMode.analyser = null;
        voiceMode.data = null;
        setVoiceModeUI();
        if (wasActive && !silent) showToast("语音对话已结束", "info");
    }
    function toggleVoiceMode() {
        if (voiceMode.active) stopVoiceMode(false);
        else void startVoiceMode();
    }
    async function toggleHomeVoiceInput() {
        if (homeVoiceState === "transcribing") return;
        if (homeVoiceState === "recording") {
            if (homeVoiceRecorder && homeVoiceRecorder.state === "recording") homeVoiceRecorder.stop();
            return;
        }
        if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            showToast("这个浏览器不支持录音", "error");
            return;
        }
        let stream = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });
            const mimeType = pickRecorderMimeType();
            const recorder = new MediaRecorder(stream, mimeType ? {
                mimeType: mimeType
            } : undefined);
            homeVoiceRecorder = recorder;
            homeVoiceChunks = [];
            recorder.ondataavailable = event => {
                if (event.data && event.data.size > 0) homeVoiceChunks.push(event.data);
            };
            recorder.onstop = () => {
                stream.getTracks().forEach(track => track.stop());
                const blob = new Blob(homeVoiceChunks, {
                    type: recorder.mimeType || mimeType || "audio/webm"
                });
                homeVoiceChunks = [];
                homeVoiceRecorder = null;
                void transcribeHomeVoice(blob);
            };
            recorder.start();
            setHomeVoiceState("recording");
        } catch (error) {
            if (stream) stream.getTracks().forEach(track => track.stop());
            console.error("无法开始语音输入:", error);
            setHomeVoiceState("idle");
            showToast(`无法使用麦克风：${error.message || error.name}`, "error");
        }
    }
    async function transcribeHomeVoice(blob) {
        if (!blob || blob.size === 0) {
            setHomeVoiceState("idle");
            showToast("没有录到声音", "error");
            return;
        }
        setHomeVoiceState("transcribing");
        try {
            const formData = new FormData;
            const audioType = blob.type || "audio/webm";
            const audioExtension = /mp4|m4a|aac/i.test(audioType) ? "m4a" : /ogg/i.test(audioType) ? "ogg" : /wav/i.test(audioType) ? "wav" : "webm";
            formData.append("file", blob, `voice.${audioExtension}`);
            formData.append("model", "TeleAI/TeleSpeechASR");
            const response = await fetch("/api/transcriptions", {
                method: "POST",
                body: formData
            });
            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}));
                throw new Error(errorBody.error?.message || errorBody.message || `转写失败（${response.status}）`);
            }
            const data = await response.json();
            const text = String(data.text || "").trim();
            if (!text) throw new Error("没有识别到内容");
            const existing = promptInput.value.trim();
            promptInput.value = existing ? `${existing} ${text}` : text;
            autoGrowPromptInput();
            promptInput.focus();
            showToast("语音已转成文字，确认后发送", "success");
        } catch (error) {
            console.error("语音输入转写失败:", error);
            showToast(error.message || "语音转写失败", "error");
        } finally {
            setHomeVoiceState("idle");
        }
    }
    async function startRecording() {
        let stream = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });
            const mimeType = pickRecorderMimeType();
            const recorder = new MediaRecorder(stream, mimeType ? {
                mimeType: mimeType
            } : undefined);
            mediaRecorder = recorder;
            recorder.onstart = () => {
                audioChunks = [];
                startRecordBtn.disabled = true;
                stopRecordBtn.disabled = false;
                recordingStatus.textContent = "正在录音...";
            };
            recorder.ondataavailable = event => {
                if (event.data && event.data.size > 0) audioChunks.push(event.data);
            };
            recorder.onstop = () => {
                stream.getTracks().forEach(track => track.stop());
                stream = null;
                startRecordBtn.disabled = false;
                stopRecordBtn.disabled = true;
                recordingStatus.textContent = "录音结束，正在处理...";
                const audioBlob = new Blob(audioChunks, {
                    type: recorder.mimeType || mimeType || "audio/webm"
                });
                void handleAudioTranscription(audioBlob);
            };
            recorder.start();
        } catch (error) {
            if (stream) stream.getTracks().forEach(track => track.stop());
            console.error("无法开始录音:", error);
            recordingStatus.textContent = `录音错误: ${error.message}`;
        }
    }
    function stopRecording() {
        if (mediaRecorder && mediaRecorder.state === "recording") {
            mediaRecorder.stop();
        }
    }
    function sleepWithSignal(ms, signal) {
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(new DOMException("Aborted", "AbortError"));
                return;
            }
            const timer = setTimeout(() => {
                signal?.removeEventListener("abort", onAbort);
                resolve();
            }, ms);
            const onAbort = () => {
                clearTimeout(timer);
                reject(new DOMException("Aborted", "AbortError"));
            };
            signal?.addEventListener("abort", onAbort, { once: true });
        });
    }
    async function handleVideoGeneration() {
        if (videoAbortController) {
            videoAbortController.abort();
            return;
        }
        const prompt = videoPromptInput.value.trim();
        if (!prompt) {
            showToast("请输入视频描述", "error");
            return;
        }
        const imageFile = videoImageInput.files?.[0];
        const controller = new AbortController;
        videoAbortController = controller;
        generateVideoBtn.disabled = false;
        generateVideoBtn.textContent = "取消生成";
        videoResult.textContent = "正在提交视频任务...";
        try {
            const image = imageFile ? await prepareChatImage(imageFile) : undefined;
            const response = await fetch("/api/videos", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                signal: controller.signal,
                body: JSON.stringify({
                    model: "Wan-AI/Wan2.2-I2V-A14B",
                    prompt: prompt,
                    image_size: "1280x720",
                    ...image ? {
                        image: image
                    } : {}
                })
            });
            const submitBody = await response.json();
            if (!response.ok) {
                throw new Error(submitBody.error?.message || submitBody.message || `提交失败（${response.status}）`);
            }
            const requestId = submitBody.requestId || submitBody.request_id;
            if (!requestId) throw new Error("视频服务没有返回任务编号");
            for (let attempt = 0; attempt < 120; attempt += 1) {
                videoResult.textContent = attempt === 0 ? "已排队，准备生成..." : `视频生成中，已等待 ${attempt * 5} 秒...`;
                await sleepWithSignal(5e3, controller.signal);
                const statusResponse = await fetch("/api/video-status", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    signal: controller.signal,
                    body: JSON.stringify({
                        requestId: requestId
                    })
                });
                const statusBody = await statusResponse.json();
                if (!statusResponse.ok) {
                    throw new Error(statusBody.error?.message || statusBody.message || `查询状态失败（${statusResponse.status}）`);
                }
                if (statusBody.status === "Failed") {
                    throw new Error(statusBody.reason || "视频生成失败");
                }
                if (statusBody.status === "Succeed") {
                    const videoUrl = statusBody.results?.videos?.[0]?.url;
                    if (!videoUrl) throw new Error("任务成功但未返回视频地址");
                    const video = document.createElement("video");
                    video.src = videoUrl;
                    video.playsInline = true;
                    videoResult.replaceChildren(createMediaPlayer(video, "视频"));
                    return;
                }
            }
            throw new Error("视频生成等待超过10分钟，请稍后查看服务状态");
        } catch (error) {
            if (controller.signal.aborted || error.name === "AbortError") {
                videoResult.textContent = "已取消视频生成。";
            } else {
                console.error("请求错误:", error);
                videoResult.textContent = `出现错误: ${error.message}`;
            }
        } finally {
            if (videoAbortController === controller) videoAbortController = null;
            toggleButton(generateVideoBtn, false, "生成视频");
        }
    }
    function isAbortError(error) {
        if (!error) return false;
        return error.name === "AbortError" || error.code === 20 || chatAbortRequested;
    }
    function discardLiveMessage(live) {
        if (!live) return;
        if (live.renderFrame) {
            cancelAnimationFrame(live.renderFrame);
            live.renderFrame = 0;
        }
        live.element.remove();
    }
    async function streamChatCompletion(endpoint, payload, onDelta, onRetry) {
        const controller = new AbortController;
        streamAbortController = controller;
        try {
            for (let attempt = 0; attempt < 2; attempt += 1) {
                try {
                    return await streamChatCompletionAttempt(endpoint, payload, onDelta, controller.signal);
                } catch (error) {
                    const retryableStatus = error.status === 429 || error.status >= 500;
                    const retryableNetworkError = error instanceof TypeError;
                    if (attempt === 1 || controller.signal.aborted || error.name === "AbortError" || (!retryableStatus && !retryableNetworkError)) {
                        throw error;
                    }
                    if (typeof onRetry === "function") onRetry(attempt + 1);
                    await new Promise(resolve => setTimeout(resolve, 300));
                    if (controller.signal.aborted) throw error;
                }
            }
        } finally {
            if (streamAbortController === controller) streamAbortController = null;
        }
    }
    async function streamChatCompletionAttempt(endpoint, payload, onDelta, signal) {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            signal,
            body: JSON.stringify({
                ...payload,
                stream: true
            })
        });
        if (!response.ok) {
            const raw = await response.text().catch(() => "");
            let errorBody = null;
            try {
                errorBody = raw ? JSON.parse(raw) : null;
            } catch {
                errorBody = null;
            }
            const upstreamMessage = errorBody?.error?.message || errorBody?.message;
            const requestId = errorBody?.error?.request_id;
            const detail = upstreamMessage || (errorBody ? `HTTP 状态：${response.status}` : `HTTP 状态：${response.status}（响应不是 JSON）`);
            const error = new Error(`API 请求失败：${detail}${requestId ? ` · 请求编号 ${requestId}` : ""}`);
            error.status = response.status;
            throw error;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder;
        let buffer = "";
        const acc = {
            content: "",
            reasoning: "",
            toolCalls: [],
            usage: null
        };
        while (true) {
            const {done: done, value: value} = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, {
                stream: true
            });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                const data = trimmed.slice(5).trim();
                if (data === "[DONE]") continue;
                let chunk;
                try {
                    chunk = JSON.parse(data);
                } catch {
                    continue;
                }
                if (chunk.usage) acc.usage = chunk.usage;
                const delta = chunk.choices?.[0]?.delta;
                if (!delta) continue;
                if (delta.reasoning_content || delta.reasoning || Array.isArray(delta.reasoning_details)) {
                    let reasoningDelta = delta.reasoning_content || delta.reasoning || "";
                    if (!reasoningDelta && Array.isArray(delta.reasoning_details)) {
                        reasoningDelta = delta.reasoning_details.map(item => item?.text || item?.content || "").join("");
                    }
                    if (reasoningDelta) {
                        acc.reasoning += reasoningDelta;
                        onDelta("reasoning", acc.reasoning);
                    }
                }
                if (delta.content) {
                    acc.content += delta.content;
                    onDelta("content", acc.content);
                }
                const unknownKeys = Object.keys(delta).filter(k => ![ "role", "content", "reasoning_content", "reasoning", "reasoning_details", "tool_calls" ].includes(k));
                const freshKeys = unknownKeys.filter(k => !reportedUnknownDeltaKeys.has(k));
                if (freshKeys.length) {
                    freshKeys.forEach(k => reportedUnknownDeltaKeys.add(k));
                    console.log("未知 delta 字段:", freshKeys.join(","), JSON.stringify(delta).slice(0, 300));
                }
                if (delta.tool_calls) {
                    for (const tc of delta.tool_calls) {
                        const idx = tc.index ?? 0;
                        acc.toolCalls[idx] ||= {
                            id: "",
                            type: "function",
                            function: {
                                name: "",
                                arguments: ""
                            }
                        };
                        if (tc.id && !acc.toolCalls[idx].id) acc.toolCalls[idx].id = tc.id;
                        if (tc.function?.name && !acc.toolCalls[idx].function.name) acc.toolCalls[idx].function.name = tc.function.name;
                        if (tc.function?.arguments) acc.toolCalls[idx].function.arguments += tc.function.arguments;
                    }
                }
            }
        }
        return acc;
    }
    function ensureLiveMessage(live, statusMessage) {
        if (live) return live;
        chatEmptyState.remove();
        const element = document.createElement("div");
        element.classList.add("message", "assistant-message");
        const reasoningBlock = document.createElement("details");
        reasoningBlock.className = "reasoning-block";
        reasoningBlock.open = true;
        const summary = document.createElement("summary");
        summary.textContent = "思考过程";
        const reasoningStatus = document.createElement("div");
        reasoningStatus.className = "reasoning-status";
        const reasoningBody = document.createElement("div");
        reasoningBody.className = "reasoning-content";
        reasoningBlock.append(summary, reasoningStatus, reasoningBody);
        reasoningBlock.hidden = !deepThought.checked;
        const contentEl = document.createElement("div");
        contentEl.className = "assistant-markdown";
        element.append(reasoningBlock, contentEl);
        chatHistory.insertBefore(element, statusMessage && statusMessage.isConnected ? statusMessage : null);
        live = {
            element: element,
            reasoningBlock: reasoningBlock,
            summaryEl: summary,
            reasoningStatus: reasoningStatus,
            reasoningBody: reasoningBody,
            contentEl: contentEl,
            pendingContent: "",
            renderFrame: 0,
            startedAt: Date.now()
        };
        if (activeRunStatus) setLiveStatus(live, activeRunStatus.label, activeRunStatus.detail);
        return live;
    }
    function setLiveStatus(live, label, detail) {
        if (!live || !live.reasoningStatus) return;
        const seconds = Math.max(0, Math.round((Date.now() - (live.startedAt || Date.now())) / 1000));
        const parts = [label];
        if (detail) parts.push(detail);
        if (seconds >= 1) parts.push(`${seconds} 秒`);
        const text = parts.join(" · ");
        if (live.reasoningStatus.textContent !== text) live.reasoningStatus.textContent = text;
    }
    function updateLiveMessage(live, kind, text, statusMessage) {
        live = ensureLiveMessage(live, statusMessage);
        if (kind === "reasoning") {
            live.reasoningBlock.hidden = false;
            const combined = live.accumReasoning ? `${live.accumReasoning}\n\n${text}` : text;
            live.reasoningBody.textContent = combined;
            const summaryEl = live.summaryEl || live.reasoningBlock.querySelector("summary");
            if (summaryEl) summaryEl.textContent = `思考过程 · ${combined.length} 字 · 思考中`;
        } else {
            if (live.reasoningBody.textContent) {
                live.pendingReasoning = live.reasoningBody.textContent;
                live.reasoningBlock.open = false;
            }
            live.pendingContent = live.accumContent ? `${live.accumContent}\n\n${text}` : text;
            if (!live.renderFrame) {
                live.renderFrame = requestAnimationFrame(() => {
                    live.renderFrame = 0;
                    renderAssistantMarkdown(live.contentEl, live.pendingContent);
                });
            }
        }
        chatHistory.scrollTop = chatHistory.scrollHeight;
        return live;
    }
    function finalizeLiveMessage(live, text, usage, sources, tools, messageIndex = -1) {
        if (live.renderFrame) {
            cancelAnimationFrame(live.renderFrame);
            live.renderFrame = 0;
        }
        renderAssistantMarkdown(live.contentEl, text);
        if (live.fullReasoning && String(live.reasoningBody.textContent || "").trim() !== live.fullReasoning) {
            live.reasoningBody.textContent = live.fullReasoning;
            live.reasoningBlock.hidden = false;
        }
        const summaryEl = live.reasoningBlock.querySelector("summary");
        live.reasoningBlock.open = false;
        const elapsed = Math.max(1, Math.round((Date.now() - (live.startedAt || Date.now())) / 1000));
        if (!live.reasoningBlock.hidden) {
            const reasoningChars = String(live.reasoningBody.textContent || "").trim().length;
            if (summaryEl) summaryEl.textContent = reasoningChars > 0 ? `思考过程 · ${reasoningChars} 字 · 用时 ${elapsed} 秒` : `思考过程 · 用时 ${elapsed} 秒`;
            if (live.reasoningStatus) {
                const hadReasoning = reasoningChars > 0;
                if (hadReasoning) {
                    live.reasoningStatus.textContent = `思考完成 · 共 ${reasoningChars} 字 · 用时 ${elapsed} 秒`;
                } else {
                    live.reasoningBlock.hidden = true;
                }
            }
        }
        if (tools && tools.length > 0) {
            const traceEl = renderToolTrace(tools);
            if (traceEl) live.element.insertBefore(traceEl, live.reasoningBlock);
        }
        if (sources && sources.length > 0) {
            const sourceEl = renderSources(sources);
            if (sourceEl) live.element.insertBefore(sourceEl, live.reasoningBlock);
        }
        if (usage) {
            const metrics = document.createElement("small");
            metrics.classList.add("message-meta");
            const details = [];
            if (Number.isFinite(usage.prompt_tokens)) details.push(`输入 ${usage.prompt_tokens}`);
            if (Number.isFinite(usage.completion_tokens)) details.push(`输出 ${usage.completion_tokens}`);
            if (Number.isFinite(usage.prompt_cache_hit_tokens)) details.push(`缓存命中 ${usage.prompt_cache_hit_tokens}`);
            if (elapsed) details.push(`用时 ${elapsed} 秒`);
            metrics.textContent = details.join(" · ");
            if (details.length > 0) live.element.appendChild(metrics);
        }
        appendMessageActions(live.element, text || "", messageIndex, "assistant");
    }
    function renderAssistantMarkdown(container, text) {
        const content = typeof text === "string" ? text : "";
        try {
            if (typeof marked === "undefined" || typeof marked.parse !== "function" || typeof DOMPurify === "undefined") {
                container.textContent = content;
                return;
            }
            container.innerHTML = DOMPurify.sanitize(marked.parse(content), {
                USE_PROFILES: {
                    html: true
                },
                FORBID_TAGS: [ "style", "form", "input", "button", "textarea", "select", "option" ],
                FORBID_ATTR: [ "style" ],
                ALLOW_DATA_ATTR: false
            });
            container.querySelectorAll("a[href]").forEach(link => {
                const href = link.getAttribute("href") || "";
                if (!/^(https?:\/\/|#|\/)/i.test(href)) {
                    link.removeAttribute("href");
                    return;
                }
                if (/^https?:\/\//i.test(href)) {
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    const label = (link.textContent || "").trim();
                    const isBareLink = label === href || /^https?:\/\//i.test(label);
                    if (isBareLink) {
                        let host = "";
                        try {
                            host = new URL(href).hostname.replace(/^www\./i, "");
                        } catch (error) {
                            host = "";
                        }
                        if (host) {
                            link.classList.add("md-link-card");
                            link.textContent = "";
                            const icon = document.createElement("span");
                            icon.className = "md-link-icon";
                            icon.textContent = host.charAt(0);
                            const body = document.createElement("span");
                            body.className = "md-link-body";
                            const hostEl = document.createElement("span");
                            hostEl.className = "md-link-host";
                            hostEl.textContent = host;
                            const urlEl = document.createElement("span");
                            urlEl.className = "md-link-url";
                            urlEl.textContent = href.replace(/^https?:\/\//i, "");
                            body.append(hostEl, urlEl);
                            link.append(icon, body);
                        }
                    }
                }
            });
            container.querySelectorAll("table").forEach(table => {
                const wrapper = document.createElement("div");
                wrapper.className = "markdown-table-wrap";
                table.parentNode.insertBefore(wrapper, table);
                wrapper.appendChild(table);
            });
        } catch (error) {
            console.error("Markdown 渲染失败:", error);
            container.textContent = content;
        }
    }
    const CHAT_9527_MODELS = new Set([ "gpt-6-astra", "gpt-6-sol", "gpt-5.6-luna", "claude-opus-5", "grok-4.7" ]);
    function getChatEndpoint(model) {
        if (customModelsActive) return customEndpoints[model] || "/api/chat";
        return CHAT_9527_MODELS.has(model) ? "/api/chat9527" : "/api/chat";
    }
    function isVisionModel(model) {
        if (customModelsActive) return customVisionModels.has(model) || (verifiedModelCapabilities[model] || []).includes("视觉");
        return model === "Pro/moonshotai/Kimi-K2.6" || model === "claude-opus-5" || model === "gpt-5.6-luna" || model === "gpt-6-sol" || model === "gpt-6-astra" || model === "grok-4.7" || model === "deepseek-flash";
    }
    function supportsWebSearch(model) {
        return (verifiedModelCapabilities[model] || []).includes("工具调用") || CHAT_9527_MODELS.has(model);
    }
    function supportsReasoningToggle(model) {
        if (customModelsActive) return Boolean(modelReasoningEfforts[model]) || Boolean(customReasoningFormats[model]) || (verifiedModelCapabilities[model] || []).includes("推理");
        return model === "deepseek-ai/DeepSeek-V4-Pro" || model === "zai-org/GLM-5.3" || model === "Pro/moonshotai/Kimi-K2.6" || model.startsWith("Qwen/") || model === "deepseek-flash" || CHAT_9527_MODELS.has(model);
    }
    function supportsReasoningEffort(model) {
        if (customModelsActive) return Boolean(modelReasoningEfforts[model]);
        return model === "deepseek-ai/DeepSeek-V4-Pro" || model === "Pro/moonshotai/Kimi-K2.6" || !!modelReasoningEfforts[model];
    }
    function updateReasoningEffortOptions(model) {
        const config = modelReasoningEfforts[model];
        reasoningEffort.innerHTML = "";
        if (!config) {
            reasoningEffort.disabled = true;
            const group = reasoningEffort.closest(".form-group");
            if (group) group.classList.add("feature-disabled");
            return;
        }
        reasoningEffort.disabled = false;
        const group = reasoningEffort.closest(".form-group");
        if (group) group.classList.remove("feature-disabled");
        const prevValue = reasoningEffort.value || savedReasoningEffort;
        config.options.forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = effortLabels[value] || value;
            reasoningEffort.appendChild(option);
        });
        reasoningEffort.value = config.options.includes(prevValue) ? prevValue : config.defaultValue;
        savedReasoningEffort = "";
    }
    function supportsJsonMode(model) {
        return model === "deepseek-ai/DeepSeek-V4-Pro" || model === "zai-org/GLM-5.3" || model === "Pro/moonshotai/Kimi-K2.6" || model === "claude-opus-5" || model === "deepseek-flash" || CHAT_9527_MODELS.has(model);
    }
    function setFeatureSelect(select, supported, reason) {
        select.disabled = !supported;
        if (!supported && select.value) {
            select.value = "";
            select.dispatchEvent(new Event("change", {
                bubbles: true
            }));
        }
        const control = select.closest(".select-control");
        const group = select.closest(".form-group");
        if (control) {
            control.classList.toggle("feature-disabled", !supported);
            const trigger = control.querySelector(".select-trigger");
            if (trigger) trigger.disabled = !supported;
        }
        if (group) group.title = supported ? "" : reason;
    }
    function setFeatureSwitch(input, supported, reason) {
        input.disabled = !supported;
        if (!supported && input.checked) input.checked = false;
        const group = input.closest(".form-group");
        if (group) {
            group.classList.toggle("feature-disabled", !supported);
            group.title = supported ? "" : reason;
        }
    }
    function annotateToolHistory(messages) {
        return messages.map(message => {
            if (!message || message.role !== "assistant" || !Array.isArray(message.tools) || message.tools.length === 0) return message;
            const labels = [...new Set(message.tools
                .filter(item => item && item.name)
                .map(item => item.status === "ok" ? item.name : `${item.name}（未成功）`))];
            if (labels.length === 0) return message;
            const note = `（本轮使用了工具：${labels.join("、")}）`;
            if (typeof message.content === "string") {
                return {...message, content: `${message.content}\n\n${note}`};
            }
            if (Array.isArray(message.content)) {
                return {...message, content: [...message.content, {type: "text", text: note}]};
            }
            return message;
        });
    }
    function sanitizeMessagesForModel(messages) {
        const supportsVision = isVisionModel(modelSelect.value);
        if (supportsVision) return messages;
        return messages.map(message => {
            if (!message || typeof message.content !== "object" || !Array.isArray(message.content)) {
                return message;
            }
            const sanitizedContent = message.content.map(part => {
                if (part && part.type === "image_url") {
                    return {
                        type: "text",
                        text: "[图片已忽略：当前模型仅支持文本输入]"
                    };
                }
                return part;
            });
            return {
                ...message,
                content: sanitizedContent
            };
        });
    }
    function buildReasoningOptions(model, deepThoughtEnabled) {
        const config = modelReasoningEfforts[model];
        let effort = reasoningEffort.value || config?.defaultValue || "high";
        if (config && !config.options.includes(effort)) effort = config.defaultValue;
        if (customModelsActive) {
            const format = customReasoningFormats[model];
            if (!format) return {};
            if (format === "enable_thinking") return {
                enable_thinking: deepThoughtEnabled
            };
            if (format === "both") return {
                enable_thinking: deepThoughtEnabled,
                ...config && deepThoughtEnabled ? {
                    reasoning_effort: effort
                } : {}
            };
            if (!config) return {};
            return deepThoughtEnabled ? {
                reasoning_effort: effort
            } : {};
        }
        if (model === "deepseek-ai/DeepSeek-V4-Pro") {
            return {
                enable_thinking: deepThoughtEnabled,
                ...deepThoughtEnabled ? {
                    reasoning_effort: effort
                } : {}
            };
        }
        if (model === "deepseek-flash") {
            return deepThoughtEnabled ? {reasoning_effort: effort} : {};
        }
        if (model === "zai-org/GLM-5.3" || model.startsWith("Qwen/")) {
            return {
                enable_thinking: deepThoughtEnabled
            };
        }
        if (model === "Pro/moonshotai/Kimi-K2.6") {
            return {
                enable_thinking: deepThoughtEnabled,
                ...deepThoughtEnabled ? {
                    reasoning_effort: effort
                } : {}
            };
        }
        if (CHAT_9527_MODELS.has(model)) {
            if (!config || !deepThoughtEnabled) return {};
            return {
                reasoning_effort: effort
            };
        }
        return {};
    }
    function updateModelCapabilities() {
        const capabilities = verifiedModelCapabilities[modelSelect.value] || [];
        modelCapabilities.textContent = capabilities.length ? `已验证: ${capabilities.join(" · ")}` : "能力信息暂未验证";
        const supportsVision = isVisionModel(modelSelect.value);
        attachImageBtn.disabled = !supportsVision;
        attachImageBtn.title = supportsVision ? "添加图片" : "当前模型不支持图片，请切换到支持视觉的模型";
        cameraBtn.disabled = !supportsVision;
        cameraBtn.title = supportsVision ? "打开摄像头拍照" : "当前模型不支持图片，请切换到支持视觉的模型";
        setFeatureSwitch(webSearchEnabled, supportsWebSearch(modelSelect.value), "当前模型不支持联网搜索");
        setFeatureSwitch(deepThought, supportsReasoningToggle(modelSelect.value), "当前模型不支持深度思考");
        setFeatureSelect(reasoningEffort, supportsReasoningEffort(modelSelect.value), "当前模型不支持推理档位");
        updateReasoningEffortOptions(modelSelect.value);
        setFeatureSwitch(jsonMode, supportsJsonMode(modelSelect.value), "当前模型不支持 JSON 模式");
        setFeatureSelect(toolChoice, supportsWebSearch(modelSelect.value), "当前模型不支持联网搜索，无法设置工具调用策略");
        syncSearchReasoningConflict();
        syncCustomSelect(modelSelect);
        syncCustomSelect(reasoningEffort);
        syncCustomSelect(toolChoice);
        saveSettings();
    }
    function syncSearchReasoningConflict() {
        if (!CHAT_9527_MODELS.has(modelSelect.value)) return;
        if (webSearchEnabled.checked && deepThought.checked) deepThought.checked = false;
        const searchOk = supportsWebSearch(modelSelect.value) && !deepThought.checked;
        const thoughtOk = supportsReasoningToggle(modelSelect.value) && !webSearchEnabled.checked;
        setFeatureSwitch(webSearchEnabled, searchOk, deepThought.checked ? "当前模型深度思考时不支持联网搜索" : "当前模型不支持联网搜索");
        setFeatureSwitch(deepThought, thoughtOk, webSearchEnabled.checked ? "当前模型联网搜索时不支持深度思考" : "当前模型不支持深度思考");
    }
    function getMessageText(content) {
        if (typeof content === "string") return content;
        if (!Array.isArray(content)) return "";
        return content.filter(part => part.type === "text").map(part => part.text).join("\n");
    }
    function renderChatImagePreviews() {
        imagePreviewUrls.forEach(url => URL.revokeObjectURL(url));
        imagePreviewUrls = [];
        chatImagePreviews.innerHTML = "";
        pendingImageFiles.forEach((file, index) => {
            const preview = document.createElement("div");
            preview.classList.add("chat-image-preview");
            const image = document.createElement("img");
            const url = URL.createObjectURL(file);
            imagePreviewUrls.push(url);
            image.src = url;
            image.alt = file.name;
            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.textContent = "移除";
            removeButton.title = `移除 ${file.name}`;
            removeButton.addEventListener("click", () => {
                pendingImageFiles.splice(index, 1);
                renderChatImagePreviews();
            });
            preview.append(image, removeButton);
            chatImagePreviews.appendChild(preview);
        });
    }
    const FILE_TEXT_LIMIT = 12000;
    const FILE_TOTAL_LIMIT = 30000;
    const FILE_MAX_BYTES = 12 * 1024 * 1024;
    const FILE_MAX_COUNT = 3;
    const FILE_VENDOR_SCRIPTS = {
        pdf: "/static/vendor/pdf.min.js",
        mammoth: "/static/vendor/mammoth.browser.min.js",
        xlsx: "/static/vendor/xlsx.mini.min.js"
    };
    const fileVendorPromises = new Map();
    const PLAIN_TEXT_EXTENSIONS = new Set([ "txt", "md", "markdown", "json", "jsonl", "log", "yaml", "yml", "xml", "ini", "cfg", "conf", "toml", "env", "js", "mjs", "cjs", "ts", "tsx", "jsx", "vue", "svelte", "py", "java", "c", "h", "cpp", "hpp", "cc", "cs", "go", "rs", "rb", "php", "swift", "kt", "scala", "lua", "pl", "r", "m", "sql", "sh", "bash", "zsh", "ps1", "bat", "html", "htm", "css", "scss", "sass", "less", "dart", "gradle", "dockerfile", "makefile", "gitignore" ]);

    function fileExtension(name) {
        const idx = String(name || "").lastIndexOf(".");
        return idx > 0 ? String(name).slice(idx + 1).toLowerCase() : "";
    }
    function looksLikeBinary(text) {
        if (!text) return false;
        const sample = text.slice(0, 4000);
        if (sample.includes("\u0000")) return true;
        let bad = 0;
        for (let i = 0; i < sample.length; i += 1) {
            if (sample.charCodeAt(i) === 0xfffd) bad += 1;
        }
        return bad / sample.length > 0.05;
    }
    function loadFileVendor(key) {
        if (fileVendorPromises.has(key)) return fileVendorPromises.get(key);
        const src = FILE_VENDOR_SCRIPTS[key];
        const promise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = src;
            script.async = true;
            script.dataset.vendor = key;
            script.addEventListener("load", () => resolve());
            script.addEventListener("error", () => {
                fileVendorPromises.delete(key);
                reject(new Error(`解析库加载失败（${src}）`));
            });
            document.head.appendChild(script);
        });
        fileVendorPromises.set(key, promise);
        return promise;
    }
    async function extractPlainText(file) {
        const text = await file.text();
        if (looksLikeBinary(text)) throw new Error("文件不是文本格式，无法解析");
        const ext = fileExtension(file.name);
        return {
            text,
            meta: ext ? ext.toUpperCase() : "文本"
        };
    }
    async function extractPdfText(file) {
        await loadFileVendor("pdf");
        const lib = window.pdfjsLib;
        if (!lib || typeof lib.getDocument !== "function") throw new Error("PDF 解析库未就绪");
        lib.GlobalWorkerOptions.workerSrc = "/static/vendor/pdf.worker.min.js";
        const data = new Uint8Array(await file.arrayBuffer());
        const pdf = await lib.getDocument({
            data,
            disableAutoFetch: true
        }).promise;
        const numPages = pdf.numPages;
        const pageLimit = Math.min(numPages, 200);
        const pages = [];
        for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();
            const pageText = content.items.map(item => typeof item.str === "string" ? item.str : "").join(" ").replace(/[ \t]+/g, " ").trim();
            if (pageText) pages.push(`第 ${pageNumber} 页\n${pageText}`);
            if (typeof page.cleanup === "function") page.cleanup();
        }
        if (typeof pdf.destroy === "function") await pdf.destroy();
        return {
            text: pages.join("\n\n"),
            meta: `${numPages} 页${numPages > pageLimit ? `，仅解析前 ${pageLimit} 页` : ""}`
        };
    }
    async function extractDocxText(file) {
        await loadFileVendor("mammoth");
        const mammoth = window.mammoth;
        if (!mammoth || typeof mammoth.extractRawText !== "function") throw new Error("Word 解析库未就绪");
        const result = await mammoth.extractRawText({
            arrayBuffer: await file.arrayBuffer()
        });
        return {
            text: result.value || "",
            meta: "Word 文档"
        };
    }
    async function extractSheetText(file) {
        await loadFileVendor("xlsx");
        const XLSX = window.XLSX;
        if (!XLSX || typeof XLSX.read !== "function") throw new Error("表格解析库未就绪");
        const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), {
            type: "array"
        });
        const sheetNames = (workbook.SheetNames || []).slice(0, 20);
        const parts = sheetNames.map(name => {
            const sheet = workbook.Sheets[name];
            const csv = sheet ? XLSX.utils.sheet_to_csv(sheet, {
                blankrows: false
            }) : "";
            return `【工作表：${name}】\n${csv}`;
        });
        return {
            text: parts.join("\n\n"),
            meta: `${(workbook.SheetNames || []).length} 个工作表`
        };
    }
    async function extractFileText(file) {
        const ext = fileExtension(file.name);
        if (ext === "pdf") return extractPdfText(file);
        if (ext === "docx") return extractDocxText(file);
        if (ext === "doc") throw new Error("暂不支持旧版 .doc，请用 Word 另存为 .docx");
        if (ext === "xlsx" || ext === "xls") return extractSheetText(file);
        if (ext === "pptx" || ext === "ppt" || ext === "key") throw new Error("暂不支持演示文稿，可先导出为 PDF");
        if (ext === "csv" || ext === "tsv" || PLAIN_TEXT_EXTENSIONS.has(ext) || !ext) return extractPlainText(file);
        return extractPlainText(file);
    }
    async function addChatFiles(files) {
        const selected = Array.from(files || []);
        if (!selected.length) return;
        for (const file of selected) {
            if (pendingFileAttachments.length >= FILE_MAX_COUNT) {
                showToast(`每次最多添加 ${FILE_MAX_COUNT} 个文件`, "error");
                break;
            }
            if (file.size > FILE_MAX_BYTES) {
                showToast(`${file.name} 超过 ${Math.round(FILE_MAX_BYTES / 1024 / 1024)}MB，未添加`, "error");
                continue;
            }
            const entry = {
                id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                name: file.name,
                size: file.size,
                loading: true,
                text: "",
                chars: 0,
                meta: "",
                truncated: false,
                error: ""
            };
            pendingFileAttachments.push(entry);
            renderChatFileAttachments();
            try {
                const result = await extractFileText(file);
                let text = String(result.text || "").replace(/\r\n/g, "\n").trim();
                if (!text) throw new Error("没有解析出文字内容");
                if (text.length > FILE_TEXT_LIMIT) {
                    text = text.slice(0, FILE_TEXT_LIMIT);
                    entry.truncated = true;
                }
                entry.text = text;
                entry.chars = text.length;
                entry.meta = result.meta || "";
            } catch (error) {
                entry.error = error?.message || "解析失败";
            } finally {
                entry.loading = false;
                renderChatFileAttachments();
            }
        }
    }
    function renderChatFileAttachments() {
        if (!chatFileAttachments) return;
        chatFileAttachments.textContent = "";
        pendingFileAttachments.forEach(entry => {
            const chip = document.createElement("div");
            chip.className = "chat-file-chip" + (entry.loading ? " is-loading" : "") + (entry.error ? " is-error" : "");
            const name = document.createElement("span");
            name.className = "file-name";
            name.textContent = entry.name;
            const meta = document.createElement("span");
            meta.className = "file-meta";
            if (entry.loading) meta.textContent = "解析中…";
            else if (entry.error) meta.textContent = entry.error;
            else meta.textContent = `${entry.meta ? entry.meta + " · " : ""}${entry.chars} 字${entry.truncated ? " · 已截断" : ""}`;
            const remove = document.createElement("button");
            remove.type = "button";
            remove.textContent = "移除";
            remove.addEventListener("click", () => {
                pendingFileAttachments = pendingFileAttachments.filter(item => item.id !== entry.id);
                renderChatFileAttachments();
            });
            chip.append(name, meta, remove);
            chatFileAttachments.appendChild(chip);
        });
    }
    function buildFileAttachmentText(attachments) {
        if (!attachments.length) return "";
        const blocks = [];
        let total = 0;
        attachments.forEach(item => {
            const safeName = String(item.name || "附件").replace(/[【】\r\n]/g, " ").slice(0, 120);
            const header = `【附件：${safeName}${item.meta ? " · " + item.meta : ""}】`;
            if (total + item.text.length > FILE_TOTAL_LIMIT) {
                blocks.push(`${header}\n（内容过长，本次未发送）\n【附件结束】`);
                return;
            }
            total += item.text.length;
            blocks.push(`${header}\n${item.text}\n【附件结束】`);
        });
        return blocks.join("\n\n");
    }
    function renderUserTextWithFiles(container, text) {
        const pattern = /【附件：([^】\n]{1,200})】\n([\s\S]*?)\n【附件结束】/g;
        let lastIndex = 0;
        let matched = false;
        let match;
        while ((match = pattern.exec(text)) !== null) {
            matched = true;
            const before = text.slice(lastIndex, match.index).trim();
            if (before) {
                const paragraph = document.createElement("p");
                paragraph.textContent = before;
                container.appendChild(paragraph);
            }
            const details = document.createElement("details");
            details.className = "chat-file-block";
            const summary = document.createElement("summary");
            summary.textContent = `📎 ${match[1]}（${match[2].length} 字，点击展开）`;
            const pre = document.createElement("pre");
            pre.textContent = match[2];
            details.append(summary, pre);
            container.appendChild(details);
            lastIndex = pattern.lastIndex;
        }
        if (!matched) {
            container.textContent = text;
            return;
        }
        const rest = text.slice(lastIndex).trim();
        if (rest) {
            const paragraph = document.createElement("p");
            paragraph.textContent = rest;
            container.appendChild(paragraph);
        }
    }
    async function prepareChatImage(file) {
        if (![ "image/jpeg", "image/png", "image/webp" ].includes(file.type)) {
            throw new Error("图片仅支持 JPG、PNG、WebP 格式");
        }
        if (file.size > 12 * 1024 * 1024) {
            throw new Error("单张图片不能超过12MB");
        }
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .78));
        if (!blob) throw new Error("图片压缩失败");
        return new Promise((resolve, reject) => {
            const reader = new FileReader;
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("读取图片失败"));
            reader.readAsDataURL(blob);
        });
    }
    const toolStatusLabels = {
        ok: "成功",
        error: "失败",
        cancelled: "已取消",
        skipped: "未执行"
    };
    function renderToolTrace(tools) {
        if (!Array.isArray(tools) || tools.length === 0) return null;
        const wrap = document.createElement("div");
        wrap.className = "tool-trace";
        tools.forEach(tool => {
            const status = tool?.status && toolStatusLabels[tool.status] ? tool.status : "skipped";
            const item = document.createElement("span");
            item.className = `tool-trace-item tool-trace-${status}`;
            let label = `${tool?.name || "工具"} · ${toolStatusLabels[status]}`;
            if (tool?.detail) label += ` · ${String(tool.detail).slice(0, 60)}`;
            item.textContent = label;
            wrap.appendChild(item);
        });
        return wrap;
    }
    function renderSources(sources) {
        if (!Array.isArray(sources) || sources.length === 0) return null;
        const wrap = document.createElement("div");
        wrap.className = "source-cards";
        sources.slice(0, 5).forEach((source, index) => {
            const title = String(source.title || source.url || "来源").trim();
            let url = "";
            try {
                const parsed = new URL(String(source.url || ""), window.location.href);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") url = parsed.href;
            } catch {}
            if (!url) return;
            try {
                const card = document.createElement("a");
                card.href = url;
                card.target = "_blank";
                card.rel = "noopener noreferrer";
                card.className = "source-card";
                card.title = title;
                const icon = document.createElement("span");
                icon.className = "source-icon";
                icon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
                const label = document.createElement("span");
                label.className = "source-label";
                label.textContent = `[${index + 1}] ${title.length > 22 ? title.slice(0, 22) + "…" : title}`;
                card.append(icon, label);
                wrap.appendChild(card);
            } catch {
            }
        });
        if (sources.length > 5) {
            const more = document.createElement("span");
            more.className = "source-more";
            more.textContent = `+${sources.length - 5}`;
            wrap.appendChild(more);
        }
        return wrap;
    }
    function messagePlainText(content) {
        if (typeof content === "string") return content;
        if (Array.isArray(content)) {
            return content.filter(part => part && part.type === "text").map(part => part.text || "").join("\n").trim();
        }
        return "";
    }
    function activeConversationMessages() {
        return conversations[currentConversationId]?.messages || [];
    }
    function regenerateLastResponse() {
        if (isChatSubmitting) {
            showToast("正在生成中，请稍候", "info");
            return;
        }
        const messages = activeConversationMessages();
        if (!messages.length) return;
        let lastUserIndex = -1;
        for (let i = messages.length - 1; i >= 0; i -= 1) {
            if (messages[i] && messages[i].role === "user") {
                lastUserIndex = i;
                break;
            }
        }
        if (lastUserIndex < 0) {
            showToast("找不到可以重发的消息", "error");
            return;
        }
        const replayContent = messages[lastUserIndex].content;
        messages.length = lastUserIndex + 1;
        saveConversations();
        loadConversation(currentConversationId);
        void handleChatSubmit(null, null, {
            replayUserContent: replayContent
        });
    }
    function editUserMessageAt(index) {
        if (isChatSubmitting) {
            showToast("正在生成中，请稍候", "info");
            return;
        }
        const messages = activeConversationMessages();
        const message = messages[index];
        if (!message || message.role !== "user") return;
        const hasImages = Array.isArray(message.content) && message.content.some(part => part && part.type === "image_url");
        const text = messagePlainText(message.content);
        messages.length = index;
        saveConversations();
        loadConversation(currentConversationId);
        promptInput.value = text;
        autoGrowPromptInput();
        promptInput.focus();
        showToast(hasImages ? "已放回输入框；这条的图片需要重新添加" : "已放回输入框，修改后重新发送", "info");
    }
    function deleteMessageAt(index) {
        if (isChatSubmitting) {
            showToast("正在生成中，请稍候", "info");
            return;
        }
        const messages = activeConversationMessages();
        if (!messages[index]) return;
        if (!window.confirm("删除这条消息？删除后无法恢复。")) return;
        messages.splice(index, 1);
        saveConversations();
        loadConversation(currentConversationId);
        showToast("已删除这条消息", "info");
    }
    function appendMessageActions(element, text, index, role) {
        const actions = document.createElement("div");
        actions.className = "message-actions";
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.textContent = "复制";
        copyBtn.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(text || "");
                showToast("已复制到剪贴板", "success");
            } catch {
                showToast("复制失败", "error");
            }
        });
        actions.appendChild(copyBtn);
        if (role === "assistant") {
            const speakBtn = document.createElement("button");
            speakBtn.type = "button";
            speakBtn.textContent = "朗读";
            speakBtn.addEventListener("click", async () => {
                if (activeSpeech) {
                    stopActiveSpeech();
                    speakBtn.textContent = "朗读";
                    return;
                }
                speakBtn.textContent = "合成中…";
                try {
                    await playTextAsAudio(text || "", {
                        onStart: () => {
                            speakBtn.textContent = "停止";
                        }
                    });
                } finally {
                    speakBtn.textContent = "朗读";
                }
            });
            actions.appendChild(speakBtn);
            const messages = activeConversationMessages();
            if (index >= 0 && index === messages.length - 1 && messages[index]?.role === "assistant") {
                const regenBtn = document.createElement("button");
                regenBtn.type = "button";
                regenBtn.textContent = "重新生成";
                regenBtn.addEventListener("click", regenerateLastResponse);
                actions.appendChild(regenBtn);
            }
        } else if (role === "user" && index >= 0) {
            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.textContent = "编辑";
            editBtn.addEventListener("click", () => editUserMessageAt(index));
            actions.appendChild(editBtn);
        }
        if (index >= 0) {
            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.textContent = "删除";
            deleteBtn.addEventListener("click", () => deleteMessageAt(index));
            actions.appendChild(deleteBtn);
        }
        element.appendChild(actions);
    }
    function addMessage(sender, text, usage = null, reasoning = "", sources = null, tools = null, messageIndex = -1) {
        chatEmptyState.remove();
        const messageElement = document.createElement("div");
        messageElement.classList.add("message", `${sender}-message`);
        if (sender === "assistant" && tools && tools.length > 0) {
            const traceEl = renderToolTrace(tools);
            if (traceEl) messageElement.appendChild(traceEl);
        }
        if (sender === "assistant" && sources) {
            const sourceEl = renderSources(sources);
            if (sourceEl) messageElement.appendChild(sourceEl);
        }
        if (sender === "assistant" && reasoning) {
            const details = document.createElement("details");
            details.className = "reasoning-block";
            const summary = document.createElement("summary");
            summary.textContent = `思考过程 · ${String(reasoning).trim().length} 字`;
            const body = document.createElement("div");
            body.className = "reasoning-content";
            body.textContent = reasoning;
            details.append(summary, body);
            messageElement.appendChild(details);
        }
        const safeText = typeof text === "string" ? text : Array.isArray(text) ? "" : "";
        if (sender === "assistant") {
            const contentDiv = document.createElement("div");
            contentDiv.className = "assistant-markdown";
            renderAssistantMarkdown(contentDiv, safeText);
            messageElement.appendChild(contentDiv);
        } else if (Array.isArray(text)) {
            text.forEach(part => {
                if (!part) return;
                if (part.type === "text") {
                    const value = part.text || "";
                    if (value.includes("【附件：")) {
                        renderUserTextWithFiles(messageElement, value);
                    } else {
                        const paragraph = document.createElement("p");
                        paragraph.textContent = value;
                        messageElement.appendChild(paragraph);
                    }
                } else if (part.type === "image_url") {
                    const image = document.createElement("img");
                    image.classList.add("chat-message-image");
                    image.src = part.image_url?.url || "";
                    image.alt = "用户上传的图片";
                    messageElement.appendChild(image);
                }
            });
        } else if (safeText.includes("【附件：")) {
            renderUserTextWithFiles(messageElement, safeText);
        } else {
            messageElement.textContent = safeText;
        }
        if (sender === "assistant" && safeText) {
            appendMessageActions(messageElement, safeText, messageIndex, "assistant");
        } else if (sender === "user" && safeText) {
            appendMessageActions(messageElement, safeText, messageIndex, "user");
        } else if (sender === "user" && Array.isArray(text) && messageIndex >= 0) {
            appendMessageActions(messageElement, messagePlainText(text), messageIndex, "user");
        }
        if (sender === "assistant" && usage) {
            const metrics = document.createElement("small");
            metrics.classList.add("message-meta");
            const details = [];
            if (Number.isFinite(usage.prompt_tokens)) details.push(`输入 ${usage.prompt_tokens}`);
            if (Number.isFinite(usage.completion_tokens)) details.push(`输出 ${usage.completion_tokens}`);
            if (Number.isFinite(usage.prompt_cache_hit_tokens)) details.push(`缓存命中 ${usage.prompt_cache_hit_tokens}`);
            metrics.textContent = details.join(" · ");
            if (details.length > 0) messageElement.appendChild(metrics);
        }
        chatHistory.appendChild(messageElement);
        chatHistory.scrollTop = chatHistory.scrollHeight;
    }
    function addChatStatus(text) {
        const statusMessage = document.createElement("div");
        statusMessage.classList.add("message", "assistant-message", "assistant-status");
        statusMessage.setAttribute("role", "status");
        statusMessage.setAttribute("aria-live", "polite");
        const label = document.createElement("span");
        label.className = "status-label";
        label.textContent = text;
        const detail = document.createElement("span");
        detail.className = "status-detail";
        statusMessage.append(label, detail);
        chatHistory.appendChild(statusMessage);
        chatHistory.scrollTop = chatHistory.scrollHeight;
        return statusMessage;
    }
    function updateChatStatus(statusMessage, text, detail = "") {
        if (!statusMessage) return;
        const labelEl = statusMessage.querySelector(".status-label");
        const detailEl = statusMessage.querySelector(".status-detail");
        if (labelEl) {
            if (labelEl.textContent !== text) labelEl.textContent = text;
        } else {
            statusMessage.textContent = text;
        }
        if (detailEl) {
            const nextDetail = detail ? ` · ${detail}` : "";
            if (detailEl.textContent !== nextDetail) detailEl.textContent = nextDetail;
        }
        toggleSubmitButton(true, text);
        chatHistory.scrollTop = chatHistory.scrollHeight;
    }
    function clearRunStatusTimer() {
        if (runStatusTimer) {
            clearInterval(runStatusTimer);
            runStatusTimer = null;
        }
    }
    function toggleSubmitButton(isSubmitting, status = "思考中") {
        if (isSubmitting) {
            submitBtn.disabled = false;
            submitBtn.textContent = "停止";
            submitBtn.dataset.mode = "stop";
        } else {
            submitBtn.disabled = false;
            submitBtn.textContent = "发送";
            delete submitBtn.dataset.mode;
        }
    }
    function toggleButton(button, isDisabled, text) {
        button.disabled = isDisabled;
        button.textContent = text;
    }
    function showToast(message, type = "info") {
        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        toastContainer.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add("show"));
        setTimeout(() => {
            toast.classList.remove("show");
            setTimeout(() => toast.remove(), 250);
        }, 2600);
    }
    function updateScrollBottomBtn() {
        if (!chatHistory) return;
        const distance = chatHistory.scrollHeight - chatHistory.scrollTop - chatHistory.clientHeight;
        scrollBottomBtn.hidden = distance < 200;
    }
    async function bootstrap() {
        try {
            const response = await fetch("/api/auth/me", {credentials: "same-origin"});
            if (!response.ok) {
                showAuthDialog();
                return;
            }
            authUser = await response.json();
        } catch {
            showAuthDialog();
            return;
        }
        userName.textContent = authUser.username;
        userBlock.hidden = false;
        await syncFromCloud();
        await loadClientConfig();
        initialize();
    }
    async function syncFromCloud() {
        if (!authUser || cloudSyncInProgress) return;
        cloudSyncInProgress = true;
        try {
            const [convResponse, settingsResponse] = await Promise.all([ fetch("/api/conversations?includeDeleted=1", {credentials: "same-origin", cache: "no-store"}), fetch("/api/settings", {credentials: "same-origin", cache: "no-store"}) ]);
            let local;
            try {
                const parsedLocal = JSON.parse(localStorage.getItem("conversations"));
                local = parsedLocal && typeof parsedLocal === "object" && !Array.isArray(parsedLocal) ? parsedLocal : {};
            } catch (error) {
                console.warn("同步前读取本地对话失败，按空历史处理:", error);
                local = {};
            }
            let conversationsChanged = false;
            let currentConversationChanged = false;
            let currentConversationDeleted = false;
            if (convResponse.ok) {
                const cloudData = await convResponse.json();
                const cloudList = Array.isArray(cloudData) ? cloudData : cloudData.conversations;
                if (Array.isArray(cloudList)) {
                    cloudList.forEach(cloudConv => {
                        const localConv = local[cloudConv.id];
                        const isCurrentDraft = cloudConv.id === currentConversationId && (isChatSubmitting || promptInput.value.trim());
                        if (!isCurrentDraft && (!localConv || (cloudConv.updatedAt || 0) > (localConv.updatedAt || 0))) {
                            local[cloudConv.id] = cloudConv;
                            conversationsChanged = true;
                            if (cloudConv.id === currentConversationId) currentConversationChanged = true;
                        }
                    });
                    const deletedIds = Array.isArray(cloudData.deletedIds) ? cloudData.deletedIds : [];
                    deletedIds.forEach(id => {
                        const isCurrentDraft = id === currentConversationId && (isChatSubmitting || promptInput.value.trim());
                        if (local[id] && !isCurrentDraft) {
                            delete local[id];
                            conversationsChanged = true;
                            if (id === currentConversationId) currentConversationDeleted = true;
                        }
                    });
                    if (conversationsChanged) {
                        localStorage.setItem("conversations", JSON.stringify(local));
                        conversations = local;
                        renderConversationList();
                        if (currentConversationDeleted) {
                            const remainingIds = Object.keys(conversations);
                            if (remainingIds.length > 0) {
                                const latestId = remainingIds.reduce((a, b) => (conversations[a].updatedAt || 0) >= (conversations[b].updatedAt || 0) ? a : b);
                                loadConversation(latestId);
                            } else {
                                createNewConversation();
                            }
                        } else if (currentConversationChanged && !isChatSubmitting && !promptInput.value.trim()) {
                            loadConversation(currentConversationId);
                        }
                    }
                } else {
                    throw new Error("云端返回的对话数据格式无效");
                }
            } else if (convResponse.status !== 401) {
                throw new Error(`同步对话失败（HTTP ${convResponse.status}）`);
            }
            let cloudSettingsData = null;
            if (settingsResponse.ok) {
                const cloudSettings = await settingsResponse.json();
                cloudSettingsData = cloudSettings?.data || null;
                const cloudUpdatedAt = Number(cloudSettings?.updatedAt) || 0;
                if (cloudSettingsData && cloudUpdatedAt > lastCloudSettingsUpdatedAt) {
                    const shouldApplySettings = !syncSettingsTimer && !settingsPushInProgress;
                    lastCloudSettingsUpdatedAt = cloudUpdatedAt;
                    if (shouldApplySettings) {
                        applyingCloudSettings = true;
                        try {
                            localStorage.setItem("advancedSettings", JSON.stringify(cloudSettingsData));
                            loadSettings(cloudSettingsData);
                            updateModelCapabilities();
                        } finally {
                            applyingCloudSettings = false;
                        }
                    }
                }
            } else if (settingsResponse.status !== 401) {
                throw new Error(`同步设置失败（HTTP ${settingsResponse.status}）`);
            }
            const localControlToken = getControlToken();
            if (localControlToken && !cloudSettingsData?.localToolsToken) {
                const mergedSettings = { ...(cloudSettingsData || {}), localToolsToken: localControlToken };
                localStorage.setItem("advancedSettings", JSON.stringify(mergedSettings));
                schedulePushSettings(mergedSettings);
            }
        } catch (error) {
            console.error("云端同步失败:", error);
        } finally {
            cloudSyncInProgress = false;
        }
    }
    function startCloudSync() {
        if (!authUser || cloudSyncTimer) return;
        cloudSyncTimer = window.setInterval(() => {
            if (document.visibilityState === "visible") void syncFromCloud();
        }, CLOUD_SYNC_INTERVAL_MS);
        window.addEventListener("focus", () => void syncFromCloud());
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") void syncFromCloud();
        });
    }
    function syncCustomSelect(select) {
        const control = select.closest(".select-control");
        if (!control) return;
        const selectedOption = select.options[select.selectedIndex];
        const trigger = control.querySelector(".select-trigger");
        if (trigger) trigger.textContent = selectedOption?.textContent || "选择";
        control.querySelectorAll(".select-option").forEach(option => {
            option.setAttribute("aria-selected", String(option.dataset.value === select.value));
        });
    }
    function schedulePushConversations() {
        if (!authUser) return;
        clearTimeout(syncSaveTimer);
        syncSaveTimer = setTimeout(pushConversationsNow, 1500);
    }
    async function pushConversationsNow() {
        if (!authUser) return;
        const batch = Object.values(conversations).map(conv => ({
            id: conv.id,
            name: conv.name,
            messages: conv.messages || [],
            updatedAt: conv.updatedAt || Date.now()
        }));
        try {
            const response = await fetch("/api/conversations", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    conversations: batch
                })
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
        } catch (error) {
            console.error("对话同步失败:", error);
        }
    }
    function schedulePushSettings(settings) {
        if (!authUser) return;
        clearTimeout(syncSettingsTimer);
        syncSettingsTimer = setTimeout(async () => {
            syncSettingsTimer = null;
            settingsPushInProgress = true;
            try {
                const response = await fetch("/api/settings", {
                    method: "PUT",
                    credentials: "same-origin",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        data: settings
                    })
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const result = await response.json();
                lastCloudSettingsUpdatedAt = Math.max(lastCloudSettingsUpdatedAt, Number(result.updatedAt) || 0);
            } catch (error) {
                console.error("设置同步失败:", error);
            } finally {
                settingsPushInProgress = false;
            }
        }, 1500);
    }
    async function deleteCloudConversation(id) {
        if (!authUser) return;
        try {
            const response = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
                credentials: "same-origin"
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
        } catch (error) {
            console.error("删除云端对话失败:", error);
        }
    }
    function hideAuthScreen() {
        authScreen.classList.add("auth-screen-fade");
        setTimeout(() => {
            authScreen.hidden = true;
            authScreen.classList.remove("auth-screen-fade");
        }, 420);
    }
    async function playBrandTransition() {
        const target = document.querySelector(".brand-name");
        if (!target) {
            hideAuthScreen();
            return;
        }
        const sourceRect = authBrandName.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        if (!sourceRect.width || !targetRect.width || targetRect.left < 0 || targetRect.top < 0) {
            hideAuthScreen();
            return;
        }
        const clone = authBrandName.cloneNode(true);
        clone.removeAttribute("id");
        Object.assign(clone.style, {
            position: "fixed",
            left: `${sourceRect.left}px`,
            top: `${sourceRect.top}px`,
            margin: "0",
            zIndex: "1002",
            pointerEvents: "none",
            transformOrigin: "top left"
        });
        document.body.appendChild(clone);
        const dx = targetRect.left - sourceRect.left;
        const dy = targetRect.top - sourceRect.top;
        const scale = targetRect.height / sourceRect.height;
        authScreen.animate([ {
            opacity: 1
        }, {
            opacity: 0
        } ], {
            duration: 480,
            delay: 400,
            easing: "ease",
            fill: "forwards"
        });
        const move = clone.animate([ {
            transform: "translate(0px, 0px) scale(1)"
        }, {
            transform: `translate(${dx}px, ${dy}px) scale(${scale})`
        } ], {
            duration: 860,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards"
        });
        try {
            await move.finished;
        } catch {}
        clone.remove();
        authScreen.hidden = true;
        authScreen.getAnimations().forEach(animation => animation.cancel());
    }
    function showAuthDialog() {
        authScreen.hidden = false;
        authLoginUsername.focus();
        void prepareTurnstile();
    }
    async function prepareTurnstile() {
        if (turnstileWidgetId !== null) {
            renderTurnstile();
            return;
        }
        try {
            const response = await fetch("/api/auth/config", {
                credentials: "same-origin",
                cache: "no-store"
            });
            const config = await response.json().catch(() => null);
            const siteKey = typeof config?.turnstileSiteKey === "string" ? config.turnstileSiteKey.trim() : "";
            if (!siteKey) {
                turnstileContainer.hidden = true;
                return;
            }
            turnstileSiteKey = siteKey;
            turnstileContainer.hidden = false;
            await loadTurnstileScript();
            renderTurnstile();
        } catch (error) {
            console.error("人机验证初始化失败:", error);
            showAuthError(authLoginError, "人机验证加载失败，请刷新页面重试");
        }
    }
    function loadTurnstileScript() {
        if (turnstileScriptPromise) return turnstileScriptPromise;
        turnstileScriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Turnstile 脚本加载失败"));
            document.head.appendChild(script);
        }).catch(error => {
            turnstileScriptPromise = null;
            throw error;
        });
        return turnstileScriptPromise;
    }
    function renderTurnstile() {
        if (turnstileWidgetId !== null || !turnstileSiteKey || !window.turnstile || turnstileContainer.hidden) return;
        turnstileWidgetId = window.turnstile.render(turnstileContainer, {
            sitekey: turnstileSiteKey,
            theme: "dark",
            language: "zh-cn",
            callback: token => {
                turnstileToken = token;
            },
            "expired-callback": () => {
                turnstileToken = "";
            },
            "error-callback": () => {
                turnstileToken = "";
            }
        });
    }
    function showAuthError(target, message) {
        target.textContent = message;
        target.hidden = false;
    }
    async function submitLogin() {
        if (turnstileSiteKey && !turnstileToken) {
            showAuthError(authLoginError, "请先完成人机验证");
            return;
        }
        try {
            await submitAuth("/api/auth/login", {
                username: authLoginUsername.value.trim(),
                password: authLoginPassword.value,
                turnstileToken: turnstileToken
            }, authLoginError, authLoginSubmit);
        } finally {
            turnstileToken = "";
            if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId);
        }
    }
    async function submitAuth(url, payload, errorTarget, submitButton) {
        errorTarget.hidden = true;
        toggleButton(submitButton, true, "提交中");
        try {
            const response = await fetch(url, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                showAuthError(errorTarget, result?.error?.message || "请求失败，请稍后重试");
                return;
            }
            authUser = result;
            userName.textContent = authUser.username;
            userBlock.hidden = false;
            await Promise.all([ syncFromCloud(), playBrandTransition() ]);
            initialize();
        } catch {
            showAuthError(errorTarget, "网络异常，请稍后重试");
        } finally {
            toggleButton(submitButton, false, "登录");
        }
    }
    function setupAuthListeners() {
        authLoginForm.addEventListener("submit", event => {
            event.preventDefault();
            void submitLogin();
        });
        logoutBtn.addEventListener("click", async () => {
            try {
                await fetch("/api/auth/logout", {
                    method: "POST",
                    credentials: "same-origin"
                });
            } finally {
                location.reload();
            }
        });
    }
    setupAuthListeners();
    bootstrap();
});