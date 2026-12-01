import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GamePage from '@/app/game/page';
import { getAllPrompts } from '@/lib/prompts';
import { saveUserAlignment } from '@/lib/storage';
import { UserAlignment } from '@/lib/types';

let searchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/game',
  useSearchParams: () => searchParams,
}));

// Stands in for the onboarding form, saving a US player and finishing
vi.mock('@/components/OnboardingModal', () => ({
  default: ({ onComplete }: { onComplete: () => void }) => (
    <button
      onClick={() => {
        saveUserAlignment(usPlayer);
        onComplete();
      }}
    >
      Finish onboarding
    </button>
  ),
}));

const usPlayer: UserAlignment = {
  id: 'player',
  politicalAlignment: 3,
  country: 'US',
  createdAt: '2026-11-01T00:00:00Z',
};

const prompts = getAllPrompts();
const usScenarios = prompts.filter((p) => p.metadata?.region === 'US').map((p) => p.scenario);

function shownScenario(container: HTMLElement) {
  return prompts.find((p) => container.textContent?.includes(p.scenario))?.scenario;
}

describe('game page', () => {
  beforeEach(() => {
    searchParams = new URLSearchParams();
  });

  it('asks new players to complete onboarding', () => {
    render(<GamePage />);
    expect(screen.getByRole('button', { name: 'Finish onboarding' })).toBeInTheDocument();
  });

  it('skips onboarding for returning players and shows a prompt for their region', () => {
    saveUserAlignment(usPlayer);
    const { container } = render(<GamePage />);
    expect(screen.queryByRole('button', { name: 'Finish onboarding' })).not.toBeInTheDocument();
    expect(usScenarios).toContain(shownScenario(container));
  });

  it('picks a prompt for the new player’s region once onboarding is done', () => {
    const { container } = render(<GamePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Finish onboarding' }));
    expect(screen.queryByRole('button', { name: 'Finish onboarding' })).not.toBeInTheDocument();
    expect(usScenarios).toContain(shownScenario(container));
  });

  it('shows the match prompt in match mode', () => {
    saveUserAlignment(usPlayer);
    const ukPrompt = prompts.find((p) => p.metadata?.region === 'UK')!;
    searchParams = new URLSearchParams({
      matchId: 'm1',
      promptId: ukPrompt.id,
      position: ukPrompt.positions[0],
    });
    const { container } = render(<GamePage />);
    expect(shownScenario(container)).toBe(ukPrompt.scenario);
  });

  it('clears the response when a new prompt is requested', () => {
    saveUserAlignment(usPlayer);
    render(<GamePage />);
    const textarea = screen.getByPlaceholderText('Write your response here...');
    fireEvent.change(textarea, { target: { value: 'My answer' } });
    expect(textarea).toHaveValue('My answer');

    act(() => {
      window.dispatchEvent(new Event('newPrompt'));
    });
    expect(screen.getByPlaceholderText('Write your response here...')).toHaveValue('');
  });
});
