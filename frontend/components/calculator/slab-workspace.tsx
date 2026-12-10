"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Calculator,
  ChevronDown,
  ClipboardList,
  Layers3,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";
import {
  calculateSlab,
  type CheckStatus,
  type SlabInputs,
  type SlabResult,
} from "@/lib/calculator";

const geometry = [
  { key: "span_m", label: "Effective span", unit: "m", min: 0.001, max: 10 },
  { key: "width_mm", label: "Slab width", unit: "mm", min: 100, max: 20000 },
  { key: "depth_mm", label: "Overall depth", unit: "mm", min: 50, max: 1000 },
  { key: "cover_mm", label: "Nominal cover", unit: "mm", min: 0.001, max: 150 },
];
const bars = [
  {
    key: "main_diameter_mm",
    label: "Main bar diameter",
    unit: "mm",
    min: 6,
    max: 40,
  },
  {
    key: "distribution_diameter_mm",
    label: "Distribution bar diameter",
    unit: "mm",
    min: 6,
    max: 40,
  },
  {
    key: "main_spacing_mm",
    label: "Main bar spacing (optional)",
    unit: "mm",
    min: 1,
    max: 1000,
    optional: true,
  },
  {
    key: "distribution_spacing_mm",
    label: "Distribution bar spacing (optional)",
    unit: "mm",
    min: 1,
    max: 1000,
    optional: true,
  },
];
const loads = [
  {
    key: "live_load_kn_m2",
    label: "Live load",
    unit: "kN/m²",
    min: 0,
    max: 50,
  },
  {
    key: "finish_load_kn_m2",
    label: "Floor finish load",
    unit: "kN/m²",
    min: 0,
    max: 50,
  },
];

const example: SlabInputs = {
  span_m: 3,
  width_mm: 1200,
  depth_mm: 150,
  cover_mm: 20,
  main_diameter_mm: 10,
  distribution_diameter_mm: 8,
  concrete_grade: "M20",
  steel_grade: "Fe415",
  live_load_kn_m2: 3,
  finish_load_kn_m2: 1,
};
const format = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 });
const statusLabel: Record<CheckStatus, string> = {
  PASS: "Pass",
  FAIL: "Fail",
  NOT_VERIFIED: "Not verified",
  NOT_APPLICABLE: "Not applicable",
};

function NumberField({ field }: { field: (typeof bars)[number] }) {
  return (
    <label className="slab-field" htmlFor={field.key}>
      <span>{field.label}</span>
      <span className="slab-input">
        <input
          id={field.key}
          name={field.key}
          type="number"
          inputMode="decimal"
          min={field.min}
          max={field.max}
          step="any"
          required={!field.optional}
        />
        <span>{field.unit}</span>
      </span>
    </label>
  );
}

