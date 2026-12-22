import { createContext, useContext } from "react";
import type { PracticeSettings, User } from "./types";

export interface AppState {
  user: User;
  settings: PracticeSettings;
  refreshSettings: () => void;
  logout: () => void;
}

export const AppContext = createContext<AppState | null>(null);

export const useIsDoctor = () => useApp().user.role === "doctor";

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside the logged-in app");
  return ctx;
}
