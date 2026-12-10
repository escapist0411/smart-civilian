"""HTTP adapter for calculations, with no RAG dependencies."""

from fastapi import APIRouter

from calculator_schemas import SlabInputs, SlabResult
from slab_calculator import calculate_slab

router = APIRouter(prefix="/api/calculator", tags=["Calculator"])


@router.post("/slab", response_model=SlabResult)
def slab(inputs: SlabInputs) -> SlabResult:
    return calculate_slab(inputs)
