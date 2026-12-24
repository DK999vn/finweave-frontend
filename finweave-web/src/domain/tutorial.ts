export type TutorialProgress = 'active' | 'done' | null;
export type TutorialStep = 'account' | 'money' | 'tour';
type Book = { accounts: ReadonlyArray<{ opening: string; archived: boolean }>; events: ReadonlyArray<unknown> };

/** Chỉ bắt đầu với sổ chưa có tài khoản nào; đã bắt đầu ('active') thì đi tiếp theo dữ liệu trong sổ. */
export function tutorialStep(progress: TutorialProgress, book: Book): TutorialStep | null {
  if (progress === 'done') return null;
  const open = book.accounts.filter((a) => !a.archived);
  if (!open.length) return 'account';
  if (progress !== 'active') return null;
  return open.some((a) => BigInt(a.opening) > 0n) || book.events.length > 0 ? 'tour' : 'money';
}
