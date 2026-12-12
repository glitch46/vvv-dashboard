const assert = require('node:assert/strict');
const test = require('node:test');
const { unlockForecast, forecastDateLabel, futureChartPoints } = require('./dashboard_dates.js');

test('December 10 initiations remain on December 17 in all client time zones', () => {
  const forecast = unlockForecast([{ day: '2026-12-10', initiated_amount: 389150.06281265226 }], new Date('2026-12-12T19:00:00Z'));
  assert.equal(forecast.find(row => row.date === '2026-12-17').amount, 389150.06281265226);
  assert.equal(forecastDateLabel('2026-12-17'), 'Thu, Dec 17');
});

test('today follows UTC even when the input carries a different local date', () => {
  const forecast = unlockForecast([], new Date('2026-12-12T01:00:00+14:00'));
  assert.equal(forecast[0].date, '2026-12-11');
});

test('unknown initiation days remain null, while verified zero stays zero', () => {
  const forecast = unlockForecast([{ day: '2026-12-05', initiated_amount: 0 }], new Date('2026-12-12T10:00:00Z'));
  assert.equal(forecast[0].amount, 0);
  assert.equal(forecast[1].amount, null);
});

test('forecast extension cannot duplicate the last historical day or fill missing values with zero', () => {
  const rows = futureChartPoints(['2026-12-11', '2026-12-12'], [
    { date: '2026-12-12', amount: 10 }, { date: '2026-12-13', amount: null }
  ]);
  assert.deepEqual(rows, [{ date: '2026-12-13', amount: null }]);
});
