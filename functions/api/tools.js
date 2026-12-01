import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const PAGE_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Cache-Control": "no-cache"
};
const TIMEOUT = 15000;
const MAX_PAGE_TEXT = 8000;

async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);
    try {
        return await fetch(url, {...options, signal: controller.signal});
    } finally {
        clearTimeout(timer);
    }
}

async function fetchJson(url, headers = {}) {
    const response = await fetchWithTimeout(url, {
        headers: {"User-Agent": UA, "Accept": "application/json, */*", ...headers}
    });
    if (!response.ok) throw new Error(`上游返回 HTTP ${response.status}`);
    return response.json();
}

async function fetchText(url, headers = {}) {
    const response = await fetchWithTimeout(url, {
        headers: {"User-Agent": UA, "Accept": "text/html, text/plain, */*", ...headers}
    });
    if (!response.ok) throw new Error(`上游返回 HTTP ${response.status}`);
    return response.text();
}

function badRequest(message) {
    return Response.json({error: {message}}, {status: 400});
}

const WEATHER_CODES = {
    0: "晴", 1: "大致晴朗", 2: "局部多云", 3: "阴",
    45: "有雾", 48: "雾凇",
    51: "小毛毛雨", 53: "毛毛雨", 55: "大毛毛雨",
    56: "冻毛毛雨", 57: "强冻毛毛雨",
    61: "小雨", 63: "中雨", 65: "大雨",
    66: "冻雨", 67: "强冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "米雪",
    80: "阵雨", 81: "中阵雨", 82: "强阵雨",
    85: "阵雪", 86: "强阵雪",
    95: "雷阵雨", 96: "雷阵雨伴小冰雹", 99: "雷阵雨伴大冰雹"
};

function weatherText(code) {
    return WEATHER_CODES[code] || `天气代码 ${code}`;
}

function provinceOf(text) {
    const match = String(text || "").match(/^(北京市|上海市|天津市|重庆市|[\u4e00-\u9fa5]{2,}(?:省|自治区|特别行政区))/);
    return match ? match[0].replace(/(省|自治区|特别行政区|市)$/, "") : "";
}

// 中国行政区划经常是「省+市+县」连写，Open-Meteo 只收录到市县一级，
// 所以按「全称 → 去省 → 市/县分段 → 逐级去后缀」生成候选逐个试
function cityCandidates(raw) {
    const input = String(raw || "").trim();
    const candidates = [];
    const add = value => {
        const text = String(value || "").trim();
        if (text && !candidates.includes(text)) candidates.push(text);
    };
    add(input);
    const withoutProvince = input.replace(/^.*?(?:省|自治区|特别行政区)/, "") || input;
    add(withoutProvince);
    const segments = withoutProvince.split(/(?<=市)/).filter(Boolean);
    // 先试最末一级（县/镇），再退回上级市，避免「泰宁县」被解析成三明市
    const ordered = segments.length > 1 ? [segments[segments.length - 1], ...segments.slice(0, -1)] : segments;
    ordered.forEach(add);
    for (const base of [withoutProvince, ...ordered]) {
        let value = base;
        for (let index = 0; index < 4; index += 1) {
            const shorter = value.replace(/(?:自治县|自治州|地区|街道|县|区|市|镇|乡|旗|盟)$/, "");
            if (!shorter || shorter === value) break;
            add(shorter);
            value = shorter;
        }
    }
    return candidates;
}

function pickPlace(results, province) {
    const list = Array.isArray(results) ? results : [];
    if (list.length === 0) return null;
    const domestic = list.filter(item => item?.country_code === "CN");
    const pool = domestic.length > 0 ? domestic : list;
    if (province) {
        const matched = pool.find(item =>
            String(item.admin1 || "").includes(province) || province.includes(String(item.admin1 || "")));
        if (matched) return matched;
    }
    return pool[0];
}

