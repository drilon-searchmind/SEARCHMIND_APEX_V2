/**
 * Aura DK values that are typed in by hand (they used to live as static values in the Google Sheet) and the
 * pure helpers that turn them into the daily series the dashboard needs. Safe to import on server and client.
 *
 * Stored per customer under the dashboard "aura" in CustomDashboardInput:
 *  - conversions: [{ date, value, ejeNy, ejeEks, lejeNy, lejeEks }]  daily Emob conversions
 *  - campaigns:   [{ name, channel, budget, startDate, endDate }]    planned campaign budgets ("Other" cost)
 *  - timeline:    [{ id, name, offer, startDate, endDate }]          marketing campaigns on the Gantt (period + offer)
 *  - goals:       { "2026": [{ goal, budget } x 12], ... }           monthly customer goal/budget per calendar year
 *                 (legacy flat [{ goal, budget } x 12] is treated as year 2026)
 *  - filter:      { enabled, google: {...}, meta: {...} }            account wide campaign name filter, see normalizeFilter
 */

export const AURA_INPUT_KEYS = ["conversions", "campaigns", "timeline", "goals", "filter"];

/** Example Gantt campaigns seeded once when a customer has no timeline yet. */
export const AURA_EXAMPLE_TIMELINE = [
    {
        id: "aura-example-2026-spring",
        name: "Forårskampagne Emob",
        offer: "Gratis installation ved køb af ladestander",
        startDate: "2026-03-01",
        endDate: "2026-03-31",
    },
    {
        id: "aura-example-2026-bf",
        name: "Black Friday Emob",
        offer: "20% på ladestandere + hurtig levering",
        startDate: "2026-11-20",
        endDate: "2026-11-30",
    },
    {
        id: "aura-example-2027-q1",
        name: "Nyår / Q1 push",
        offer: "0% finansiering i 12 måneder",
        startDate: "2027-01-05",
        endDate: "2027-02-15",
    },
];

/** Year used when migrating legacy flat goals arrays (pre year-keyed storage). */
export const AURA_GOALS_LEGACY_YEAR = 2026;

/** "Kanal" in the sheet. Only Emob feeds the Aura dashboard, the others are kept for reference. */
export const AURA_CHANNELS = ["Emob", "EL", "Fiber"];
export const AURA_COST_CHANNEL = "Emob";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/** Daily Emob conversions: the sum of the four breakdown columns when any is filled in, otherwise the stored total. */
export function conversionTotal(row) {
    const parts = [row?.ejeNy, row?.ejeEks, row?.lejeNy, row?.lejeEks];
    const hasBreakdown = parts.some((p) => p !== null && p !== undefined && p !== "");
    return hasBreakdown ? parts.reduce((s, p) => s + num(p), 0) : num(row?.value);
}

function eachDate(startDate, endDate, fn) {
    const d = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    for (; d <= end; d.setUTCDate(d.getUTCDate() + 1)) fn(d.toISOString().slice(0, 10));
}

/**
 * Daily "Other" cost between two dates: each campaign's budget spread evenly over its start..end days
 * (Dagsbudget = budget / number of days), summed for the campaigns that are active that day.
 */
export function otherCostSeries(campaigns, startDate, endDate, channel = AURA_COST_CHANNEL) {
    const active = (campaigns || [])
        .filter((c) => c.channel === channel && ISO.test(c.startDate) && ISO.test(c.endDate) && c.endDate >= c.startDate)
        .map((c) => {
            const days = Math.round((new Date(`${c.endDate}T00:00:00Z`) - new Date(`${c.startDate}T00:00:00Z`)) / 86400000) + 1;
            return { start: c.startDate, end: c.endDate, daily: num(c.budget) / days };
        });
    const out = [];
    eachDate(startDate, endDate, (date) => {
        let value = 0;
        for (const c of active) if (date >= c.start && date <= c.end) value += c.daily;
        out.push({ date, value });
    });
    return out;
}

/** Daily conversions between two dates (days without a row count as 0). */
export function conversionSeries(rows, startDate, endDate) {
    const byDate = new Map((rows || []).map((r) => [r.date, conversionTotal(r)]));
    const out = [];
    eachDate(startDate, endDate, (date) => out.push({ date, value: byDate.get(date) || 0 }));
    return out;
}

/** 12 monthly goals (Jan to Dec). Missing values are 0. */
export function normalizeMonthGoals(months) {
    return Array.from({ length: 12 }, (_, i) => ({
        goal: num(months?.[i]?.goal),
        budget: num(months?.[i]?.budget),
    }));
}

