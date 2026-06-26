// Budget tracker
// Tracks API spend to prevent runaway costs
// Adapted from TatT pattern — simplified for MVP

interface SpendEntry {
  timestamp: string;
  costCents: number;
  service: string;
}

declare global {
  var __buildforge_spend: SpendEntry[] | undefined;
}

const BUDGET_STORAGE_KEY = 'buildforge_api_usage';
const DEFAULT_BUDGET_CENTS = 50_00; // $50.00 default budget

/**
 * Check if budget allows a new API call.
 * On server side, uses in-memory storage.
 * On client side, uses localStorage.
 */
export function checkBudget(): { allowed: boolean; spentCents: number; budgetCents: number } {
  const spent = getTotalSpend();
  const budget = getBudgetLimit();
  return { allowed: spent < budget, spentCents: spent, budgetCents: budget };
}

/**
 * Record a spend event.
 */
export function recordSpend(costCents: number, service: string = 'unknown'): void {
  if (costCents <= 0) return;

  const entries = getSpendEntries();
  entries.push({
    timestamp: new Date().toISOString(),
    costCents,
    service,
  });

  // Keep only last 200 entries
  if (entries.length > 200) {
    entries.splice(0, entries.length - 200);
  }

  saveSpendEntries(entries);
}

function getSpendEntries(): SpendEntry[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
  // Server-side: in-memory (resets on restart, acceptable for MVP)
  return globalThis.__buildforge_spend || [];
}

function saveSpendEntries(entries: SpendEntry[]): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // localStorage might be full or unavailable
    }
  } else {
    globalThis.__buildforge_spend = entries;
  }
}

function getTotalSpend(): number {
  return getSpendEntries().reduce((sum, e) => sum + e.costCents, 0);
}

function getBudgetLimit(): number {
  const envBudget = process.env.BUILDFORGE_BUDGET_CENTS;
  if (envBudget) {
    const parsed = parseInt(envBudget, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return DEFAULT_BUDGET_CENTS;
}
