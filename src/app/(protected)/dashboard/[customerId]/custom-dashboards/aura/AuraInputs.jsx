"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import DashboardHeading from "@/components/dashboard/DashboardHeading";
import CobaltLoader from "@/components/ui/CobaltLoader";
import { useCustomers } from "@/hooks/useCustomers";
import {
    AURA_CHANNELS,
    AURA_COST_CHANNEL,
    AURA_GOALS_LEGACY_YEAR,
    conversionTotal,
    listGoalYears,
    newAuraTimelineId,
    normalizeGoalsByYear,
    normalizeMonthGoals,
    normalizeTimeline,
} from "@/lib/auraInputs";
import { MONTH_NAMES } from "./auraSheetLogic";
import { fetchJson, isoDate } from "./auraApi";
import AuraFilterEditor from "./AuraFilterEditor";

const TABS = [
    { key: "conversions", label: "Conversions" },
    { key: "campaigns", label: "Campaign budgets" },
    { key: "timeline", label: "Campaign plan" },
    { key: "goals", label: "Goals" },
    { key: "filter", label: "Campaign filter" },
];

const nf0 = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 2 });

/** Input that keeps blank as blank and sends numbers up as numbers. */
function NumberCell({ value, onChange, label, placeholder = "" }) {
    return (
        <input
            type="number"
            inputMode="decimal"
            className="cd-input"
            aria-label={label}
            placeholder={placeholder}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
    );
}

