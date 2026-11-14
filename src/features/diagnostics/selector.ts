import type { RootState } from "@/store/reducers";

export const selectClientErrors = (state: RootState) => state.diagnostics.errors;