async function geocodeByOpenMeteo(candidate, province) {
    try {
        const data = await fetchJson(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=5&language=zh&format=json`
        );
        return pickPlace(data?.results, province);
    } catch {
        return null;
    }
}

async function geocodeByWttr(query) {
    try {
        const data = await fetchJson(`https://wttr.in/${encodeURIComponent(query)}?format=j1`);
        const area = data?.nearest_area?.[0];
        if (!area?.latitude || !area?.longitude) return null;
        return {
            name: area.areaName?.[0]?.value || query,
            latitude: Number(area.latitude),
            longitude: Number(area.longitude),
            admin1: area.region?.[0]?.value || "",
            country: area.country?.[0]?.value || "",
            approximate: true
        };
    } catch {
        return null;
    }
}

async function geocode(query) {
    const province = provinceOf(query);
    // 县城、乡镇这类小地名 Open-Meteo 收录不全，先让 wttr.in 尝试精确匹配
    const countyLevel = /(县|区|镇|乡|旗|盟)$/.test(String(query).trim());
    if (countyLevel) {
        const exact = await geocodeByWttr(query);
        if (exact) return exact;
    }
    for (const candidate of cityCandidates(query)) {
        const place = await geocodeByOpenMeteo(candidate, province);
        if (place) return place;
    }
    if (!countyLevel) {
        const fallback = await geocodeByWttr(query);
        if (fallback) return fallback;
    }
    throw new Error(`找不到地点「${query}」`);
}

function qweatherBase(env) {
    const host = String(env?.QWEATHER_HOST || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return host ? `https://${host}` : "https://devapi.qweather.com";
}

async function qweatherJson(env, pathname) {
    return fetchJson(`${qweatherBase(env)}${pathname}&key=${encodeURIComponent(String(env.QWEATHER_KEY).trim())}`);
}

// 和风天气只认城市 ID 或经纬度，中文地名要先查城市列表
async function qweatherCityLookup(env, query) {
    try {
        const data = await qweatherJson(
            env,
            `/geo/v2/city/lookup?number=1&lang=zh&location=${encodeURIComponent(query)}`
        );
        const city = Array.isArray(data?.location) ? data.location[0] : null;
        if (!city?.id) return null;
        return {
            id: String(city.id),
            name: city.name || query,
            admin1: city.adm1 || "",
            admin2: city.adm2 || ""
        };
    } catch {
        return null;
    }
}

async function geocodeByAmap(env, query) {
    const key = String(env?.AMAP_KEY || "").trim();
    if (!key) return null;
    try {
        const data = await fetchJson(
            `https://restapi.amap.com/v3/geocode/geo?key=${encodeURIComponent(key)}&address=${encodeURIComponent(query)}`
        );
        const geo = Array.isArray(data?.geocodes) ? data.geocodes[0] : null;
        if (!geo?.location) return null;
        const [lng, lat] = String(geo.location).split(",").map(Number);
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
        return {
            name: geo.formatted_address || query,
            latitude: lat,
            longitude: lng,
            admin1: geo.province || "",
            country: "中国",
            approximate: false
        };
    } catch {
        return null;
    }
}

async function getWeather(args, env) {
    const days = Math.min(Math.max(Number(args.days) || 3, 1), 7);
    const latitude = Number(args.latitude);
    const longitude = Number(args.longitude);
    const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude)
        && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && (latitude !== 0 || longitude !== 0);
    const qweatherKey = String(env?.QWEATHER_KEY || "").trim();
    if (qweatherKey) {
        try {
        let location;
        let locationLabel;
        if (hasCoords) {
            location = `${longitude.toFixed(4)},${latitude.toFixed(4)}`;
            locationLabel = String(args.label || "当前位置");
        } else {
            const city = String(args.city || "").trim().slice(0, 40);
            if (!city) throw new Error("缺少城市名");
            const matched = await qweatherCityLookup(env, city);
            location = matched ? matched.id : city;
            locationLabel = matched
                ? [...new Set([matched.name, matched.admin2, matched.admin1].filter(Boolean))].join(" · ")
                : city;
        }
        const [now, daily] = await Promise.all([
            qweatherJson(env, `/v7/weather/now?location=${encodeURIComponent(location)}`),
            qweatherJson(env, `/v7/weather/7d?location=${encodeURIComponent(location)}`)
        ]);
        if (String(now?.code) !== "200") throw new Error(`和风天气查询失败（代码 ${now?.code || "未知"}）`);
        return {
            location: locationLabel,
            current: {
                weather: now.now?.text,
                temperature: Number(now.now?.temp),
                feelsLike: Number(now.now?.feelsLike),
                humidity: Number(now.now?.humidity),
                windSpeedMs: Math.round(Number(now.now?.windSpeed) / 3.6 * 10) / 10,
                observedAt: now.now?.obsTime
            },
            forecast: (daily?.daily || []).slice(0, days).map(item => ({
                date: item.fxDate,
                weather: item.textDay,
                high: Number(item.tempMax),
                low: Number(item.tempMin),
                rainChance: null
            })),
            approximate: args.approximate === true,
            source: "和风天气"
        };
        } catch (error) {
            console.error("和风天气查询失败，回退 Open-Meteo:", error?.message || error);
        }
    }
    let place;
    if (hasCoords) {
        // 网页端已经拿到手机定位，直接用坐标，不再猜地名
        place = {
            name: String(args.label || "当前位置").slice(0, 20),
            latitude,
            longitude,
            admin1: "",
            country: "",
            approximate: args.approximate === true
        };
    } else {
        const city = String(args.city || "").trim().slice(0, 40);
        if (!city) throw new Error("缺少城市名");
        place = await geocode(city);
    }
    const data = await fetchJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
        `&timezone=Asia%2FShanghai&forecast_days=${days}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
        `&wind_speed_unit=ms`
    );
    const current = data.current || {};
    const daily = data.daily || {};
    const forecast = (daily.time || []).map((day, index) => ({
        date: day,
        weather: weatherText(daily.weather_code?.[index]),
        high: daily.temperature_2m_max?.[index],
        low: daily.temperature_2m_min?.[index],
        rainChance: daily.precipitation_probability_max?.[index]
    }));
    return {
        location: [place.name, place.admin1, place.country].filter(Boolean).join(" · "),
        current: {
            weather: weatherText(current.weather_code),
            temperature: current.temperature_2m,
            feelsLike: current.apparent_temperature,
            humidity: current.relative_humidity_2m,
            windSpeedMs: current.wind_speed_10m,
            observedAt: current.time
        },
        forecast,
        approximate: place.approximate === true,
        source: "Open-Meteo"
    };
}

function htmlToText(html) {
    return html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<\/(p|div|article|section|li|h[1-6]|tr|br)>/gi, "\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, "\"")
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+/g, " ")
        .replace(/\n\s*\n+/g, "\n\n")
        .trim();
}

// 正文优先取文章容器，避免把导航、页脚、推荐位当成正文
function pageText(html) {
    const cleaned = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
        .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
        .replace(/<header[\s\S]*?<\/header>/gi, " ")
        .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
        .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
        .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
        .replace(/<form[\s\S]*?<\/form>/gi, " ");
    const containers = [
        /<article[^>]*>([\s\S]*?)<\/article>/i,
        /<main[^>]*>([\s\S]*?)<\/main>/i,
        /<div[^>]+(?:id|class)=["'][^"']*(?:js_content|rich_media_content|article-content|post-content|entry-content|articleContent|content-main)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    ];
    for (const pattern of containers) {
        const match = cleaned.match(pattern);
        if (!match) continue;
        const text = htmlToText(match[1]).slice(0, MAX_PAGE_TEXT);
        if (text.length >= 200) return text;
    }
    return htmlToText(cleaned).slice(0, MAX_PAGE_TEXT);
}

async function readWebpage(args) {
    let target = String(args.url || "").trim();
    if (!/^https?:\/\//i.test(target)) throw new Error("需要一个 http/https 链接");
    if (target.length > 2000) throw new Error("链接太长");
    let title = "";
    let content = "";
    let directError = null;
    try {
        const html = await fetchText(target, {...PAGE_HEADERS, Referer: new URL(target).origin + "/"});
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
            || html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
        if (titleMatch) title = htmlToText(titleMatch[1]).slice(0, 200);
        content = pageText(html);
        if (content.length >= 250) {
            return {url: target, title, content, truncated: content.length >= MAX_PAGE_TEXT, note: "直接读取网页正文"};
        }
    } catch (error) {
        directError = error;
    }
    // 正文太少或读取被拦，换阅读服务拿渲染后的正文
    try {
        const text = (await fetchText(`https://r.jina.ai/${target}`)).trim();
        if (text.length >= 80) {
            return {url: target, title, content: text.slice(0, MAX_PAGE_TEXT), truncated: text.length > MAX_PAGE_TEXT, note: "通过阅读服务读取正文"};
        }
    } catch (proxyError) {
        if (!directError && !content) throw new Error(`网页读取失败：${proxyError.message}`);
    }
    if (content) {
        return {url: target, title, content, truncated: false, note: "页面正文较少，只取到简介或片段"};
    }
    throw new Error(`网页读取失败：${directError?.message || "页面里没有可用正文"}`);
}

