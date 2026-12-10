"""Published worked-case cross-checks and independent Decimal reference calculations."""

from decimal import Decimal as D
from math import sqrt
import unittest

from fastapi.testclient import TestClient
from pydantic import ValidationError

from calculator_schemas import SlabInputs
from main import app
from slab_calculator import calculate_slab

BASE = dict(span_m=3, width_mm=1200, depth_mm=150, cover_mm=20, main_diameter_mm=10,
            distribution_diameter_mm=8, concrete_grade="M20", steel_grade="Fe415",
            live_load_kn_m2=3, finish_load_kn_m2=1)


def run(**changes):
    return calculate_slab(SlabInputs(**(BASE | changes)))


def statuses(result):
    return {c.label: c.status for c in result.checks}


def independent_steel(moment, depth, concrete):
    """Solve the forward Annex G moment equation by Decimal bisection."""
    target = D(str(moment)) * D(1_000_000)
    d = D(depth)
    fck = D(concrete)
    fy = D(415)
    low, high = D(0), D("0.48") * D("0.36") * fck * 1000 * d / (D("0.87") * fy)
    for _ in range(90):
        area = (low + high) / 2
        capacity = D("0.87") * fy * area * (d - area * fy / (1000 * fck))
        if capacity < target:
            low = area
        else:
            high = area
    return float((low + high) / 2)


