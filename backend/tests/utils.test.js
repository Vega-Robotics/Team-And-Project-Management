const test = require('node:test');
const assert = require('node:assert/strict');
const { hoursBetween, countWorkingDaysBetween, getDateKey, getWeekBounds } = require('../src/utils/dateUtils');
const { safePercentage } = require('../src/services/resourceService');
const { hashToken, safeEqual, generateCode } = require('../src/utils/crypto');
const { reportToCSV } = require('../src/services/reportService');

test('hoursBetween computes working hours accurately minus breaks', () => {
  const start = '2026-12-25T04:00:00.000Z';
  const end = '2026-12-25T13:00:00.000Z';
  assert.equal(hoursBetween(start, end, 60), 8);
  assert.equal(hoursBetween(start, end, 0), 9);
});

test('hoursBetween rejects negative/invalid ranges safely', () => {
  assert.equal(hoursBetween('2026-12-25T13:00:00.000Z', '2026-12-25T04:00:00.000Z', 0), 0);
  assert.equal(hoursBetween(null, null, 0), 0);
});

test('countWorkingDaysBetween counts Mon-Fri accurately', () => {
  // 2026-12-21 is Monday, 2026-12-27 is Sunday
  assert.equal(countWorkingDaysBetween('2026-12-21', '2026-12-27', [1, 2, 3, 4, 5]), 5);
  assert.equal(countWorkingDaysBetween('2026-12-21', '2026-12-23', [1, 2, 3, 4, 5]), 3);
});

test('getDateKey formats in Asia/Kolkata timezone', () => {
  // 2026-12-25T20:00:00Z is 2026-12-26 01:30 IST
  assert.equal(getDateKey('2026-12-25T20:00:00.000Z', 'Asia/Kolkata'), '2026-12-26');
});

test('getWeekBounds returns Monday to Sunday', () => {
  const bounds = getWeekBounds('2026-12-25T10:00:00.000Z', 'Asia/Kolkata');
  assert.equal(bounds.startKey, '2026-12-21');
  assert.equal(bounds.endKey, '2026-12-27');
});

test('safePercentage avoids division by zero', () => {
  assert.equal(safePercentage(10, 0), 0);
  assert.equal(safePercentage(10, null), 0);
  assert.equal(safePercentage(30, 40), 75);
});

test('crypto helpers hash deterministically and compare safely', () => {
  assert.equal(hashToken('abc'), hashToken('abc'));
  assert.notEqual(hashToken('abc'), hashToken('def'));
  assert.equal(safeEqual('secret1', 'secret1'), true);
  assert.equal(safeEqual('secret1', 'secret2'), false);
  assert.match(generateCode('PRJ', 5), /^PRJ-[A-Z0-9]{5}$/);
});

test('reportToCSV generates well-formed CSV snapshot', () => {
  const csv = reportToCSV({
    title: 'Daily Report (2026-12-25)',
    reportCode: 'RPT-TEST1',
    periodStartKey: '2026-12-25',
    periodEndKey: '2026-12-25',
    generatedAt: '2026-12-25T15:00:00.000Z',
    summary: { totalTasks: 10, completedTasks: 6 },
    sections: {
      projectProgress: [{ projectCode: 'PRJ-1', name: 'Demo', status: 'Active', progressPercentage: 60, totalTasks: 10, completedTasks: 6, blockedTasks: 0, hoursLogged: 40, estimatedHours: 80 }],
      memberContributions: [],
    },
  });
  assert.ok(csv.includes('RPT-TEST1'));
  assert.ok(csv.includes('PRJ-1,Demo,Active,60'));
});

