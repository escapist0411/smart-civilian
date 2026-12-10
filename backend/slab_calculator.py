"""Deterministic IS 456:2000 educational checks for a solid one-way slab."""

from math import floor, pi, sqrt

from calculator_schemas import Check, Reference, Reinforcement, SlabInputs, SlabResult, Step

STRIP_MM = 1000
FY = 415
UNIT_WEIGHT = 25
GRAVITY_FACTOR = 1.5
MAX_XU_RATIO = 0.48
REFERENCES = [
    Reference(id="loads", clause="36.4.1 · Table 18", pdf_pages=[69],
              description="Collapse combination for dead and imposed gravity loads."),
    Reference(id="span", clause="22.2(a)", pdf_pages=[35],
              description="The effective span must be determined from support geometry before entry."),
    Reference(id="flexure", clause="38.1 · Annex G-1.1", pdf_pages=[71, 97, 110],
              description="Fe415 neutral-axis limit and singly reinforced rectangular section."),
    Reference(id="minimum", clause="26.5.2.1", pdf_pages=[49],
              description="Minimum Fe415 high-strength deformed reinforcement in both directions."),
    Reference(id="diameter", clause="26.5.2.2", pdf_pages=[49],
              description="Bar diameter limited to one eighth of slab thickness."),
    Reference(id="spacing", clause="26.3.3(b) · Amendment 3", pdf_pages=[47, 112],
              description="Main and distribution center-to-center spacing limits, including amended 300 mm distribution cap."),
    Reference(id="clear", clause="26.3.2(a)", pdf_pages=[46],
              description="Bar diameter is one component of minimum horizontal clear spacing."),
    Reference(id="cover", clause="26.4.1–26.4.3", pdf_pages=[47, 48],
              description="Bar-diameter cover criterion, exposure-related durability and fire cover."),
    Reference(id="shear", clause="40.1 · 40.2.3.1 · Table 20", pdf_pages=[73, 74, 125],
              description="Nominal stress and absolute ceiling for solid slabs. Concrete resistance is a separate check."),
    Reference(id="deflection", clause="23.2.1 · 42.1 · Annex C", pdf_pages=[38, 76, 89],
              description="Basic span/depth ratio with modification factors, or calculated deflection."),
]


