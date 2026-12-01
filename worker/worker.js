//++ Лобода С.А., 01.12.2026
/**
 * FOX_LASHES_VDK — Cloudflare Worker
 *
 * Отдаёт свободные окна из Google Calendar через freebusy.
 * Никакой онлайн-записи: только занятость и свободные интервалы.
 *
 * Обязательные секреты/переменные Cloudflare:
 *   GOOGLE_SERVICE_ACCOUNT — JSON ключа сервисного аккаунта (Secret)
 *   CALENDAR_ID            — ID рабочего календаря
 *
 * Необязательные переменные:
 *   TIME_ZONE, UTC_OFFSET_MINUTES, WORK_START, WORK_END, WORKDAYS,
 *   MIN_SLOT_MINUTES, SLOT_STEP_MINUTES, BUFFER_MINUTES, DAYS_AHEAD,
 *   MIN_NOTICE_MINUTES, MAX_SLOTS_PER_DAY, CACHE_TTL_SECONDS,
 *   ALLOWED_ORIGINS
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FREEBUSY_URL = 'https://www.googleapis.com/calendar/v3/freeBusy';
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';

let tokenCache = { value: null, expiresAt: 0 };
let slotsCache = { value: null, expiresAt: 0 };

export default {
    async fetch(request, env) {
        const origin = request.headers.get('Origin') || '';

        if (request.method === 'OPTIONS') {
            return preflight(origin, env);
        }

        if (request.method !== 'GET') {
            return json({ error: 'method_not_allowed' }, 405, origin, env);
        }

        if (!isAllowedOrigin(origin, env)) {
            return json({ error: 'origin_not_allowed' }, 403, origin, env);
        }

        const now = Date.now();

        if (slotsCache.value && now < slotsCache.expiresAt) {
            return json(slotsCache.value, 200, origin, env);
        }

        try {
            const config = readConfig(env);
            const busy = await getBusyIntervals(env, config);
            const data = computeAvailability({ busy, now, config });

            slotsCache = { value: data, expiresAt: now + config.cacheTtlMs };

            return json(data, 200, origin, env);
        }
        catch (error) {
            return json({
                error: 'availability_unavailable',
                message: error && error.message ? error.message : String(error)
            }, 502, origin, env);
        }
    }
};

/* ---------- Google Calendar ---------- */

async function getBusyIntervals(env, config) {
    if (!config.calendarId) {
        throw new Error('CALENDAR_ID is not configured');
    }

    if (!env.GOOGLE_SERVICE_ACCOUNT) {
        throw new Error('GOOGLE_SERVICE_ACCOUNT is not configured');
    }

    const token = await getAccessToken(env);
    const now = new Date();
    const timeMax = new Date(now.getTime() + (config.daysAhead + 1) * 86400000);

    const response = await fetch(FREEBUSY_URL, {
        method: 'POST',
        headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            timeMin: now.toISOString(),
            timeMax: timeMax.toISOString(),
            timeZone: config.timeZone,
            items: [{ id: config.calendarId }]
        })
    });

    if (!response.ok) {
        const detail = await response.text();
        throw new Error('Google freebusy error: ' + response.status + ' ' + detail.slice(0, 200));
    }

    const data = await response.json();
    const calendar = data.calendars ? data.calendars[config.calendarId] : null;

    if (!calendar) {
        throw new Error('Calendar not found or not shared with the service account');
    }

    return (calendar.busy || [])
        .map(function (item) {
            return {
                start: Date.parse(item.start),
                end: Date.parse(item.end)
            };
        })
        .filter(function (item) {
            return Number.isFinite(item.start) && Number.isFinite(item.end);
        });
}

async function getAccessToken(env) {
    const now = Date.now();

    if (tokenCache.value && now < tokenCache.expiresAt - 60000) {
        return tokenCache.value;
    }

    let serviceAccount;

    try {
        serviceAccount = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
    }
    catch (error) {
        throw new Error('GOOGLE_SERVICE_ACCOUNT is not valid JSON');
    }

    if (!serviceAccount.client_email || !serviceAccount.private_key) {
        throw new Error('Service account key is incomplete');
    }

    const iat = Math.floor(now / 1000);
    const exp = iat + 3600;

    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64url(JSON.stringify({
        iss: serviceAccount.client_email,
        scope: SCOPE,
        aud: TOKEN_URL,
        iat: iat,
        exp: exp
    }));

    const unsigned = header + '.' + payload;
    const key = await importPrivateKey(serviceAccount.private_key);
    const signature = await crypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        key,
        new TextEncoder().encode(unsigned)
    );

    const jwt = unsigned + '.' + base64urlBytes(new Uint8Array(signature));

    const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt
        })
    });

    if (!response.ok) {
        const detail = await response.text();
        throw new Error('Google token error: ' + response.status + ' ' + detail.slice(0, 200));
    }

    const data = await response.json();

    if (!data.access_token) {
        throw new Error('Google token is missing in the response');
    }

    tokenCache = {
        value: data.access_token,
        expiresAt: now + (data.expires_in || 3600) * 1000
    };

    return tokenCache.value;
}

