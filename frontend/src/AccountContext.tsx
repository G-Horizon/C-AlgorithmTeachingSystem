import { createContext, useContext, type ReactNode } from "react";
import { useAccounts, type AccountApi } from "./accounts";

const AccountContext = createContext<AccountApi | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const api = useAccounts();
  return <AccountContext.Provider value={api}>{children}</AccountContext.Provider>;
}

export function useAccountApi(): AccountApi {
  const ctx = useContext(AccountContext);
  if (!ctx) {
    throw new Error("useAccountApi 必须在 <AccountProvider> 内使用");
  }
  return ctx;
}
