import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import { clearClientErrors, fetchClientErrors, sendTestError } from "./actions/diagnostics.actions";
import type { StoredClientError } from "./domain/clientError";

interface DiagnosticsState {
  /** Errores de todos los dispositivos (los más recientes primero); `null` = aún no se leen. */
  errors: StoredClientError[] | null;
}

const initialState: DiagnosticsState = { errors: null };

const diagnosticsSlice = createSlice({
  name: "diagnostics",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addMatcher(isAnyOf(fetchClientErrors.fulfilled, sendTestError.fulfilled, clearClientErrors.fulfilled), (state, { payload }) => {
      state.errors = payload;
    });
  },
});

export default diagnosticsSlice.reducer;

export { clearClientErrors, fetchClientErrors, sendTestError };
