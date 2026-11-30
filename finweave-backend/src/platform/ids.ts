import { err, ok, type Result } from './result.ts';

declare const BRAND_SYMBOL: unique symbol;
export type Brand<T, Name extends string> = T & { readonly [BRAND_SYMBOL]: Name };

export type WorkspaceId = Brand<string, 'WorkspaceId'>;
export type AccountId = Brand<string, 'AccountId'>;
export type UserId = Brand<string, 'UserId'>;
export type EntryGroupId = Brand<string, 'EntryGroupId'>;
export type LedgerAccountId = Brand<string, 'LedgerAccountId'>;
export type GoalId = Brand<string, 'GoalId'>;
export type BudgetId = Brand<string, 'BudgetId'>;
export type ProposalId = Brand<string, 'ProposalId'>;
export type RefCode = Brand<string, 'RefCode'>;

const ENTITY_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
const REF_CODE_PATTERN = /^(?:[A-Z]{2,4}-)?[0-9A-HJKMNP-TV-Z]{8}$/;

function parseEntityId<B extends string>(raw: string, errorCode: string): Result<Brand<string, B>, string> {
  if (typeof raw !== 'string') return err(errorCode);
  const clean = raw.trim();
  if (!ENTITY_ID_PATTERN.test(clean)) return err(errorCode);
  return ok(clean as Brand<string, B>);
}

export const parseWorkspaceId = (raw: string): Result<WorkspaceId, 'INVALID_WORKSPACE_ID'> =>
  parseEntityId<'WorkspaceId'>(raw, 'INVALID_WORKSPACE_ID') as Result<WorkspaceId, 'INVALID_WORKSPACE_ID'>;

export const parseAccountId = (raw: string): Result<AccountId, 'INVALID_ACCOUNT_ID'> =>
  parseEntityId<'AccountId'>(raw, 'INVALID_ACCOUNT_ID') as Result<AccountId, 'INVALID_ACCOUNT_ID'>;

export const parseUserId = (raw: string): Result<UserId, 'INVALID_USER_ID'> =>
  parseEntityId<'UserId'>(raw, 'INVALID_USER_ID') as Result<UserId, 'INVALID_USER_ID'>;

export const parseEntryGroupId = (raw: string): Result<EntryGroupId, 'INVALID_ENTRY_GROUP_ID'> =>
  parseEntityId<'EntryGroupId'>(raw, 'INVALID_ENTRY_GROUP_ID') as Result<EntryGroupId, 'INVALID_ENTRY_GROUP_ID'>;

export const parseLedgerAccountId = (raw: string): Result<LedgerAccountId, 'INVALID_LEDGER_ACCOUNT_ID'> =>
  parseEntityId<'LedgerAccountId'>(raw, 'INVALID_LEDGER_ACCOUNT_ID') as Result<
    LedgerAccountId,
    'INVALID_LEDGER_ACCOUNT_ID'
  >;

export const parseGoalId = (raw: string): Result<GoalId, 'INVALID_GOAL_ID'> =>
  parseEntityId<'GoalId'>(raw, 'INVALID_GOAL_ID') as Result<GoalId, 'INVALID_GOAL_ID'>;

export const parseBudgetId = (raw: string): Result<BudgetId, 'INVALID_BUDGET_ID'> =>
  parseEntityId<'BudgetId'>(raw, 'INVALID_BUDGET_ID') as Result<BudgetId, 'INVALID_BUDGET_ID'>;

export const parseProposalId = (raw: string): Result<ProposalId, 'INVALID_PROPOSAL_ID'> =>
  parseEntityId<'ProposalId'>(raw, 'INVALID_PROPOSAL_ID') as Result<ProposalId, 'INVALID_PROPOSAL_ID'>;

export function parseRefCode(raw: string): Result<RefCode, 'INVALID_REF_CODE'> {
  if (typeof raw !== 'string') return err('INVALID_REF_CODE');
  const normalized = raw.trim().toUpperCase();
  if (!REF_CODE_PATTERN.test(normalized)) return err('INVALID_REF_CODE');
  return ok(normalized as RefCode);
}
