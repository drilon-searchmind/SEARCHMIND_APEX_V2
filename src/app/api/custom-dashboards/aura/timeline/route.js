import { NextResponse } from "next/server";
import { getInputs, requireAuraAccess } from "@/lib/customDashboardInputs";
import { normalizeTimeline, timelineForYear } from "@/lib/auraInputs";

/**
 * GET /api/custom-dashboards/aura/timeline?customerId=...&year=YYYY
 * or &startDate=&endDate=
 * Marketing campaigns on the Aura Gantt (period + offer). Readable by anyone with customer access.
 */
export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const customerId = searchParams.get("customerId");
    const access = await requireAuraAccess(customerId);
    if (access.error) {
        return NextResponse.json({ error: access.error.message }, { status: access.error.status });
    }

    const stored = await getInputs(customerId, "aura");
    const all = normalizeTimeline(stored.timeline);
    const yearRaw = String(searchParams.get("year") || "").trim();
    const startDate = String(searchParams.get("startDate") || "").trim();
    const endDate = String(searchParams.get("endDate") || "").trim();

    let campaigns = all;
    if (/^\d{4}$/.test(yearRaw)) {
        campaigns = timelineForYear(all, Number(yearRaw));
    } else if (startDate && endDate) {
        campaigns = all.filter((c) => c.startDate <= endDate && c.endDate >= startDate);
    }

    return NextResponse.json({
        customerId,
        count: campaigns.length,
        campaigns,
    });
}
