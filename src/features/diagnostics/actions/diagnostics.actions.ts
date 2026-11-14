import { createAsyncThunkWithErrorHandling } from "@/store/utils/createAsyncThunkWithErrorHandling";
import type { StoredClientError } from "../domain/clientError";
import { diagnosticsService } from "../services/diagnostics.service";

export const fetchClientErrors = createAsyncThunkWithErrorHandling<StoredClientError[]>("diagnostics/list", () => diagnosticsService.list());

export const sendTestError = createAsyncThunkWithErrorHandling<StoredClientError[]>("diagnostics/sendTest", () => diagnosticsService.sendTest());

export const clearClientErrors = createAsyncThunkWithErrorHandling<StoredClientError[]>("diagnostics/clear", () => diagnosticsService.clear());
