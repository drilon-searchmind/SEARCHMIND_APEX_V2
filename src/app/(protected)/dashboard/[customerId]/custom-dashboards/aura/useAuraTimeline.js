"use client";

import { useCallback, useEffect, useState } from "react";
import { normalizeTimeline } from "@/lib/auraInputs";
import { fetchJson } from "./auraApi";

/**
 * Load / save Aura marketing timeline campaigns (Gantt). Guests with shared access can write.
 */
export function useAuraTimeline(customerId) {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(Boolean(customerId));
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    const reload = useCallback(async () => {
        if (!customerId) return;
        setLoading(true);
        setError(null);
        try {
            const data = await fetchJson(`/api/custom-dashboards/aura/inputs?customerId=${customerId}`);
            setCampaigns(normalizeTimeline(data.timeline));
        } catch (e) {
            setError(e.message || "Could not load campaigns");
            setCampaigns([]);
        } finally {
            setLoading(false);
        }
    }, [customerId]);

    useEffect(() => {
        reload();
    }, [reload]);

    const saveAll = useCallback(
        async (next) => {
            if (!customerId) throw new Error("Missing customer");
            const clean = normalizeTimeline(next);
            setSaving(true);
            setError(null);
            try {
                const res = await fetch("/api/custom-dashboards/aura/inputs", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ customerId, key: "timeline", data: clean }),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.error || "Could not save");
                const saved = normalizeTimeline(json.data);
                setCampaigns(saved);
                return saved;
            } catch (e) {
                setError(e.message || "Could not save");
                throw e;
            } finally {
                setSaving(false);
            }
        },
        [customerId]
    );

    return { campaigns, loading, error, saving, reload, saveAll, setCampaigns };
}