function Results({ result }: { result: SlabResult }) {
  const referenceLabels = new Map(
    result.references.map((r) => [r.id, r.clause]),
  );
  const failed = result.checks.filter((c) => c.status === "FAIL").length;
  const unverified = result.checks.filter(
    (c) => c.status === "NOT_VERIFIED",
  ).length;
  return (
    <>
      <div className="slab-results-heading">
        <div className="eyebrow">DETERMINISTIC RESULTS</div>
        <h2>Slab assessment</h2>
        <p>
          {failed} failed · {unverified} not verified. Review each check before
          interpreting these results.
        </p>
      </div>
      <div className="slab-metrics">
        {["effective_depth", "factored_load", "moment", "shear_force"].map(
          (id) => {
            const step = result.steps.find((s) => s.id === id);
            return (
              step && (
                <div key={id}>
                  <span>{step.label}</span>
                  <strong>{format.format(step.value)}</strong>
                  <small>{step.unit}</small>
                </div>
              )
            );
          },
        )}
      </div>
      <section className="settings-card slab-section">
        <h2>
          <Layers3 size={19} /> Reinforcement summary
        </h2>
        <div className="slab-bars">
          {result.reinforcement.map((r) => (
            <div key={r.direction}>
              <h3>
                {r.direction} bars · Ø{format.format(r.diameter_mm)} mm
              </h3>
              <dl>
                <dt>Target steel</dt>
                <dd>
                  {r.target_area_mm2_m === null
                    ? "Unavailable"
                    : `${format.format(r.target_area_mm2_m)} mm²/m`}
                </dd>
                <dt>Trial spacing</dt>
                <dd>
                  {r.suggested_spacing_mm === null
                    ? "Unavailable"
                    : `${format.format(r.suggested_spacing_mm)} mm c/c`}
                </dd>
                <dt>
                  {r.provided_spacing_mm === null
                    ? "Assessed trial spacing"
                    : "Assessed entered spacing"}
                </dt>
                <dd>
                  {r.assessed_spacing_mm === null
                    ? "Unavailable"
                    : `${format.format(r.assessed_spacing_mm)} mm c/c`}
                </dd>
                <dt>Steel at assessed spacing</dt>
                <dd>
                  {r.provided_area_mm2_m === null
                    ? "Unavailable"
                    : `${format.format(r.provided_area_mm2_m)} mm²/m`}
                </dd>
              </dl>
            </div>
          ))}
        </div>
      </section>
      <section className="settings-card slab-section">
        <h2>
          <ClipboardList size={19} /> Individual checks
        </h2>
        <ul className="slab-checks">
          {result.checks.map((c) => (
            <li key={c.label}>
              <span className={`slab-status ${c.status.toLowerCase()}`}>
                {statusLabel[c.status]}
              </span>
              <div>
                <strong>{c.label}</strong>
                <p>{c.detail}</p>
                {c.references.length > 0 && (
                  <small>
                    {c.references
                      .map((id) => referenceLabels.get(id))
                      .join(" · ")}
                  </small>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="settings-card slab-section">
        <h2>
          <Calculator size={19} /> Calculation steps
        </h2>
        <div className="slab-steps">
          {result.steps.map((s) => (
            <details key={s.id}>
              <summary>
                <span>{s.label}</span>
                <strong>
                  {format.format(s.value)} {s.unit}
                </strong>
                <ChevronDown size={16} />
              </summary>
              <div>
                <p className="slab-equation">{s.equation}</p>
                <p>
                  <strong>Substitution</strong> {s.substitution}
                </p>
                {s.references.length > 0 && (
                  <small>
                    {s.references
                      .map((id) => referenceLabels.get(id))
                      .join(" · ")}
                  </small>
                )}
              </div>
            </details>
          ))}
        </div>
      </section>
      <section className="settings-card slab-section">
        <h2>Assumptions and limits</h2>
        <ul className="slab-notes">
          {[...result.assumptions, ...result.warnings].map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>
      <section className="settings-card slab-section">
        <h2>
          <BookOpen size={19} /> IS 456:2000 references
        </h2>
        <ul className="slab-references">
          {result.references.map((r) => (
            <li key={r.id}>
              <strong>{r.clause}</strong>
              <small>
                PDF {r.pdf_pages.length === 1 ? "page" : "pages"}{" "}
                {r.pdf_pages.join(", ")}
              </small>
              <p>{r.description}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function SlabWorkspace() {
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<AbortController | null>(null);
  const resultAnchor = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<SlabResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (result) {
      resultAnchor.current?.focus({ preventScroll: true });
      resultAnchor.current?.scrollIntoView({ block: "start" });
    }
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const formData = new FormData(event.currentTarget);
    const input: Record<string, string | number> = {};
    for (const [key, raw] of formData) {
      if (raw === "") continue;
      input[key] = key.endsWith("_grade") ? String(raw) : Number(raw);
    }
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setResult(null);
    setPending(true);
    try {
      const value = await calculateSlab(
        input as unknown as SlabInputs,
        controller.signal,
      );
      if (!controller.signal.aborted) setResult(value);
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Calculation failed. Try again.",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  function reset() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setResult(null);
    setError("");
    form.current?.reset();
  }
  function loadExample() {
    reset();
    for (const [key, value] of Object.entries(example)) {
      const element = form.current?.elements.namedItem(key);
      if (
        element instanceof HTMLInputElement ||
        element instanceof HTMLSelectElement
      )
        element.value = String(value);
    }
  }

  return (
    <div className="page-container slab-page">
      <div className="page-heading">
        <div className="eyebrow">IS 456:2000 · LIMIT STATE METHOD</div>
        <h1>RCC Slab Calculator</h1>
        <p>
          Size and assess a simply supported one-way slab under uniform gravity
          loading.
        </p>
      </div>
      <div className="slab-scope">
        <AlertCircle size={20} />
        <div>
          <strong>Educational scope</strong>
          <p>
            Solid slab on two opposite line supports with free rotation. Use the
            verified effective span and normal-weight concrete (25 kN/m³). M20
            or M25 with Fe415 deformed bars. Overall design approval is outside
            this calculator’s scope.
          </p>
        </div>
      </div>
      <form
        className="settings-card slab-form"
        ref={form}
        onSubmit={submit}
        onChange={() => {
          setResult(null);
          setError("");
        }}
      >
        <div className="section-title">
          <div>
            <h2>Design inputs</h2>
            <p>
              Supply the geometry and service loads, or load a worked example.
            </p>
          </div>
          <button
            type="button"
            className="button secondary"
            onClick={loadExample}
            disabled={pending}
          >
            Load worked example
          </button>
        </div>
        <fieldset disabled={pending}>
          <legend>Geometry</legend>
          <div className="slab-fields">
            {geometry.map((field) => (
              <NumberField field={field} key={field.key} />
            ))}
          </div>
        </fieldset>
        <fieldset disabled={pending}>
          <legend>Materials and reinforcement</legend>
          <div className="slab-fields">
            <label className="slab-field">
              <span>Concrete grade</span>
              <select name="concrete_grade" required defaultValue="">
                <option value="" disabled>
                  Select grade
                </option>
                <option>M20</option>
                <option>M25</option>
              </select>
            </label>
            <label className="slab-field">
              <span>Steel grade</span>
              <select name="steel_grade" required defaultValue="">
                <option value="" disabled>
                  Select grade
                </option>
                <option>Fe415</option>
              </select>
            </label>
            {bars.map((field) => (
              <NumberField field={field} key={field.key} />
            ))}
          </div>
          <p className="slab-help">
            Enter center-to-center spacing to assess a proposed layout. Blank
            spacing fields use the calculated trial spacing when available.
          </p>
        </fieldset>
        <fieldset disabled={pending}>
          <legend>Service loads</legend>
          <div className="slab-fields">
            {loads.map((field) => (
              <NumberField field={field} key={field.key} />
            ))}
          </div>
          <p className="slab-help">
            The calculator adds slab self-weight. Enter zero only when an
            applied load is absent.
          </p>
        </fieldset>
        {error && (
          <p className="slab-error" role="alert">
            {error}
          </p>
        )}
        <div className="slab-actions">
          <button className="button primary" type="submit" disabled={pending}>
            {pending ? (
              <LoaderCircle size={17} className="spin" />
            ) : (
              <Calculator size={17} />
            )}
            {pending ? "Calculating…" : "Calculate"}
          </button>
          <button className="button secondary" type="button" onClick={reset}>
            <RotateCcw size={16} />
            Reset
          </button>
        </div>
        {pending && (
          <span className="sr-only" role="status">
            Calculation in progress
          </span>
        )}
      </form>
      {result && (
        <div ref={resultAnchor} tabIndex={-1} className="slab-results">
          <Results result={result} />
        </div>
      )}
    </div>
  );
}
