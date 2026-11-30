"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FiEdit2, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import CobaltLoader from "@/components/ui/CobaltLoader";
import {
    newAuraTimelineId,
    timelineBarInMonth,
    timelineBarInYear,
    timelineForMonth,
    timelineForYear,
} from "@/lib/auraInputs";
import { MONTH_NAMES } from "./auraSheetLogic";
import { useAuraTimeline } from "./useAuraTimeline";

const emptyDraft = (year) => ({
    id: "",
    name: "",
    offer: "",
    startDate: `${year}-01-01`,
    endDate: `${year}-01-31`,
});

function CampaignFormModal({ open, draft, onChange, onClose, onSave, onDelete, saving, isNew }) {
    if (!open) return null;
    return (
        <div className="aura-gantt-modal" role="dialog" aria-modal="true" aria-labelledby="aura-gantt-modal-title">
            <button type="button" className="aura-gantt-modal__backdrop" aria-label="Close" onClick={onClose} />
            <div className="aura-gantt-modal__panel">
                <div className="aura-gantt-modal__head">
                    <h3 id="aura-gantt-modal-title">{isNew ? "Add campaign" : "Edit campaign"}</h3>
                    <button type="button" className="apex-profile-btn-text" onClick={onClose} aria-label="Close">
                        <FiX aria-hidden />
                    </button>
                </div>
                <div className="aura-gantt-modal__body">
                    <label className="cd-field">
                        <span>Campaign</span>
                        <input
                            className="cd-input cd-input--wide"
                            value={draft.name}
                            onChange={(e) => onChange({ ...draft, name: e.target.value })}
                            placeholder="e.g. Black Friday Emob"
                            autoFocus
                        />
                    </label>
                    <label className="cd-field">
                        <span>Offer / deal / message</span>
                        <textarea
                            className="cd-input cd-input--wide aura-gantt-modal__textarea"
                            rows={3}
                            value={draft.offer}
                            onChange={(e) => onChange({ ...draft, offer: e.target.value })}
                            placeholder="e.g. 20% på ladestandere"
                        />
                    </label>
                    <div className="aura-gantt-modal__dates">
                        <label className="cd-field">
                            <span>Start</span>
                            <input
                                type="date"
                                className="cd-input"
                                value={draft.startDate}
                                onChange={(e) => onChange({ ...draft, startDate: e.target.value })}
                            />
                        </label>
                        <label className="cd-field">
                            <span>End</span>
                            <input
                                type="date"
                                className="cd-input"
                                value={draft.endDate}
                                onChange={(e) => onChange({ ...draft, endDate: e.target.value })}
                            />
                        </label>
                    </div>
                </div>
                <div className="aura-gantt-modal__foot">
                    {!isNew ? (
                        <button
                            type="button"
                            className="apex-profile-btn-text aura-gantt-modal__danger"
                            disabled={saving}
                            onClick={onDelete}
                        >
                            <FiTrash2 aria-hidden /> Delete
                        </button>
                    ) : (
                        <span />
                    )}
                    <div className="aura-gantt-modal__actions">
                        <button type="button" className="apex-profile-btn-text" disabled={saving} onClick={onClose}>
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="apex-perf-btn apex-perf-btn--primary"
                            disabled={saving || !draft.name.trim()}
                            onClick={onSave}
                        >
                            {saving ? "Saving…" : "Save"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/**
 * Gantt of marketing campaigns (period + offer). mode="year" under Conversions chart; mode="month" on day overview.
 */
export default function AuraCampaignGantt({
    customerId,
    mode = "year",
    year: yearProp,
    month: monthProp,
}) {
    const now = new Date();
    const { campaigns, loading, error, saving, saveAll } = useAuraTimeline(customerId);
    const [year, setYear] = useState(yearProp ?? now.getFullYear());
    const [draft, setDraft] = useState(null);
    const [status, setStatus] = useState(null);

    useEffect(() => {
        if (yearProp != null) setYear(yearProp);
    }, [yearProp]);

    const monthIndex = mode === "month" ? (monthProp ?? now.getMonth()) : null;

    const yearsInData = useMemo(() => {
        const set = new Set([now.getFullYear(), now.getFullYear() + 1]);
        for (const c of campaigns) {
            if (c.startDate) set.add(Number(c.startDate.slice(0, 4)));
            if (c.endDate) set.add(Number(c.endDate.slice(0, 4)));
        }
        return [...set].filter(Number.isFinite).sort((a, b) => a - b);
    }, [campaigns]);

    const visible = useMemo(() => {
        if (mode === "month") return timelineForMonth(campaigns, year, monthIndex);
        return timelineForYear(campaigns, year);
    }, [campaigns, mode, year, monthIndex]);

    const monthLabels =
        mode === "month"
            ? Array.from({ length: new Date(year, monthIndex + 1, 0).getDate() }, (_, i) => String(i + 1))
            : MONTH_NAMES.map((n) => n.slice(0, 3));

    const openNew = () => {
        const base =
            mode === "month"
                ? {
                      ...emptyDraft(year),
                      startDate: `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`,
                      endDate: `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(
                          new Date(year, monthIndex + 1, 0).getDate()
                      ).padStart(2, "0")}`,
                  }
                : emptyDraft(year);
        setDraft(base);
        setStatus(null);
    };

    const openEdit = (c) => {
        setDraft({ ...c });
        setStatus(null);
    };

    const close = () => setDraft(null);

    const persist = async (nextList) => {
        await saveAll(nextList);
        setStatus({ ok: true, text: "Saved" });
        setDraft(null);
    };

    const saveDraft = async () => {
        if (!draft?.name?.trim()) return;
        const row = {
            id: draft.id || newAuraTimelineId(),
            name: draft.name.trim(),
            offer: (draft.offer || "").trim(),
            startDate: draft.startDate,
            endDate: draft.endDate,
        };
        const without = campaigns.filter((c) => c.id !== row.id);
        try {
            await persist([...without, row]);
        } catch (e) {
            setStatus({ ok: false, text: e.message });
        }
    };

    const deleteDraft = async () => {
        if (!draft?.id) return;
        try {
            await persist(campaigns.filter((c) => c.id !== draft.id));
        } catch (e) {
            setStatus({ ok: false, text: e.message });
        }
    };

    const addYear = () => {
        const next = (yearsInData[yearsInData.length - 1] || year) + 1;
        setYear(next);
    };

    const axisStyle =
        mode === "month"
            ? { gridTemplateColumns: `repeat(${monthLabels.length}, minmax(0, 1fr))` }
            : undefined;

    return (
        <section
            className={`aura-gantt${mode === "month" ? " aura-gantt--month" : ""}`}
            aria-label="Campaign timeline"
        >
            <div className="aura-gantt__head">
                <div>
                    <h3 className="aura-gantt__title">Campaigns</h3>
                    <p className="aura-gantt__hint">
                        Period and offer / deal / message — shown as a Gantt under Conversions and on Overview day.
                    </p>
                </div>
                <div className="aura-gantt__controls">
                    {mode === "year" ? (
                        <>
                            <label className="cd-field aura-gantt__year">
                                <span className="sr-only">Year</span>
                                <select
                                    className="cd-input"
                                    value={year}
                                    onChange={(e) => setYear(Number(e.target.value))}
                                    aria-label="Timeline year"
                                >
                                    {yearsInData.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                    {!yearsInData.includes(year) ? <option value={year}>{year}</option> : null}
                                </select>
                            </label>
                            <button type="button" className="apex-profile-btn-text" onClick={addYear}>
                                Add year
                            </button>
                        </>
                    ) : (
                        <span className="aura-gantt__period-label">
                            {MONTH_NAMES[monthIndex]} {year}
                        </span>
                    )}
                    <button type="button" className="apex-perf-btn apex-perf-btn--primary" onClick={openNew}>
                        <FiPlus aria-hidden /> Add campaign
                    </button>
                </div>
            </div>

            {status ? (
                <p className="aura-gantt__status" data-ok={status.ok} role="status">
                    {status.text}
                </p>
            ) : null}
            {error && !loading ? <p className="apex-ppc-error">{error}</p> : null}

            {loading ? (
                <div className="apex-perf-loading">
                    <CobaltLoader variant="block" title="Loading campaigns" request="GET /api/custom-dashboards/aura/inputs" />
                </div>
            ) : (
                <div className="aura-gantt__board">
                    <div className="aura-gantt__axis" aria-hidden>
                        <div className="aura-gantt__label-col" />
                        <div className="aura-gantt__track aura-gantt__track--axis" style={axisStyle}>
                            {monthLabels.map((label, i) => (
                                <span key={`${label}-${i}`} className="aura-gantt__tick">
                                    {mode === "month" && (i === 0 || (i + 1) % 5 === 0 || i === monthLabels.length - 1)
                                        ? label
                                        : mode === "month"
                                          ? ""
                                          : label}
                                </span>
                            ))}
                        </div>
                    </div>

                    {visible.length === 0 ? (
                        <p className="aura-gantt__empty">No campaigns in this period yet. Add one to see it on the timeline.</p>
                    ) : (
                        <ul className="aura-gantt__rows">
                            {visible.map((c) => {
                                const bar =
                                    mode === "month"
                                        ? timelineBarInMonth(c, year, monthIndex)
                                        : timelineBarInYear(c, year);
                                if (!bar) return null;
                                return (
                                    <li key={c.id} className="aura-gantt__row">
                                        <div className="aura-gantt__label-col">
                                            <button
                                                type="button"
                                                className="aura-gantt__name"
                                                onClick={() => openEdit(c)}
                                                title="Edit campaign"
                                            >
                                                {c.name}
                                            </button>
                                            {c.offer ? <span className="aura-gantt__offer">{c.offer}</span> : null}
                                        </div>
                                        <div className="aura-gantt__track">
                                            <button
                                                type="button"
                                                className="aura-gantt__bar"
                                                style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                                                onClick={() => openEdit(c)}
                                                title={`${c.name}: ${c.startDate} → ${c.endDate}`}
                                            >
                                                <span className="aura-gantt__bar-text">{c.name}</span>
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            className="aura-gantt__icon-btn"
                                            aria-label={`Edit ${c.name}`}
                                            onClick={() => openEdit(c)}
                                        >
                                            <FiEdit2 aria-hidden />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}

            <CampaignFormModal
                open={Boolean(draft)}
                draft={draft || emptyDraft(year)}
                onChange={setDraft}
                onClose={close}
                onSave={saveDraft}
                onDelete={deleteDraft}
                saving={saving}
                isNew={!draft?.id || !campaigns.some((c) => c.id === draft.id)}
            />
        </section>
    );
}
