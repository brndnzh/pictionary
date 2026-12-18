/**
 * @param {{ number: number, correct: boolean, first: boolean }[]} entries
 * @param {number} today
 */
export function streakCounts(entries, today) {
  const byDay = new Map();
  for (const entry of entries) byDay.set(entry.number, entry);
  const start = byDay.has(today) ? today : today - 1;
  let played = 0;
  for (let number = start; byDay.has(number); number -= 1) played += 1;
  let correct = 0;
  for (let number = start; byDay.has(number); number -= 1) {
    const row = byDay.get(number);
    if (row.correct) correct += 1;
    else if (row.first) continue;
    else break;
  }
  return { played, correct };
}
