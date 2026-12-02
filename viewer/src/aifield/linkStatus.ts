import type { AiVerificationState, AiVigieStatus } from './types';

/**
 * One status per link, said the same way everywhere (Compare sheet, case sheet, volunteer panel).
 * Volunteer outcomes only exist while "Simulate volunteers" is on; the derived state already encodes that.
 */
export type LinkStatus = 'confirmed' | 'blocked' | 'split' | 'weak' | 'open';

export function linkStatus(state: AiVerificationState, vigieStatus: AiVigieStatus): LinkStatus {
  if (state === 'consensus') return 'confirmed';
  if (state === 'contested') return vigieStatus === 'sybil_blocked' ? 'blocked' : 'split';
  if (state === 'uncertain') return 'weak';
  return 'open';
}

export const STATUS_SENTENCE: Record<LinkStatus, string> = {
  confirmed: 'Confirmed: separate groups of volunteers agree (simulated).',
  blocked: 'Blocked: all the votes came through one invite chain (simulated).',
  split: 'Vigie read this two ways, so people need to decide.',
  weak: 'Too weak to show to people.',
  open: 'Not checked by people yet.',
};

export const STATUS_SHORT: Record<LinkStatus, string> = {
  confirmed: 'Confirmed',
  blocked: 'Blocked',
  split: 'Two readings',
  weak: 'Weak match',
  open: 'Not checked yet',
};
