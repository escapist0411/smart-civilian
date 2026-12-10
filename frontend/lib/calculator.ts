import { API_BASE_URL } from "./api";

export type SlabInputs = {
  span_m: number;
  width_mm: number;
  depth_mm: number;
  cover_mm: number;
  main_diameter_mm: number;
  distribution_diameter_mm: number;
  concrete_grade: "M20" | "M25";
  steel_grade: "Fe415";
  live_load_kn_m2: number;
  finish_load_kn_m2: number;
  main_spacing_mm?: number;
  distribution_spacing_mm?: number;
};

export type CheckStatus = "PASS" | "FAIL" | "NOT_VERIFIED" | "NOT_APPLICABLE";
export interface SlabResult {
  inputs: SlabInputs;
  results: Record<string, number>;
  steps: {
    id: string;
    label: string;
    value: number;
    unit: string;
    equation: string;
    substitution: string;
    references: string[];
  }[];
  checks: {
    label: string;
    status: CheckStatus;
    detail: string;
    references: string[];
  }[];
  reinforcement: {
    direction: "Main" | "Distribution";
    diameter_mm: number;
    target_area_mm2_m: number | null;
    provided_spacing_mm: number | null;
    suggested_spacing_mm: number | null;
    assessed_spacing_mm: number | null;
    provided_area_mm2_m: number | null;
  }[];
  assumptions: string[];
  warnings: string[];
  references: {
    id: string;
    clause: string;
    pdf_pages: number[];
    description: string;
  }[];
}

export async function calculateSlab(
  input: SlabInputs,
  signal: AbortSignal,
): Promise<SlabResult> {
  const timeout = AbortSignal.timeout(12_000);
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(`${API_BASE_URL}/api/calculator/slab`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.any([signal, timeout]),
    });
    data = await response.json().catch(() => null);
  } catch {
    throw new Error(
      timeout.aborted
        ? "Calculation timed out. Check the backend and try again."
        : "The calculator service could not be reached. Check the backend and try again.",
    );
  }
  if (timeout.aborted)
    throw new Error("Calculation timed out. Check the backend and try again.");
  if (response.status === 422) {
    const errors = (
      data as { detail?: { loc: string[]; msg: string }[] } | null
    )?.detail;
    throw new Error(
      Array.isArray(errors)
        ? errors
            .map(
              ({ loc, msg }) =>
                (loc.length > 1
                  ? loc.slice(1).join(".").replaceAll("_", " ") + ": "
                  : "") + msg.replace(/^Value error, /, ""),
            )
            .join(" ")
        : "Check the input values and try again.",
    );
  }
  if (!response.ok)
    throw new Error(`Calculator request failed (HTTP ${response.status}).`);
  const result = data as SlabResult | null;
  const statuses: CheckStatus[] = [
    "PASS",
    "FAIL",
    "NOT_VERIFIED",
    "NOT_APPLICABLE",
  ];
  if (
    !result ||
    typeof result.results?.effective_depth !== "number" ||
    !Array.isArray(result.steps) ||
    !result.steps.every(
      (s) => s && Number.isFinite(s.value) && typeof s.equation === "string",
    ) ||
    !Array.isArray(result.checks) ||
    !result.checks.every((c) => c && statuses.includes(c.status)) ||
    !Array.isArray(result.reinforcement) ||
    !Array.isArray(result.references) ||
    !Array.isArray(result.assumptions) ||
    !Array.isArray(result.warnings)
  ) {
    throw new Error("The backend returned an invalid calculator response.");
  }
  return result;
}
