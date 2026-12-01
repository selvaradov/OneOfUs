import { PoliticalPosition, Prompt } from './types';
import { getPromptById, getPromptRegion, getRandomPromptForRegion } from './prompts';
import { Region } from './positionDescriptions';

export interface GameRound {
  prompt: Prompt;
  position: PoliticalPosition | null;
  region: Region | undefined;
}

export interface MatchRoundParams {
  promptId: string;
  position: PoliticalPosition;
}

// Builds the prompt and position for one round. A match fixes both, otherwise
// a random prompt is chosen for the player's country with a random position from it.
export function pickRound(
  userCountry: string | undefined,
  match: MatchRoundParams | null,
  random: () => number = Math.random
): GameRound {
  if (match) {
    const matchPrompt = getPromptById(match.promptId);
    if (matchPrompt) {
      return {
        prompt: matchPrompt,
        position: match.position,
        region: getPromptRegion(matchPrompt),
      };
    }
    console.error('Match prompt not found:', match.promptId);
  }

  const prompt = getRandomPromptForRegion(userCountry);
  const position =
    prompt.positions.length > 0
      ? prompt.positions[Math.floor(random() * prompt.positions.length)]
      : null;

  return { prompt, position, region: getPromptRegion(prompt) };
}
