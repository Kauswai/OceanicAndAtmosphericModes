import assert from 'node:assert/strict';
import test from 'node:test';

import {
    MODE_BY_ID,
    anomalyColor,
    fmtMode,
    memberShares,
    phaseOf,
    quantile,
    seriesFor,
} from '../src/modes.ts';

test('fmtMode omits leading plus sign on absolute modes', () => {
    assert.equal(fmtMode(MODE_BY_ID.t10cap, 231.4), '231.40');
    assert.equal(fmtMode(MODE_BY_ID.wave1, 412.2, 0), '412');
    assert.equal(fmtMode(MODE_BY_ID.roni, 1.25), '+1.25');
    assert.equal(fmtMode(MODE_BY_ID.roni, -0.75), '−0.75');
});

test('phaseOf handles unlabeled and thresholded modes', () => {
    assert.equal(phaseOf(MODE_BY_ID.t10cap, 240), 'neutral');
    assert.equal(phaseOf(MODE_BY_ID.roni, 0.6), 'pos');
    assert.equal(phaseOf(MODE_BY_ID.roni, -0.6), 'neg');
    assert.equal(phaseOf(MODE_BY_ID.roni, 0.2), 'neutral');
    assert.equal(phaseOf(MODE_BY_ID.pv, -2), 'neg');
});

test('memberShares skips null values cleanly', () => {
    const sh = memberShares(MODE_BY_ID.roni, [[1], [-1], [0], [null]], 0);
    assert.equal(sh.pos, 1 / 3);
    assert.equal(sh.neg, 1 / 3);
    assert.equal(sh.neutral, 1 / 3);
});

test('quantile and anomalyColor return expected shapes', () => {
    assert.equal(quantile([10, 20, 30, 40], 0.5), 25);
    assert.equal(anomalyColor(null, 3), '#888888');
    assert.match(anomalyColor(1.5, 3), /^#[0-9a-f]{6}$/);
});

test('seriesFor supports ECMWF ENS for MJO when available', () => {
    const data = {
        version: 2,
        generated: '2026-12-20T00:00Z',
        daily: null,
        weekly: {},
        monthly: { source: 'test', months: [], series: {} },
        official: {},
        seasonal: null,
        tele: {},
    };
    const mjo = {
        analysis: { days: [{ d: '2026-12-19', x: 1, y: 0 }] },
        forecast: {
            model: 'GEFS',
            init: '2026-12-20T00:00Z',
            dates: ['2026-12-20'],
            members: [[[1, 0]]],
            mean: [[1, 0]],
        },
        forecasts: {
            ecmwf: {
                model: 'ECMWF ENS',
                init: '2026-12-20T00:00Z',
                dates: ['2026-12-20'],
                members: [[[2, 0]], [[0, 2]]],
                mean: [[1, 1]],
            },
        },
    };
    const gefsSeries = seriesFor(data, MODE_BY_ID.mjo, mjo, 'gefs');
    assert.equal(gefsSeries.forecast?.model, 'GEFS');
    const ecSeries = seriesFor(data, MODE_BY_ID.mjo, mjo, 'ecmwf');
    assert.equal(ecSeries.forecast?.model, 'ECMWF ENS');
    assert.equal(ecSeries.forecast?.members.length, 2);
});