async function getTrending(args) {
    const source = String(args.source || "weibo").toLowerCase();
    if (source === "zhihu") {
        const data = await fetchJson("https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=15", {
            Referer: "https://www.zhihu.com/hot"
        });
        const items = (data?.data || []).map((item, index) => ({
            rank: index + 1,
            title: htmlToText(String(item?.target?.title || "")).slice(0, 120),
            hot: item?.detail_text || ""
        })).filter(item => item.title);
        if (items.length) return {source: "知乎热榜", items};
        throw new Error("知乎热榜暂时读取不到");
    }
    const data = await fetchJson("https://weibo.com/ajax/side/hotSearch", {Referer: "https://weibo.com/"});
    const items = (data?.data?.realtime || [])
        .filter(item => item && item.word && !item.is_ad)
        .slice(0, 15)
        .map((item, index) => ({rank: index + 1, title: item.word, hot: item.num || null, tag: item.label_name || ""}));
    if (!items.length) throw new Error("微博热搜暂时读取不到");
    return {source: "微博热搜", items, updatedAt: new Date().toISOString()};
}

async function getExchangeRates(args) {
    const base = String(args.base || "CNY").trim().toUpperCase().slice(0, 5);
    if (!/^[A-Z]{3}$/.test(base)) throw new Error("基准货币需要三位代码，比如 CNY、USD");
    const symbols = String(args.symbols || "").toUpperCase().split(/[,，\s]+/).filter(Boolean).slice(0, 12);
    const data = await fetchJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    const rates = data?.rates || {};
    if (!Object.keys(rates).length) throw new Error("汇率数据为空");
    const picked = {};
    if (symbols.length) {
        symbols.forEach(code => {
            if (rates[code] !== undefined) picked[code] = rates[code];
        });
    } else {
        ["CNY", "USD", "EUR", "JPY", "HKD", "GBP", "KRW", "AUD", "CAD", "SGD", "THB"].forEach(code => {
            if (rates[code] !== undefined) picked[code] = rates[code];
        });
    }
    return {base, rates: picked, updatedAt: data.time_last_update_utc || data.time_last_update_unix, source: "open.er-api.com"};
}

