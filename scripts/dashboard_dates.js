/* Shared UTC-only forecast helpers; also exercised directly by Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VVVDates = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const dayMs = 86400000;
  function unlockForecast(daily, now = new Date(), days = 7) {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const byDay = new Map(daily.map(row => [row.day, row]));
    return Array.from({ length: days }, (_, offset) => {
      const date = new Date(today + offset * dayMs).toISOString().slice(0, 10);
      const initiationDay = new Date(today + (offset - 7) * dayMs).toISOString().slice(0, 10);
      const row = byDay.get(initiationDay);
      const value = row?.initiated_amount;
      const amount = value === null || value === undefined ? null : Number(value);
      return { date, amount: Number.isFinite(amount) ? amount : null };
    });
  }
  function forecastDateLabel(day) {
    return new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'
    });
  }
  function futureChartPoints(labels, forecast) {
    const known = new Set(labels);
    const last = labels.length ? labels[labels.length - 1] : '';
    return forecast.filter(row => row.date > last && !known.has(row.date));
  }
  return { unlockForecast, forecastDateLabel, futureChartPoints };
});
