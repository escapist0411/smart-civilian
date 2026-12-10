"""Public contract for the educational one-way slab calculator."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SlabInputs(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    span_m: Annotated[float, Field(strict=True, gt=0, le=10)]
    width_mm: Annotated[float, Field(strict=True, ge=100, le=20000)]
    depth_mm: Annotated[float, Field(strict=True, ge=50, le=1000)]
    cover_mm: Annotated[float, Field(strict=True, gt=0, le=150)]
    main_diameter_mm: Annotated[float, Field(strict=True, ge=6, le=40)]
    distribution_diameter_mm: Annotated[float, Field(strict=True, ge=6, le=40)]
    concrete_grade: Literal["M20", "M25"]
    steel_grade: Literal["Fe415"]
    live_load_kn_m2: Annotated[float, Field(strict=True, ge=0, le=50)]
    finish_load_kn_m2: Annotated[float, Field(strict=True, ge=0, le=50)]
    main_spacing_mm: Annotated[float, Field(strict=True, ge=1, le=1000)] | None = None
    distribution_spacing_mm: Annotated[float, Field(strict=True, ge=1, le=1000)] | None = None

    @model_validator(mode="after")
    def check_geometry(self):
        if self.depth_mm <= 2 * self.cover_mm + self.main_diameter_mm + self.distribution_diameter_mm:
            raise ValueError("Depth must exceed two covers plus both stacked bar diameters.")
        if self.width_mm <= 2 * self.cover_mm + 2 * self.main_diameter_mm:
            raise ValueError("Width must fit two edge covers and two main bars.")
        if self.span_m * 1000 < 5 * self.depth_mm:
            raise ValueError("This slender-strip calculator requires effective span at least five times overall depth.")
        return self


class Reference(BaseModel):
    id: str
    clause: str
    pdf_pages: list[int]
    description: str


class Step(BaseModel):
    id: str
    label: str
    value: float
    unit: str
    equation: str
    substitution: str
    references: list[str]


class Check(BaseModel):
    label: str
    status: Literal["PASS", "FAIL", "NOT_VERIFIED", "NOT_APPLICABLE"]
    detail: str
    references: list[str]


class Reinforcement(BaseModel):
    direction: Literal["Main", "Distribution"]
    diameter_mm: float
    target_area_mm2_m: float | None
    provided_spacing_mm: float | None
    suggested_spacing_mm: float | None
    assessed_spacing_mm: float | None
    provided_area_mm2_m: float | None


class SlabResult(BaseModel):
    inputs: SlabInputs
    results: dict[str, float]
    steps: list[Step]
    reinforcement: list[Reinforcement]
    checks: list[Check]
    assumptions: list[str]
    warnings: list[str]
    references: list[Reference]
