import { selectFinalists } from './finalists.js';

describe('finalistas', () => {
  it('incluye a quien empata en el quinto puesto', () => {
    const passed = selectFinalists([
      { id: '1', name: 'Ana', nominationCount: 10 },
      { id: '2', name: 'Bea', nominationCount: 9 },
      { id: '3', name: 'Cora', nominationCount: 8 },
      { id: '4', name: 'Dora', nominationCount: 7 },
      { id: '5', name: 'Eva', nominationCount: 6 },
      { id: '6', name: 'Fina', nominationCount: 6 },
      { id: '7', name: 'Gala', nominationCount: 1 },
    ]);
    expect(passed.map((person) => person.name)).toEqual([
      'Ana',
      'Bea',
      'Cora',
      'Dora',
      'Eva',
      'Fina',
    ]);
    expect(passed.at(-1)?.rank).toBe(5);
  });
});