/**
 * Year-keyed goals map. Legacy flat arrays become `{ "2026": [...] }`.
 * @returns {Record<string, { goal: number, budget: number }[]>}
 */
export function normalizeGoalsByYear(goals) {
    if (Array.isArray(goals)) {
        return { [String(AURA_GOALS_LEGACY_YEAR)]: normalizeMonthGoals(goals) };
    }
    if (!goals || typeof goals !== "object") {
        return { [String(AURA_GOALS_LEGACY_YEAR)]: normalizeMonthGoals([]) };
    }
    /** @type {Record<string, { goal: number, budget: number }[]>} */
    const out = {};
    for (const [rawYear, months] of Object.entries(goals)) {
        const year = String(rawYear || "").trim();
        if (!/^\d{4}$/.test(year)) continue;
        out[year] = normalizeMonthGoals(months);
    }
    if (Object.keys(out).length === 0) {
        out[String(AURA_GOALS_LEGACY_YEAR)] = normalizeMonthGoals([]);
    }
    return out;
}

/**
 * 12 monthly goals for one calendar year (zeros when that year has no saved goals).
 * @param {unknown} goals — flat legacy array or year-keyed map
 * @param {number|string} [year]
 */
export function normalizeGoals(goals, year = AURA_GOALS_LEGACY_YEAR) {
    const byYear = normalizeGoalsByYear(goals);
    return byYear[String(year)] || normalizeMonthGoals([]);
}

/** Sorted list of years present in a goals blob (legacy flat → [2026]). */
export function listGoalYears(goals) {
    return Object.keys(normalizeGoalsByYear(goals))
        .map(Number)
        .filter((y) => Number.isFinite(y))
        .sort((a, b) => a - b);
}

const text = (v, max) => String(v ?? "").trim().slice(0, max);

/**
 * The account wide campaign filter. Per channel (google, meta): `include` and `exclude` are comma separated
 * "name contains" terms, `excludeExact` is a list of exact campaign names picked in the filter test tool.
 */
export function normalizeFilter(filter) {
    const channel = (c) => ({
        include: text(c?.include, 500),
        exclude: text(c?.exclude, 500),
        excludeExact: Array.isArray(c?.excludeExact)
            ? [...new Set(c.excludeExact.map((n) => text(n, 300)).filter(Boolean))].slice(0, 300)
            : [],
    });
    return { enabled: filter?.enabled === true, google: channel(filter?.google), meta: channel(filter?.meta) };
}