async function importPrivateKey(pem) {
    const clean = String(pem)
        .replace(/-----BEGIN PRIVATE KEY-----/g, '')
        .replace(/-----END PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '');

    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return crypto.subtle.importKey(
        'pkcs8',
        bytes.buffer,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
    );
}

/* ---------- Конфигурация ---------- */

function readConfig(env) {
    const offsetMinutes = intEnv(env.UTC_OFFSET_MINUTES, 600);
    const workStart = parseTime(env.WORK_START || '10:00');
    const workEnd = parseTime(env.WORK_END || '20:00');
    const minSlotMinutes = Math.max(15, intEnv(env.MIN_SLOT_MINUTES, 120));
    const stepMinutes = Math.max(5, intEnv(env.SLOT_STEP_MINUTES, 60));

    return {
        calendarId: env.CALENDAR_ID || '',
        timeZone: env.TIME_ZONE || 'Asia/Vladivostok',
        offsetMinutes: offsetMinutes,
        offsetMs: offsetMinutes * 60000,
        workStart: workStart,
        workEnd: workEnd,
        workdays: parseWorkdays(env.WORKDAYS || '1,2,3,4,5,6'),
        minSlotMinutes: minSlotMinutes,
        stepMinutes: stepMinutes,
        bufferMinutes: Math.max(0, intEnv(env.BUFFER_MINUTES, 15)),
        daysAhead: Math.max(1, intEnv(env.DAYS_AHEAD, 14)),
        minNoticeMinutes: Math.max(0, intEnv(env.MIN_NOTICE_MINUTES, 120)),
        maxSlotsPerDay: Math.max(1, intEnv(env.MAX_SLOTS_PER_DAY, 8)),
        cacheTtlMs: Math.max(30, intEnv(env.CACHE_TTL_SECONDS, 300)) * 1000
    };
}

function parseTime(value) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value).trim());

    if (!match) {
        return { hours: 10, minutes: 0 };
    }

    return {
        hours: Math.min(23, Math.max(0, Number(match[1]))),
        minutes: Math.min(59, Math.max(0, Number(match[2])))
    };
}

function parseWorkdays(value) {
    const days = new Set();

    String(value).split(',').forEach(function (part) {
        const token = part.trim();

        if (!token) {
            return;
        }

        if (token.indexOf('-') !== -1) {
            const range = token.split('-').map(Number);

            if (range.length === 2 && Number.isFinite(range[0]) && Number.isFinite(range[1])) {
                const from = Math.min(range[0], range[1]);
                const to = Math.max(range[0], range[1]);

                for (let day = from; day <= to; day++) {
                    if (day >= 0 && day <= 6) {
                        days.add(day);
                    }
                }
            }

            return;
        }

        const day = Number(token);

        if (Number.isInteger(day) && day >= 0 && day <= 6) {
            days.add(day);
        }
    });

    if (!days.size) {
        [1, 2, 3, 4, 5, 6].forEach(function (day) {
            days.add(day);
        });
    }

    return days;
}

function intEnv(value, fallback) {
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? number : fallback;
}

/* ---------- Расчёт свободных окон ---------- */

