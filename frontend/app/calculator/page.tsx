import type { Metadata } from "next";
import { SlabWorkspace } from "@/components/calculator/slab-workspace";

export const metadata: Metadata = {
  title: "RCC Slab Calculator | Smart Civilian",
};

export default function CalculatorPage() {
  return <SlabWorkspace />;
}