/** New timeline row id (browser or Node). */
export function newAuraTimelineId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `aura-tl-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Marketing campaigns for the Gantt (period + offer). Distinct from budget `campaigns`.
 * @returns {{ id: string, name: string, offer: string, startDate: string, endDate: string }[]}
 */
export function normalizeTimeline(rows) {
    if (!Array.isArray(rows)) return [];
    return rows
        .map((c) => ({
            id: text(c?.id, 80) || newAuraTimelineId(),
            name: text(c?.name, 200),
            offer: text(c?.offer, 500),
            startDate: String(c?.startDate || ""),
            endDate: String(c?.endDate || ""),
        }))
        .filter((c) => c.name && ISO.test(c.startDate) && ISO.test(c.endDate) && c.endDate >= c.startDate)
        .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name));
}

/** Campaigns that overlap a calendar year (for the year Gantt). */
export function timelineForYear(rows, year) {
    const y = Number(year);
    if (!Number.isFinite(y)) return [];
    const start = `${y}-01-01`;
    const end = `${y}-12-31`;
    return normalizeTimeline(rows).filter((c) => c.startDate <= end && c.endDate >= start);
}

/** Campaigns that overlap a calendar month (0–11). */
export function timelineForMonth(rows, year, monthIndex) {
    const y = Number(year);
    const m = Number(monthIndex);
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 0 || m > 11) return [];
    const start = `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const end = `${y}-${String(m + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    return normalizeTimeline(rows).filter((c) => c.startDate <= end && c.endDate >= start);
}

/**
 * Bar placement inside a year track: left/width as % of Jan 1 → Dec 31.
 * @returns {{ left: number, width: number } | null}
 */
export function timelineBarInYear(campaign, year) {
    const y = Number(year);
    if (!Number.isFinite(y) || !campaign) return null;
    const yearStart = Date.UTC(y, 0, 1);
    const yearEnd = Date.UTC(y, 11, 31);
    const daysInYear = (yearEnd - yearStart) / 86400000 + 1;
    const startMs = Math.max(yearStart, Date.parse(`${campaign.startDate}T00:00:00Z`));
    const endMs = Math.min(yearEnd, Date.parse(`${campaign.endDate}T00:00:00Z`));
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
    const startDay = (startMs - yearStart) / 86400000;
    const endDay = (endMs - yearStart) / 86400000;
    const left = (startDay / daysInYear) * 100;
    const width = ((endDay - startDay + 1) / daysInYear) * 100;
    return { left, width: Math.max(width, 0.4) };
}

/**
 * Bar placement inside a month track: left/width as % of month days.
 * @returns {{ left: number, width: number } | null}
 */
export function timelineBarInMonth(campaign, year, monthIndex) {
    const y = Number(year);
    const m = Number(monthIndex);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !campaign) return null;
    const monthStart = Date.UTC(y, m, 1);
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const monthEnd = Date.UTC(y, m, daysInMonth);
    const startMs = Math.max(monthStart, Date.parse(`${campaign.startDate}T00:00:00Z`));
    const endMs = Math.min(monthEnd, Date.parse(`${campaign.endDate}T00:00:00Z`));
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
    const startDay = (startMs - monthStart) / 86400000;
    const endDay = (endMs - monthStart) / 86400000;
    const left = (startDay / daysInMonth) * 100;
    const width = ((endDay - startDay + 1) / daysInMonth) * 100;
    return { left, width: Math.max(width, 1.2) };
}

/** Validates and cleans what the editor sends. Throws with a readable message. */
export function sanitizeAuraInput(key, data) {
    if (!AURA_INPUT_KEYS.includes(key)) throw new Error(`Unknown input "${key}"`);
    if (key === "goals") return normalizeGoalsByYear(data);
    if (key === "filter") return normalizeFilter(data);
    if (!Array.isArray(data)) throw new Error("Expected a list");
    if (data.length > 5000) throw new Error("Too many rows");
    const optionalNumber = (v) => (v === "" || v === null || v === undefined ? null : num(v));
    if (key === "conversions") {
        const seen = new Set();
        return data
            .map((r) => ({
                date: String(r.date || ""),
                value: num(r.value),
                ejeNy: optionalNumber(r.ejeNy),
                ejeEks: optionalNumber(r.ejeEks),
                lejeNy: optionalNumber(r.lejeNy),
                lejeEks: optionalNumber(r.lejeEks),
            }))
            .filter((r) => {
                if (!ISO.test(r.date)) throw new Error(`Invalid date "${r.date}"`);
                if (seen.has(r.date)) throw new Error(`Duplicate date ${r.date}`);
                seen.add(r.date);
                return true;
            })
            .sort((a, b) => a.date.localeCompare(b.date));
    }
    if (key === "timeline") {
        if (data.length > 500) throw new Error("Too many timeline campaigns");
        const seen = new Set();
        return data
            .map((c) => {
                const row = {
                    id: text(c.id, 80) || newAuraTimelineId(),
                    name: text(c.name, 200),
                    offer: text(c.offer, 500),
                    startDate: String(c.startDate || ""),
                    endDate: String(c.endDate || ""),
                };
                if (!row.name) throw new Error("Every campaign needs a name");
                if (!ISO.test(row.startDate) || !ISO.test(row.endDate)) {
                    throw new Error(`"${row.name}" needs a start and end date`);
                }
                if (row.endDate < row.startDate) throw new Error(`"${row.name}" ends before it starts`);
                if (seen.has(row.id)) throw new Error(`Duplicate campaign id ${row.id}`);
                seen.add(row.id);
                return row;
            })
            .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name));
    }
    return data.map((c) => {
        const row = {
            name: String(c.name || "").trim().slice(0, 200),
            channel: AURA_CHANNELS.includes(c.channel) ? c.channel : AURA_COST_CHANNEL,
            budget: num(c.budget),
            startDate: String(c.startDate || ""),
            endDate: String(c.endDate || ""),
        };
        if (!row.name) throw new Error("Every campaign needs a name");
        if (!ISO.test(row.startDate) || !ISO.test(row.endDate)) throw new Error(`"${row.name}" needs a start and end date`);
        if (row.endDate < row.startDate) throw new Error(`"${row.name}" ends before it starts`);
        return row;
    });
}
