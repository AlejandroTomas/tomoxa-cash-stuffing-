import { createSlice } from "@reduxjs/toolkit";
import { loadSession, login, logout } from "./actions/auth.actions";
import type { SessionUser } from "./domain/types";

interface AuthState {
  user: SessionUser | null;
  /** Usuarios que comparten el libro (para "Registró"). */
  members: SessionUser[];
}

const initialState: AuthState = { user: null, members: [] };

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(login.fulfilled, (state, { payload }) => {
        state.user = payload;
      })
      .addCase(loadSession.fulfilled, (state, { payload }) => {
        state.user = payload.user;
        state.members = payload.members;
      })
      .addCase(logout.fulfilled, () => initialState);
  },
});

export default authSlice.reducer;

export { loadSession, login, logout };