def calculate_slab(i: SlabInputs) -> SlabResult:
    steps: list[Step] = []
    checks: list[Check] = []

    def step(key, label, value, unit, equation, substitution, *refs):
        steps.append(Step(id=key, label=label, value=value, unit=unit, equation=equation,
                          substitution=substitution, references=list(refs)))
        return value

    def check(label, status, detail, *refs):
        checks.append(Check(label=label, status=status, detail=detail, references=list(refs)))

    def compare(label, passes, detail, *refs):
        check(label, "PASS" if passes else "FAIL", detail, *refs)

    L, D, cover = i.span_m, i.depth_mm, i.cover_mm
    fck = 20 if i.concrete_grade == "M20" else 25
    d = step("effective_depth", "Effective depth", D - cover - i.main_diameter_mm / 2,
             "mm", "d = D − c − φmain/2", f"{D:g} − {cover:g} − {i.main_diameter_mm:g}/2")
    g = step("self_weight", "Slab self-weight", UNIT_WEIGHT * D / 1000, "kN/m²",
             "g = γ × D/1000", f"25 × {D:g}/1000")
    service = step("service_load", "Total service load", g + i.finish_load_kn_m2 + i.live_load_kn_m2,
                   "kN/m²", "q = g + finish + live", f"{g:.8g} + {i.finish_load_kn_m2:g} + {i.live_load_kn_m2:g}")
    factored = step("factored_load", "Factored gravity load", GRAVITY_FACTOR * service, "kN/m²",
                    "qu = 1.5 × q", f"1.5 × {service:.8g}", "loads")
    # The numerical area load equals the line load on the standard 1 m strip.
    moment = step("moment", "Ultimate midspan moment", factored * L**2 / 8, "kN·m/m",
                  "Mu = wu × L²/8 (1 m strip)", f"{factored:.8g} × {L:g}²/8")
    reaction = step("shear_force", "Ultimate support reaction", factored * L / 2, "kN/m",
                    "Vu = wu × L/2 (1 m strip)", f"{factored:.8g} × {L:g}/2")
    W = i.width_mm / 1000
    step("width_moment", "Moment across entered width", moment * W, "kN·m",
         "Mwidth = Mu × bwidth/1000", f"{moment:.8g} × {i.width_mm:g}/1000")
    step("width_reaction", "Reaction across entered width", reaction * W, "kN",
         "Vwidth = Vu × bwidth/1000", f"{reaction:.8g} × {i.width_mm:g}/1000")

    limit = step("moment_limit", "Singly reinforced moment limit",
                 0.36 * MAX_XU_RATIO * (1 - 0.42 * MAX_XU_RATIO) * STRIP_MM * d**2 * fck / 1e6,
                 "kN·m/m", "Mlim = 0.36 × r × (1 − 0.42r) × b × d² × fck / 10⁶",
                 f"0.36 × 0.48 × (1 − 0.42 × 0.48) × 1000 × {d:g}² × {fck}/10⁶", "flexure")
    within_limit = moment <= limit
    compare("Singly reinforced section limit", within_limit,
            f"Demand {moment:.4f} vs limit {limit:.4f} kN·m/m. "
            + ("Within the model range." if within_limit else "Change the section or loads. Steel sizing is withheld."), "flexure")
    minimum = step("minimum_steel", "Minimum steel in each direction", 0.0012 * STRIP_MM * D,
                   "mm²/m", "As,min = 0.0012 × b × D", f"0.0012 × 1000 × {D:g}", "minimum")
    check("Bar diameter limit", "PASS" if max(i.main_diameter_mm, i.distribution_diameter_mm) <= D / 8 else "FAIL",
          f"Both diameters must be at most D/8 = {D / 8:g} mm.", "diameter")
    compare("Bottom nominal cover vs main bar diameter", cover >= i.main_diameter_mm,
            f"Bottom cover {cover:g} mm vs outermost bar diameter {i.main_diameter_mm:g} mm. "
            "Exposure and fire cover are separate checks.", "cover")

    target = None
    if within_limit:
        # Rearrange Annex G-1.1(b) as As(1 − a As) = K and use the
        # cancellation-resistant form of its smaller root.
        a = FY / (STRIP_MM * d * fck)
        K = moment * 1e6 / (0.87 * FY * d)
        required = step("required_steel", "Tensile steel for flexure", 2 * K / (1 + sqrt(1 - 4 * a * K)),
                        "mm²/m", "As = 2K/(1 + √(1 − 4aK)); K = Mu×10⁶/(0.87fy d), a = fy/(b d fck)",
                        f"K = {K:.8g} mm²; a = {a:.8g} mm⁻²", "flexure")
        target = step("target_main_steel", "Governing main steel", max(required, minimum), "mm²/m",
                      "As,target = max(As,flexure, As,min)", f"max({required:.8g}, {minimum:.8g})", "flexure", "minimum")

    reinforcement = []
    for direction, diameter, supplied, area_target, code_limit in [
        ("Main", i.main_diameter_mm, i.main_spacing_mm, target, min(3 * d, 300)),
        ("Distribution", i.distribution_diameter_mm, i.distribution_spacing_mm, minimum, min(5 * d, 300)),
    ]:
        tag = direction.lower()
        bar_area = pi * diameter**2 / 4
        suggested = None
        if area_target is not None:
            raw_spacing = min(STRIP_MM * bar_area / area_target, code_limit)
            trial = 5 * floor(raw_spacing / 5)
            if trial >= 2 * diameter and diameter <= D / 8:
                suggested = step(f"{tag}_suggested_spacing", f"{direction} trial spacing", trial, "mm",
                                 "s = floor₅(min(1000 × Abar / As,target, scode)); Abar = πφ²/4",
                                 f"floor₅(min(1000 × {bar_area:.8g} / {area_target:.8g}, {code_limit:g}))",
                                 "spacing", "minimum")
        spacing = supplied if supplied is not None else suggested
        area = None
        if spacing is None:
            check(f"{direction} reinforcement layout", "NOT_VERIFIED",
                  "No trial spacing available. Change the section or bar diameter, or enter an assessment spacing.", "spacing")
        else:
            area = step(f"{tag}_provided_steel", f"{direction} steel at assessed spacing",
                        STRIP_MM * bar_area / spacing, "mm²/m", "As = 1000 × πφ²/(4s)",
                        f"1000 × π × {diameter:g}²/(4 × {spacing:g})", "minimum")
            compare(f"{direction} maximum spacing", spacing <= code_limit,
                    f"{spacing:g} mm center-to-center vs {code_limit:g} mm limit.", "spacing")
            compare(f"{direction} minimum reinforcement", area >= minimum,
                    f"{area:.4f} vs {minimum:.4f} mm²/m minimum.", "minimum")
            compare(f"{direction} clear gap vs bar diameter", spacing - diameter >= diameter,
                    f"Clear gap {spacing - diameter:g} mm vs bar diameter {diameter:g} mm. Aggregate clearance is unchecked.",
                    *(["clear"] if direction == "Main" else []))
            if direction == "Main" and target is not None:
                compare("Main tensile steel demand", area >= target,
                        f"{area:.4f} vs {target:.4f} mm²/m required.", "flexure", "minimum")
                ratio = 0.87 * FY * area / (0.36 * fck * STRIP_MM * d)
                compare("Main neutral-axis ratio", ratio <= MAX_XU_RATIO,
                        f"xᵤ/d = {ratio:.5f} vs {MAX_XU_RATIO:g} limit.", "flexure")
        reinforcement.append(Reinforcement(direction=direction, diameter_mm=diameter, target_area_mm2_m=area_target,
                                           provided_spacing_mm=supplied, suggested_spacing_mm=suggested,
                                           assessed_spacing_mm=spacing, provided_area_mm2_m=area))

    stress = step("shear_stress", "Nominal shear stress at idealized reaction",
                  reaction * 1000 / (STRIP_MM * d), "N/mm²",
                  "τv = Vu × 1000/(b × d)", f"{reaction:.8g} × 1000/(1000 × {d:g})", "shear")
    shear_ceiling = (2.8 if fck == 20 else 3.1) / 2
    compare("Absolute shear ceiling screen", stress <= shear_ceiling,
            f"Reaction-based stress {stress:.4f} vs half Table 20 value {shear_ceiling:.2f} N/mm². "
            "A pass only covers this ceiling. A fail calls for checking actual support geometry.", "shear")
    check("Concrete shear resistance and critical section", "NOT_VERIFIED",
          "Support-face geometry, anchored steel and Table 19 resistance with the solid-slab factor are not assessed.", "shear")
    ratio = step("span_depth_ratio", "Span-to-effective-depth ratio", L * 1000 / d, "ratio",
                 "L/d = 1000 × L/d", f"1000 × {L:g}/{d:g}", "deflection")
    check("Service deflection", "NOT_VERIFIED",
          f"L/d = {ratio:.3f}. The basic simply supported reference is 20. Fig. 4 modifiers, cracking and long-term effects were not assessed.",
          "deflection")
    check("Exposure, fire cover, anchorage and aggregate clearance", "NOT_VERIFIED",
          "Exposure class, fire rating, support geometry, anchorage and aggregate size are outside the inputs.", "cover")
    check("Two-way action and negative support moment", "NOT_APPLICABLE",
          "Excluded by the assumed two-opposite-edge, freely rotating support model.")

    return SlabResult(inputs=i, steps=steps, results={s.id: s.value for s in steps}, checks=checks,
                      reinforcement=reinforcement, references=REFERENCES,
                      assumptions=[
                          "Solid rectangular slab spanning between two opposite line supports with free rotation. One-way behavior and effective span are user premises. The app is limited to spans up to 10 m and L/D ≥ 5.",
                          "Normal-weight reinforced concrete at 25 kN/m³. Gravity load is uniformly distributed. Only self-weight, finish and live load are included.",
                          "Use a 1,000 mm strip with bottom main bars nearest the tension face and transverse bars immediately above. Width scales the aggregate actions only.",
                          "Spacing suggestions round down to 5 mm increments. Entered spacings override suggestions for assessment. No bar count or construction layout is generated.",
                      ],
                      warnings=[
                          "Educational checks only. Individual PASS statuses do not establish overall suitability for construction.",
                          "Continuity, point loads, partitions, openings, lateral loads, punching, support details, and field conditions are excluded.",
                      ])