class EngineeringTests(unittest.TestCase):
    def test_published_simply_supported_design_case(self):
        # Indiacon Civil, One-way slabs, example 1. Compare flexure and loads only.
        out = run(span_m=3.6, main_spacing_mm=150, distribution_spacing_mm=275)
        expected = {"effective_depth": 125, "self_weight": 3.75, "service_load": 7.75,
                    "factored_load": 11.625, "moment": 18.8325, "shear_force": 20.925,
                    "minimum_steel": 180, "shear_stress": 0.1674, "span_depth_ratio": 28.8}
        for key, value in expected.items():
            self.assertAlmostEqual(out.results[key], value, places=8, msg=key)
        self.assertAlmostEqual(out.results["required_steel"], 451, delta=0.1)
        self.assertAlmostEqual(out.results["required_steel"], independent_steel(18.8325, 125, 20), places=9)
        self.assertAlmostEqual(out.results["width_moment"], 22.599, places=9)
        self.assertAlmostEqual(out.results["width_reaction"], 25.11, places=9)
        self.assertEqual(out.reinforcement[0].suggested_spacing_mm, 170)
        self.assertEqual(out.reinforcement[1].suggested_spacing_mm, 275)
        self.assertEqual(statuses(out)["Main tensile steel demand"], "PASS")
        self.assertEqual(statuses(out)["Absolute shear ceiling screen"], "PASS")

    def test_published_existing_panel_has_insufficient_flexural_steel(self):
        # Example 3, same source. Infer cover from its stated d and bar size.
        out = run(width_mm=7000, depth_mm=125, cover_mm=21, main_diameter_mm=8,
                  live_load_kn_m2=2, main_spacing_mm=200, distribution_spacing_mm=300)
        self.assertEqual(out.results["effective_depth"], 100)
        self.assertAlmostEqual(out.results["factored_load"], 9.1875, places=9)
        self.assertAlmostEqual(out.results["moment"], 10.3359375, places=9)
        self.assertAlmostEqual(out.results["shear_force"], 13.78125, places=9)
        self.assertAlmostEqual(out.results["required_steel"], independent_steel(10.3359375, 100, 20), places=9)
        self.assertAlmostEqual(out.results["main_provided_steel"], 251.327412287, places=8)
        checks = statuses(out)
        self.assertEqual(checks["Main minimum reinforcement"], "PASS")
        self.assertEqual(checks["Main tensile steel demand"], "FAIL")
        self.assertEqual(checks["Distribution minimum reinforcement"], "PASS")
        self.assertEqual(checks["Distribution maximum spacing"], "PASS")

    def test_independent_m25_minimum_steel_case_and_amendment(self):
        # Independent worksheet: d=180−25−6=149 mm, q=4.5+0.5=5,
        # wu=7.5, M=7.5×6.25/8, V=7.5×2.5/2, As,min=216 mm²/m.
        out = run(span_m=2.5, width_mm=1500, depth_mm=180, cover_mm=25, main_diameter_mm=12,
                  distribution_diameter_mm=10, concrete_grade="M25", live_load_kn_m2=0,
                  finish_load_kn_m2=0.5, distribution_spacing_mm=310)
        self.assertEqual(out.results["effective_depth"], 149)
        self.assertEqual(out.results["factored_load"], 7.5)
        self.assertEqual(out.results["moment"], 5.859375)
        self.assertEqual(out.results["shear_force"], 9.375)
        self.assertAlmostEqual(out.results["required_steel"], independent_steel(5.859375, 149, 25), places=9)
        self.assertEqual(out.results["target_main_steel"], 216)
        self.assertEqual(out.reinforcement[0].suggested_spacing_mm, 300)
        self.assertEqual(out.reinforcement[1].suggested_spacing_mm, 300)
        self.assertEqual(statuses(out)["Distribution maximum spacing"], "FAIL")
        self.assertEqual(statuses(out)["Distribution minimum reinforcement"], "PASS")

    def test_detailing_failures_and_unverified_checks(self):
        out = run(depth_mm=125, cover_mm=10, main_diameter_mm=16, main_spacing_mm=25,
                  distribution_spacing_mm=500)
        checks = statuses(out)
        for label in ("Bar diameter limit", "Bottom nominal cover vs main bar diameter",
                      "Main clear gap vs bar diameter", "Main neutral-axis ratio",
                      "Distribution maximum spacing", "Distribution minimum reinforcement"):
            self.assertEqual(checks[label], "FAIL", label)
        self.assertEqual(checks["Service deflection"], "NOT_VERIFIED")
        self.assertEqual(checks["Concrete shear resistance and critical section"], "NOT_VERIFIED")
        self.assertEqual(checks["Two-way action and negative support moment"], "NOT_APPLICABLE")

    def test_overlimit_and_spacing_boundaries(self):
        # Use the independent Annex G limiting coefficient with Fe415 r=0.48.
        limit = 0.13796352 * 20 * 125**2 * 1000 / 1e6
        span_limit = sqrt(8 * limit / 11.625)
        self.assertEqual(statuses(run(span_m=span_limit * (1 - 1e-8)))["Singly reinforced section limit"], "PASS")
        overstress = run(span_m=span_limit * (1 + 1e-8))
        self.assertEqual(statuses(overstress)["Singly reinforced section limit"], "FAIL")
        self.assertNotIn("required_steel", overstress.results)
        self.assertIsNone(overstress.reinforcement[0].suggested_spacing_mm)
        self.assertEqual(statuses(run(distribution_spacing_mm=300))["Distribution maximum spacing"], "PASS")
        self.assertEqual(statuses(run(distribution_spacing_mm=300.0001))["Distribution maximum spacing"], "FAIL")

    def test_shear_ceiling_boundary_both_grades(self):
        for grade, ceiling in [("M20", 1.4), ("M25", 1.55)]:
            # d=125; set L=10; the reaction-based stress is 0.06 × service q.
            boundary_live = ceiling / 0.06 - 4.75
            for offset, expectation in [(-0.00001, "PASS"), (0.00001, "FAIL")]:
                with self.subTest(grade=grade, expectation=expectation):
                    self.assertEqual(statuses(run(concrete_grade=grade, span_m=10,
                                                  live_load_kn_m2=boundary_live + offset))["Absolute shear ceiling screen"],
                                     expectation)

    def test_invalid_geometry_inputs_and_domain(self):
        for patch in [dict(span_m=0), dict(span_m=10.01), dict(span_m=0.5),
                      dict(depth_mm=50, cover_mm=30), dict(width_mm=100, cover_mm=60, depth_mm=250),
                      dict(live_load_kn_m2=-1), dict(steel_grade="Fe500"), dict(concrete_grade="M30"),
                      dict(main_spacing_mm=1e-300), dict(span_m="3"), dict(span_m=True), dict(depth_mm=float("inf"))]:
            with self.subTest(patch=patch), self.assertRaises(ValidationError):
                run(**patch)
        self.assertEqual(run(span_m=10, live_load_kn_m2=0, finish_load_kn_m2=0).inputs.span_m, 10)


class CalculatorApiTests(unittest.TestCase):
    def test_schema_and_cors(self):
        with TestClient(app) as client:
            response = client.post("/api/calculator/slab", json=BASE)
            self.assertEqual(response.status_code, 200, response.text)
            data = response.json()
            self.assertEqual(data["results"]["moment"], 13.078125)
            self.assertTrue(all(s["unit"] and s["equation"] and s["substitution"] for s in data["steps"]))
            reference_ids = {ref["id"] for ref in data["references"]}
            self.assertTrue(all(set(s["references"]) <= reference_ids for s in data["checks"] + data["steps"]))
            self.assertEqual(data["inputs"]["steel_grade"], "Fe415")
            self.assertEqual(client.post("/api/calculator/slab", json={}).status_code, 422)
            self.assertEqual(client.post("/api/calculator/slab", json=BASE | {"depth_mm": 50, "cover_mm": 30}).status_code, 422)
            self.assertEqual(client.options("/api/calculator/slab", headers={
                "Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            }).status_code, 200)
