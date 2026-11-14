import { createSelector } from "@reduxjs/toolkit";
import type { RootState } from "@/store";

export const selectSessionUser = (state: RootState) => state.auth.user;
export const selectMembers = (state: RootState) => state.auth.members;

/** usuario → nombre visible (para "Registró"). */
export const selectMemberNames = createSelector(selectMembers, (members) => Object.fromEntries(members.map((member) => [member.username, member.name])));
