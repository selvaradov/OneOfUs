import { describe, expect, it, vi } from 'vitest';
import { pickRound } from '@/lib/game-round';
import { getAllPrompts, getPromptRegion } from '@/lib/prompts';

const usPrompt = getAllPrompts().find((p) => p.metadata?.region === 'US')!;

describe('pickRound', () => {
  it('uses the match prompt and position when given', () => {
    const round = pickRound('UK', { promptId: usPrompt.id, position: 'centre' });
    expect(round.prompt).toBe(usPrompt);
    expect(round.position).toBe('centre');
    expect(round.region).toBe('US');
  });

  it('falls back to a random prompt when the match prompt is unknown', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const round = pickRound('US', { promptId: 'no-such-prompt', position: 'centre' });
    expect(round.prompt.metadata?.region).toBe('US');
    expect(round.prompt.positions).toContain(round.position);
  });

  it('picks a prompt for the player’s country with a position from that prompt', () => {
    for (let i = 0; i < 20; i++) {
      const round = pickRound('US', null);
      expect(round.prompt.metadata?.region).toBe('US');
      expect(round.prompt.positions).toContain(round.position);
      expect(round.region).toBe(getPromptRegion(round.prompt));
    }
  });

  it('uses the random source to choose the position', () => {
    const first = pickRound('US', null, () => 0);
    expect(first.position).toBe(first.prompt.positions[0]);
    const last = pickRound('US', null, () => 0.999);
    expect(last.position).toBe(last.prompt.positions[last.prompt.positions.length - 1]);
  });
});
