import { solveContainerPlan } from "./container-solver";
import { solvePalletPlan, type PalletPlanInput, type PalletPlanResult } from "./pallet-solver";
import type { ContainerPlanInput, ContainerPlanResult } from "./types";

export type WorkerRequest =
  | { id: number; type: "solve-container"; payload: ContainerPlanInput }
  | { id: number; type: "solve-pallet"; payload: PalletPlanInput };

export interface WorkerResponse {
  id: number;
  result?: ContainerPlanResult | PalletPlanResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, type, payload } = event.data;
  try {
    if (type === "solve-container") {
      const result = solveContainerPlan(payload);
      self.postMessage({ id, result } satisfies WorkerResponse);
    } else if (type === "solve-pallet") {
      const result = solvePalletPlan(payload);
      self.postMessage({ id, result } satisfies WorkerResponse);
    }
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : "Unknown solver error",
    } satisfies WorkerResponse);
  }
};
