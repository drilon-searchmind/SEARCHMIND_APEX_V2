import { NextResponse } from "next/server";
import { getInputs, requireAuraAccess, setInput } from "@/lib/customDashboardInputs";
import {
    AURA_EXAMPLE_TIMELINE,
    AURA_INPUT_KEYS,
    normalizeFilter,
    normalizeGoalsByYear,
    normalizeTimeline,
    sanitizeAuraInput,
} from "@/lib/auraInputs";

/** GET /api/custom-dashboards/aura/inputs?customerId=... returns the hand-entered Aura values. */
export async function GET(req) {
    const customerId = new URL(req.url).searchParams.get("customerId");
    const access = await requireAuraAccess(customerId);
    if (access.error) return NextResponse.json({ error: access.error.message }, { status: access.error.status });
    const stored = await getInputs(customerId, "aura");
    const goals = normalizeGoalsByYear(stored.goals);
    // Persist legacy flat Jan–Dec arrays as { "2026": [...] } once, so years are explicit in Mongo.
    if (Array.isArray(stored.goals)) {
        try {
            await setInput(customerId, "aura", "goals", goals, "migrate-goals-year-2026");
        } catch (err) {
            console.warn("[aura/inputs] goals year migrate skipped:", err?.message || err);
        }
    }
    // Seed example Gantt campaigns (2026 + 2027) once when timeline has never been saved.
    let timeline = normalizeTimeline(stored.timeline);
    if (!Object.prototype.hasOwnProperty.call(stored, "timeline")) {
        timeline = normalizeTimeline(AURA_EXAMPLE_TIMELINE);
        try {
            await setInput(customerId, "aura", "timeline", timeline, "seed-example-timeline");
        } catch (err) {
            console.warn("[aura/inputs] timeline seed skipped:", err?.message || err);
        }
    }
    return NextResponse.json({
        conversions: stored.conversions || [],
        campaigns: stored.campaigns || [],
        timeline,
        goals,
        filter: normalizeFilter(stored.filter),
    });
}

/** PUT /api/custom-dashboards/aura/inputs  body: { customerId, key, data } replaces one input (internal users + guests with shared access). */
export async function PUT(req) {
    try {
        const { customerId, key, data } = await req.json();
        const access = await requireAuraAccess(customerId);
        if (access.error) return NextResponse.json({ error: access.error.message }, { status: access.error.status });
        if (!AURA_INPUT_KEYS.includes(key)) return NextResponse.json({ error: `Unknown input "${key}"` }, { status: 400 });
        const clean = sanitizeAuraInput(key, data);
        await setInput(customerId, "aura", key, clean, access.session.user.email);
        return NextResponse.json({ key, data: clean });
    } catch (err) {
        return NextResponse.json({ error: err.message || "Failed to save" }, { status: 400 });
    }
}
