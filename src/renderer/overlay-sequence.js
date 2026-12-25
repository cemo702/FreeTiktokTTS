/** Pure helpers shared by the overlay and regression tests. */
export function tickerSequence(rule) {
  const steps = [];
  if (rule.before) steps.push({ type: 'animation', asset: rule.beforeAsset });
  steps.push({ type: 'text' });
  if (rule.after) steps.push({ type: 'animation', asset: rule.afterAsset });
  return steps;
}

export function matchingTickers(tickers, giftName) {
  const name = String(giftName ?? '').trim().toLocaleLowerCase('tr');
  if (!name) return [];
  return tickers.filter(rule => rule.giftName && rule.giftName.trim().toLocaleLowerCase('tr') === name);
}