function daysInMonth(month) {
    const [y, m] = month.split("-").map(Number);
    return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

function ConversionsEditor({ rows, setRows }) {
    const [month, setMonth] = useState(() => isoDate(new Date()).slice(0, 7));
    const byDate = useMemo(() => new Map(rows.map((r) => [r.date, r])), [rows]);
    const days = daysInMonth(month);

    // One total per day. Saving a total replaces any older breakdown (Eje / Leje) the day had.
    const setTotal = (date, total) =>
        setRows((prev) => {
            const rest = prev.filter((r) => r.date !== date);
            if (!(total > 0)) return rest;
            const next = { date, value: total, ejeNy: null, ejeEks: null, lejeNy: null, lejeEks: null };
            return [...rest, next].sort((a, b) => a.date.localeCompare(b.date));
        });

    const monthTotal = days.reduce((s, d) => s + (byDate.get(d) ? conversionTotal(byDate.get(d)) : 0), 0);

    return (
        <div>
            <div className="cd-editor__toolbar">
                <label className="cd-field">
                    <span>Month</span>
                    <input type="month" className="cd-input" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
                </label>
                <p className="cd-editor__hint">
                    {MONTH_NAMES[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)} total: <strong>{nf0.format(monthTotal)}</strong>. Type the total
                    number of conversions per day.
                </p>
            </div>
            <div className="cd-table-wrap">
                <table className="cd-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Conversions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {days.map((date) => {
                            const r = byDate.get(date);
                            const total = r ? conversionTotal(r) : 0;
                            return (
                                <tr key={date}>
                                    <td>{date}</td>
                                    <td>
                                        <NumberCell value={total || null} label={`Conversions ${date}`} placeholder="0" onChange={(v) => setTotal(date, v ?? 0)} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function TimelineEditor({ rows, setRows }) {
    const update = (i, patch) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
    return (
        <div>
            <div className="cd-editor__toolbar">
                <p className="cd-editor__hint">
                    Marketing campaigns on the Performance Gantt and Overview day: period plus offer / deal / message. Separate from
                    campaign budgets (Other cost).
                </p>
                <button
                    type="button"
                    className="apex-perf-btn"
                    onClick={() =>
                        setRows((prev) => [
                            ...prev,
                            {
                                id: newAuraTimelineId(),
                                name: "",
                                offer: "",
                                startDate: isoDate(new Date()),
                                endDate: isoDate(new Date()),
                            },
                        ])
                    }
                >
                    Add campaign
                </button>
            </div>
            <div className="cd-table-wrap">
                <table className="cd-table">
                    <thead>
                        <tr>
                            <th>Campaign</th>
                            <th>Offer / deal / message</th>
                            <th>Start</th>
                            <th>End</th>
                            <th aria-label="Remove" />
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="cd-table__empty">
                                    No planned campaigns yet.
                                </td>
                            </tr>
                        ) : null}
                        {rows.map((c, i) => (
                            <tr key={c.id || i}>
                                <td>
                                    <input
                                        className="cd-input cd-input--wide"
                                        aria-label="Campaign name"
                                        value={c.name}
                                        onChange={(e) => update(i, { name: e.target.value })}
                                    />
                                </td>
                                <td>
                                    <input
                                        className="cd-input cd-input--wide"
                                        aria-label="Offer"
                                        value={c.offer || ""}
                                        onChange={(e) => update(i, { offer: e.target.value })}
                                    />
                                </td>
                                <td>
                                    <input
                                        type="date"
                                        className="cd-input"
                                        aria-label="Start date"
                                        value={c.startDate}
                                        onChange={(e) => update(i, { startDate: e.target.value })}
                                    />
                                </td>
                                <td>
                                    <input
                                        type="date"
                                        className="cd-input"
                                        aria-label="End date"
                                        value={c.endDate}
                                        onChange={(e) => update(i, { endDate: e.target.value })}
                                    />
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        className="apex-profile-btn-text"
                                        onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))}
                                    >
                                        Remove
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function CampaignsEditor({ rows, setRows }) {
    const update = (i, patch) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
    const days = (c) =>
        c.startDate && c.endDate && c.endDate >= c.startDate
            ? Math.round((new Date(`${c.endDate}T00:00:00Z`) - new Date(`${c.startDate}T00:00:00Z`)) / 86400000) + 1
            : null;

    return (
        <div>
            <div className="cd-editor__toolbar">
                <p className="cd-editor__hint">
                    Planned budgets for media outside Google Ads and Meta. The budget is spread evenly over the days between start and end, and the
                    daily amounts for the <strong>{AURA_COST_CHANNEL}</strong> channel make up &quot;Other&quot; cost on the dashboard.
                </p>
                <button
                    type="button"
                    className="apex-perf-btn"
                    onClick={() =>
                        setRows((prev) => [...prev, { name: "", channel: AURA_COST_CHANNEL, budget: 0, startDate: isoDate(new Date()), endDate: isoDate(new Date()) }])
                    }
                >
                    Add campaign
                </button>
            </div>
            <div className="cd-table-wrap">
                <table className="cd-table">
                    <thead>
                        <tr>
                            <th>Campaign</th>
                            <th>Channel</th>
                            <th>Budget</th>
                            <th>Start</th>
                            <th>End</th>
                            <th>Days</th>
                            <th>Per day</th>
                            <th aria-label="Remove" />
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="cd-table__empty">
                                    No campaigns yet.
                                </td>
                            </tr>
                        ) : null}
                        {rows.map((c, i) => {
                            const d = days(c);
                            return (
                                <tr key={i}>
                                    <td>
                                        <input
                                            className="cd-input cd-input--wide"
                                            aria-label="Campaign name"
                                            value={c.name}
                                            onChange={(e) => update(i, { name: e.target.value })}
                                        />
                                    </td>
                                    <td>
                                        <select className="cd-input" aria-label="Channel" value={c.channel} onChange={(e) => update(i, { channel: e.target.value })}>
                                            {AURA_CHANNELS.map((ch) => (
                                                <option key={ch}>{ch}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <NumberCell value={c.budget} label="Budget" onChange={(v) => update(i, { budget: v ?? 0 })} />
                                    </td>
                                    <td>
                                        <input type="date" className="cd-input" aria-label="Start date" value={c.startDate} onChange={(e) => update(i, { startDate: e.target.value })} />
                                    </td>
                                    <td>
                                        <input type="date" className="cd-input" aria-label="End date" value={c.endDate} onChange={(e) => update(i, { endDate: e.target.value })} />
                                    </td>
                                    <td className="cd-table__num">{d ?? "N/A"}</td>
                                    <td className="cd-table__num">{d ? nf0.format((Number(c.budget) || 0) / d) : "N/A"}</td>
                                    <td>
                                        <button type="button" className="apex-profile-btn-text" onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))}>
                                            Remove
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function GoalsEditor({ goalsByYear, setGoalsByYear }) {
    const byYear = useMemo(() => normalizeGoalsByYear(goalsByYear), [goalsByYear]);
    const years = useMemo(() => listGoalYears(byYear), [byYear]);
    const [year, setYear] = useState(() => years[years.length - 1] || AURA_GOALS_LEGACY_YEAR);
    const [addYearDraft, setAddYearDraft] = useState("");

    useEffect(() => {
        if (!years.includes(year)) {
            setYear(years[years.length - 1] || AURA_GOALS_LEGACY_YEAR);
        }
    }, [years, year]);

    const rows = byYear[String(year)] || normalizeMonthGoals([]);

    const updateMonth = (i, patch) => {
        setGoalsByYear((prev) => {
            const next = normalizeGoalsByYear(prev);
            const months = [...(next[String(year)] || normalizeMonthGoals([]))];
            months[i] = { ...months[i], ...patch };
            next[String(year)] = months;
            return next;
        });
    };

    const addYear = () => {
        const y = Number(String(addYearDraft).trim());
        if (!Number.isInteger(y) || y < 2000 || y > 2100) return;
        setGoalsByYear((prev) => {
            const next = normalizeGoalsByYear(prev);
            if (!next[String(y)]) {
                // Prefer copying the latest existing year so 2027 starts from 2026 values.
                const sourceYear = years[years.length - 1];
                next[String(y)] = normalizeMonthGoals(sourceYear != null ? next[String(sourceYear)] : []);
            }
            return next;
        });
        setYear(y);
        setAddYearDraft("");
    };

    return (
        <div>
            <div className="cd-editor__toolbar">
                <label className="cd-field">
                    <span>Year</span>
                    <select
                        className="cd-input"
                        aria-label="Goals year"
                        value={year}
                        onChange={(e) => setYear(Number(e.target.value))}
                    >
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="cd-field">
                    <span>Add year</span>
                    <div className="cd-editor__year-add">
                        <input
                            type="number"
                            className="cd-input"
                            min={2000}
                            max={2100}
                            step={1}
                            placeholder="e.g. 2027"
                            value={addYearDraft}
                            onChange={(e) => setAddYearDraft(e.target.value)}
                            aria-label="New goals year"
                        />
                        <button type="button" className="apex-perf-btn" onClick={addYear} disabled={!addYearDraft}>
                            Add
                        </button>
                    </div>
                </label>
                <p className="cd-editor__hint">
                    Monthly customer goal and budget for <strong>{year}</strong>. Pace, performance charts and CAC goal
                    (budget ÷ customer goal) use this year&apos;s row when viewing that calendar year.
                </p>
            </div>
            <div className="cd-table-wrap">
                <table className="cd-table">
                    <thead>
                        <tr>
                            <th>Month</th>
                            <th>Customer goal</th>
                            <th>Budget</th>
                            <th>CAC goal</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((g, i) => (
                            <tr key={`${year}-${MONTH_NAMES[i]}`}>
                                <td>{MONTH_NAMES[i]}</td>
                                <td>
                                    <NumberCell
                                        value={g.goal}
                                        label={`Goal ${MONTH_NAMES[i]} ${year}`}
                                        onChange={(v) => updateMonth(i, { goal: v ?? 0 })}
                                    />
                                </td>
                                <td>
                                    <NumberCell
                                        value={g.budget}
                                        label={`Budget ${MONTH_NAMES[i]} ${year}`}
                                        onChange={(v) => updateMonth(i, { budget: v ?? 0 })}
                                    />
                                </td>
                                <td className="cd-table__num">
                                    {g.goal > 0 && g.budget > 0 ? nf2.format(g.budget / g.goal) : "N/A"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

/** Hand-entered values for the Aura dashboard (the ones that were typed into the old Google Sheet). */
export default function AuraInputs() {
    const params = useParams();
    const { customers } = useCustomers();
    const customer = customers.find((c) => c._id === params.customerId);
    const customerId = customer?._id;

    const [tab, setTab] = useState("conversions");
    const [saved, setSaved] = useState(null);
    const [draft, setDraft] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [status, setStatus] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!customerId) return;
        let cancelled = false;
        fetchJson(`/api/custom-dashboards/aura/inputs?customerId=${customerId}`)
            .then((data) => {
                if (cancelled) return;
                const next = {
                    ...data,
                    timeline: normalizeTimeline(data.timeline),
                };
                setSaved(next);
                setDraft(next);
            })
            .catch((e) => !cancelled && setLoadError(e.message));
        return () => {
            cancelled = true;
        };
    }, [customerId]);

    const setRows = (key) => (updater) => setDraft((d) => ({ ...d, [key]: typeof updater === "function" ? updater(d[key]) : updater }));
    const dirty = draft && saved ? JSON.stringify(draft[tab]) !== JSON.stringify(saved[tab]) : false;

    const save = async () => {
        setSaving(true);
        setStatus(null);
        try {
            const res = await fetch("/api/custom-dashboards/aura/inputs", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ customerId, key: tab, data: draft[tab] }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.error || "Could not save");
            setSaved((s) => ({ ...s, [tab]: json.data }));
            setDraft((d) => ({ ...d, [tab]: json.data }));
            setStatus({ ok: true, text: "Saved" });
        } catch (e) {
            setStatus({ ok: false, text: e.message });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div id="AuraInputs" className="apex-perf w-full">
            <DashboardHeading
                variant="cobalt"
                showRunAudit={false}
                title="Aura data inputs"
                label={customer ? customer.customerName : ""}
                customerId={params.customerId}
                loading={!draft && !loadError}
                dashboardType="custom-aura-inputs"
                dataSnapshot={{}}
            />

            {loadError ? (
                <div className="apex-ppc-error">{loadError}</div>
            ) : !draft ? (
                <div className="apex-perf-loading">
                    <CobaltLoader variant="block" title="Loading saved inputs" request="GET /api/custom-dashboards/aura/inputs" />
                </div>
            ) : (
                <section className="cd-editor">
                    <div className="cd-editor__head">
                        <div className="apex-perf-segment" role="tablist" aria-label="Inputs">
                            {TABS.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === t.key}
                                    className={`apex-perf-segment__btn${tab === t.key ? " is-active" : ""}`}
                                    onClick={() => {
                                        setTab(t.key);
                                        setStatus(null);
                                    }}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <div className="cd-editor__save">
                            <span className="cd-editor__status" role="status" data-ok={status?.ok}>
                                {status ? status.text : dirty ? "Unsaved changes" : "All changes saved"}
                            </span>
                            <button
                                type="button"
                                className="apex-profile-btn-text"
                                disabled={!dirty || saving}
                                onClick={() => setDraft((d) => ({ ...d, [tab]: saved[tab] }))}
                            >
                                Discard
                            </button>
                            <button type="button" className="apex-perf-btn apex-perf-btn--primary" disabled={!dirty || saving} onClick={save}>
                                {saving ? "Saving..." : "Save"}
                            </button>
                        </div>
                    </div>

                    {tab === "conversions" ? <ConversionsEditor rows={draft.conversions} setRows={setRows("conversions")} /> : null}
                    {tab === "campaigns" ? <CampaignsEditor rows={draft.campaigns} setRows={setRows("campaigns")} /> : null}
                    {tab === "timeline" ? <TimelineEditor rows={draft.timeline || []} setRows={setRows("timeline")} /> : null}
                    {tab === "goals" ? (
                        <GoalsEditor goalsByYear={draft.goals} setGoalsByYear={setRows("goals")} />
                    ) : null}
                    {tab === "filter" ? <AuraFilterEditor customerId={customerId} value={draft.filter} setValue={setRows("filter")} /> : null}
                </section>
            )}
        </div>
    );
}
