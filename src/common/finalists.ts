export type NomineeScore = {
  id: string;
  name: string;
  nominationCount: number;
};

export function selectFinalists(nominees: NomineeScore[]) {
  const sorted = [...nominees].sort((a, b) => {
    if (b.nominationCount !== a.nominationCount) {
      return b.nominationCount - a.nominationCount;
    }
    return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
  });

  const cutoff = sorted.length > 5 ? sorted[4].nominationCount : null;
  const pool =
    cutoff == null
      ? sorted
      : sorted.filter((nominee) => nominee.nominationCount >= cutoff);

  let rank = 1;
  return pool.map((nominee, index) => {
    if (
      index > 0 &&
      nominee.nominationCount < pool[index - 1].nominationCount
    ) {
      rank = index + 1;
    }
    return {
      id: nominee.id,
      name: nominee.name,
      nominationCount: nominee.nominationCount,
      rank,
    };
  });
}