async function getRoute(args, env) {
    const origin = String(args.from || "").trim().slice(0, 80);
    const destination = String(args.to || "").trim().slice(0, 80);
    if (!origin || !destination) throw new Error("需要起点和终点");
    const amapKey = String(env?.AMAP_KEY || "").trim();
    if (amapKey) {
        const [start, end] = await Promise.all([geocodeByAmap(env, origin), geocodeByAmap(env, destination)]);
        if (start && end) {
            const data = await fetchJson(
                `https://restapi.amap.com/v3/direction/driving?key=${encodeURIComponent(amapKey)}` +
                `&origin=${start.longitude},${start.latitude}&destination=${end.longitude},${end.latitude}&extensions=base`
            );
            const path = data?.route?.paths?.[0];
            if (path?.distance) {
                return {
                    from: start.name,
                    to: end.name,
                    distanceKm: Math.round(Number(path.distance) / 100) / 10,
                    durationMinutes: Math.round(Number(path.duration) / 60),
                    mode: "驾车",
                    note: "高德估算，免费版不含实时路况",
                    source: "高德地图"
                };
            }
        }
    }
    const [start, end] = await Promise.all([geocode(origin), geocode(destination)]);
    const data = await fetchJson(
        `https://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=false&alternatives=false`,
        {Accept: "application/json"}
    );
    const route = data?.routes?.[0];
    if (!route) throw new Error("没有算出路程");
    return {
        from: start.name,
        to: end.name,
        distanceKm: Math.round(route.distance / 100) / 10,
        durationMinutes: Math.round(route.duration / 60),
        mode: "驾车",
        note: "估算值，未考虑实时路况",
        source: "OpenStreetMap / OSRM"
    };
}

const HANDLERS = {
    get_weather: getWeather,
    read_webpage: readWebpage,
    get_trending: getTrending,
    get_exchange_rates: getExchangeRates,
    get_route: getRoute
};

export const onRequestPost = runApi("api/tools", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    let body;
    try {
        body = await request.json();
    } catch (error) {
        return badRequest("请求格式错误");
    }
    const name = String(body?.name || "");
    const handler = HANDLERS[name];
    if (!handler) return badRequest(`未知工具：${name}`);

    try {
        const result = await handler(body?.args || {}, env);
        return Response.json({ok: true, result});
    } catch (error) {
        return Response.json({ok: false, error: {message: error.message || "调用失败"}});
    }
});