export function computeAvailability({ busy, now, config }) {
    const offsetMs = config.offsetMs;
    const localNow = new Date(now + offsetMs);
    const days = [];
    const busyRanges = mergeRanges(
        busy
            .map(function (item) {
                return {
                    start: item.start - config.bufferMinutes * 60000,
                    end: item.end + config.bufferMinutes * 60000
                };
            })
            .sort(function (a, b) {
                return a.start - b.start;
            })
    );

    for (let dayOffset = 0; dayOffset < config.daysAhead; dayOffset++) {
        const localDay = new Date(Date.UTC(
            localNow.getUTCFullYear(),
            localNow.getUTCMonth(),
            localNow.getUTCDate() + dayOffset
        ));

        if (!config.workdays.has(localDay.getUTCDay())) {
            continue;
        }

        const year = localDay.getUTCFullYear();
        const month = localDay.getUTCMonth();
        const day = localDay.getUTCDate();
        const dateKey = year + '-' + pad2(month + 1) + '-' + pad2(day);
        const windowStart = Date.UTC(year, month, day, config.workStart.hours, config.workStart.minutes) - offsetMs;
        const windowEnd = Date.UTC(year, month, day, config.workEnd.hours, config.workEnd.minutes) - offsetMs;

        if (windowEnd <= now) {
            continue;
        }

        const minSlotMs = config.minSlotMinutes * 60000;
        const stepMs = config.stepMinutes * 60000;
        const earliest = now + config.minNoticeMinutes * 60000;
        const freeRanges = subtractRanges(windowStart, windowEnd, busyRanges);
        const slots = [];

        for (const range of freeRanges) {
            let start = range.start;
            const alignedOffset = Math.ceil((start - windowStart) / stepMs) * stepMs;
            start = windowStart + Math.max(0, alignedOffset);

            if (start < earliest) {
                const noticeOffset = Math.ceil((earliest - windowStart) / stepMs) * stepMs;
                start = windowStart + Math.max(0, noticeOffset);
            }

            for (let time = start; time + minSlotMs <= range.end; time += stepMs) {
                if (time + minSlotMs > windowEnd || slots.length >= config.maxSlotsPerDay) {
                    break;
                }

                slots.push({
                    start: new Date(time).toISOString(),
                    end: new Date(time + minSlotMs).toISOString()
                });
            }

            if (slots.length >= config.maxSlotsPerDay) {
                break;
            }
        }

        if (slots.length) {
            days.push({ date: dateKey, slots: slots });
        }
    }

    return {
        timezone: config.timeZone,
        offsetMinutes: config.offsetMinutes,
        generatedAt: new Date(now).toISOString(),
        minSlotMinutes: config.minSlotMinutes,
        days: days
    };
}

function mergeRanges(ranges) {
    const merged = [];

    for (const range of ranges) {
        const last = merged[merged.length - 1];

        if (!last || range.start > last.end) {
            merged.push({ start: range.start, end: range.end });
        }
        else {
            last.end = Math.max(last.end, range.end);
        }
    }

    return merged;
}

function subtractRanges(start, end, busy) {
    const free = [];
    let cursor = start;

    for (const range of busy) {
        if (range.end <= cursor) {
            continue;
        }

        if (range.start >= end) {
            break;
        }

        if (range.start > cursor) {
            free.push({ start: cursor, end: Math.min(range.start, end) });
        }

        cursor = Math.max(cursor, range.end);

        if (cursor >= end) {
            break;
        }
    }

    if (cursor < end) {
        free.push({ start: cursor, end: end });
    }

    return free.filter(function (range) {
        return range.end > range.start;
    });
}

/* ---------- HTTP ---------- */

function isAllowedOrigin(origin, env) {
    if (!origin) {
        return true;
    }

    const allowed = (env.ALLOWED_ORIGINS || 'https://sergey-loboda87.github.io,https://fox-lashes-vdk.vercel.app,http://localhost:8099')
        .split(',')
        .map(function (value) {
            return value.trim();
        })
        .filter(Boolean);

    return allowed.indexOf(origin) !== -1;
}

function corsHeaders(origin, env) {
    const headers = {
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        Vary: 'Origin'
    };

    if (origin && isAllowedOrigin(origin, env)) {
        headers['Access-Control-Allow-Origin'] = origin;
    }

    return headers;
}

function preflight(origin, env) {
    return new Response(null, {
        status: 204,
        headers: corsHeaders(origin, env)
    });
}

function json(data, status, origin, env) {
    return new Response(JSON.stringify(data, null, 2), {
        status: status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...corsHeaders(origin, env)
        }
    });
}

/* ---------- Утилиты ---------- */

function base64url(input) {
    return base64urlBytes(new TextEncoder().encode(input));
}

function base64urlBytes(bytes) {
    let binary = '';

    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }

    return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function pad2(value) {
    return value < 10 ? '0' + value : String(value);
}
//-- Лобода С.А., 01.12.2026
