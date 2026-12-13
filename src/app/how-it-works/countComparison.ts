import { FLAMES_ORDER } from '@/constants/flames';
import { getFlamesRounds } from '@/modules/home/utils';

// Adding 60 leaves every step unchanged for circles of size 6, 5, 4, 3 and 2.
export const countComparison = Array.from({ length: 60 }, (_, index) => {
  const count = index + 1;
  const { rounds, result } = getFlamesRounds(count);
  return {
    count,
    single: FLAMES_ORDER[index % FLAMES_ORDER.length],
    removed: rounds.map((round) => round.eliminated),
    result,
  };
});
