import { useCallback, useEffect, useState } from "react";

export type Account = {
  id: string;
  name: string;
  createdAt: string;
};

const ACCOUNTS_KEY = "algorithm-learning:accounts:v1";
const ACTIVE_ACCOUNT_KEY = "algorithm-learning:active-account:v1";

/** 每个账号一份独立的学习进度。 */
export function progressKey(accountId: string): string {
  return `algorithm-learning:progress:${accountId}`;
}

export function makeAccountId(): string {
  return `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadAccounts(): Account[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is Account =>
        Boolean(item) &&
        typeof (item as Account).id === "string" &&
        typeof (item as Account).name === "string",
    );
  } catch {
    return [];
  }
}

function saveAccounts(accounts: Account[]) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // 忽略存储异常
  }
}

export function loadActiveAccountId(): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.localStorage.getItem(ACTIVE_ACCOUNT_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveActiveAccountId(id: string) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, id);
  } catch {
    // 忽略存储异常
  }
}

export type AccountApi = {
  accounts: Account[];
  activeAccount: Account | null;
  activeAccountId: string;
  createAccount: (name: string) => Account;
  switchAccount: (id: string) => void;
  renameAccount: (id: string, name: string) => void;
  removeAccount: (id: string) => void;
};

export function useAccounts(): AccountApi {
  const [accounts, setAccounts] = useState<Account[]>(() => loadAccounts());
  const [activeAccountId, setActiveAccountId] = useState<string>(() => loadActiveAccountId());

  // 保证至少存在一个默认账号
  useEffect(() => {
    setAccounts((current) => {
      if (current.length > 0) {
        return current;
      }
      const fallback = loadAccounts();
      if (fallback.length > 0) {
        return fallback;
      }
      const def: Account = {
        id: makeAccountId(),
        name: "默认学习者",
        createdAt: new Date().toISOString(),
      };
      saveAccounts([def]);
      return [def];
    });
  }, []);

  // 保证当前账号合法
  useEffect(() => {
    if (accounts.length === 0) {
      return;
    }
    if (!accounts.some((account) => account.id === activeAccountId)) {
      const next = accounts[0].id;
      setActiveAccountId(next);
      saveActiveAccountId(next);
    }
  }, [accounts, activeAccountId]);

  const activeAccount = accounts.find((account) => account.id === activeAccountId) ?? accounts[0] ?? null;

  const createAccount = useCallback((name: string): Account => {
    const account: Account = {
      id: makeAccountId(),
      name: name.trim() || "新学习者",
      createdAt: new Date().toISOString(),
    };
    setAccounts((current) => {
      const next = [...current, account];
      saveAccounts(next);
      return next;
    });
    setActiveAccountId(account.id);
    saveActiveAccountId(account.id);
    return account;
  }, []);

  const switchAccount = useCallback((id: string) => {
    setActiveAccountId(id);
    saveActiveAccountId(id);
  }, []);

  const renameAccount = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    setAccounts((current) => {
      const next = current.map((account) =>
        account.id === id ? { ...account, name: trimmed } : account,
      );
      saveAccounts(next);
      return next;
    });
  }, []);

  const removeAccount = useCallback(
    (id: string) => {
      const remaining = accounts.filter((account) => account.id !== id);
      saveAccounts(remaining);
      setAccounts(remaining);
      try {
        window.localStorage.removeItem(progressKey(id));
      } catch {
        // 忽略存储异常
      }
      if (id === activeAccountId) {
        const next = remaining[0]?.id ?? "";
        setActiveAccountId(next);
        saveActiveAccountId(next);
      }
    },
    [accounts, activeAccountId],
  );

  return {
    accounts,
    activeAccount,
    activeAccountId,
    createAccount,
    switchAccount,
    renameAccount,
    removeAccount,
  };
}
