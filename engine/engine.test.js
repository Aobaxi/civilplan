// 运行 node engine/engine.test.js，Python 对照只需标准库。
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { performance } = require('node:perf_hooks');
const { plan, reorder, optimize } = require('./engine.js');
const culverts = require('../examples/culverts.json');
const drainage = require('../examples/drainage.json');
const pavement = require('../examples/pavement.json');

function input(...arrays) {
  return { processes: arrays.map((durations, i) => ({ name: '工序' + i, durations })) };
}

// 依次检查每个施工段的前置关系、同一支队伍的连续作业、任务覆盖和最终完工日。
function verify(data, { rows, days }) {
  const m = data.processes[0].durations.length;
  const finish = Array(m).fill(0);
  const next = Array(m).fill(0);
  for (const { pi, segments } of rows) {
    assert.ok(segments.length);
    let free = segments[0].start;
    for (const { j, start, duration } of segments) {
      assert.equal(next[j]++, pi);
      assert.equal(duration, data.processes[pi].durations[j]);
      assert.ok(start >= finish[j]);
      assert.equal(start, free);
      finish[j] = free = start + duration;
    }
  }
  assert.deepEqual(next, Array(m).fill(data.processes.length));
  assert.equal(days, Math.max(...finish));
}

test('浏览器全局对象与 Node 接口', () => {
  const context = {};
  runInNewContext(readFileSync(join(__dirname, 'engine.js'), 'utf8'), context);
  for (const method of ['plan', 'reorder', 'optimize']) {
    assert.equal(typeof context.CivilEngine[method], 'function');
  }
  assert.equal(context.CivilEngine.plan(culverts).days, 36);
});

test('三套算例与错位差值明细', () => {
  for (const [data, steps, days, crews] of [
    [culverts, [4, 6, 4], 36, [1, 1, 1, 1]],
    [pavement, [2, 2], 12, [1, 1, 1]],
    [drainage, [2], 22, [1, 2, 3]]
  ]) {
    const result = plan(data);
    assert.equal(result.days, days);
    assert.deepEqual(result.steps, steps);
    assert.deepEqual(result.crews, crews);
    if (data !== culverts) assert.deepEqual(result.details, []);
    verify(data, result);
  }

  const { rows, details } = plan(culverts);
  assert.deepEqual(rows.map(r => r.segments[0].start), [0, 4, 10, 14]);
  assert.deepEqual(details, [
    { left: [4,7,12,17], right: [4,9,13,16], diff: [4,3,3,4], k: 4 },
    { left: [4,9,13,16], right: [4,7,11,15], diff: [4,5,6,5], k: 6 },
    { left: [4,7,11,15], right: [6,11,17,22], diff: [4,1,0,-2], k: 4 }
  ]);
});

test('重排时段名和每道工序的天数同步移动，原数据不变', () => {
  const before = JSON.stringify(culverts);
  const result = optimize(culverts);
  assert.deepEqual(result, { days: 35, order: [1,0,2,3], count: 24, ties: 4 });
  const changed = reorder(culverts, result.order);
  assert.deepEqual(changed.labels, ['二','三','一','四']);
  assert.deepEqual(changed.processes.map(p => p.durations),
    [[3,4,5,5], [5,4,4,3], [3,4,4,4], [5,6,6,5]]);
  assert.equal(plan(changed).days, result.days);
  assert.deepEqual(plan(changed).steps, [4,6,3]);
  assert.deepEqual(optimize(changed).order, [0,1,2,3]);
  changed.processes[0].durations[0]++;
  changed.labels[0] = '改';
  assert.equal(JSON.stringify(culverts), before);
  assert.deepEqual(reorder(input([1,2,3]), [2,0,1]).labels, ['3','1','2']);
});

test('单段、单工序、并列最优、队数大于段数、最大规模', () => {
  assert.deepEqual(optimize(input([9999])), { days: 9999, order: [0], count: 1, ties: 1 });
  assert.deepEqual(optimize(pavement), { days: 12, order: [0,1,2,3], count: 24, ties: 24 });
  assert.deepEqual(optimize(drainage), { days: 22, order: [0,1,2,3,4,5], count: 720, ties: 720 });
  const short = { ...input([9,9], [1,1]), mode: 'multiple' };
  const result = plan(short);
  assert.deepEqual(result.crews, [9,1]);
  assert.equal(result.rows.length, 3);
  assert.equal(result.days, 11);
  verify(short, result);
  const large = input(...Array(50).fill(Array(50).fill(9999)));
  assert.equal(plan(large).days, 99 * 9999);
  verify(large, plan(large));
});

test('无效输入、节拍约束和非法段序均给出中文报错', () => {
  const one = input([1]);
  for (const data of [
    null, [], {}, 5, { processes: [] }, { ...one, title: 42 }, { ...one, mode: 'other' },
    { processes: [null] }, { processes: [{ name: '  ', durations: [1] }] },
    input([]), input([1], [2,3]), input(Array(51).fill(1)), input(...Array(51).fill([2])),
    ...[0, -1, 10000, 1.2, '2', true, NaN, Infinity, null, undefined].map(t => input([t])),
    { ...input([2,2], [3,3]), mode: 'fixed' }, { ...input([2,3]), mode: 'multiple' },
    ...[null, ['A'], ['A','A'], ['A',' A '], ['A',' '], [1,2]].map(labels => ({ ...input([1,2]), labels }))
  ]) assert.throws(() => plan(data), /[一-龥]/);
  for (const order of [null, 0, [], [1,1], [2,0], [-1,0], ['0',1], [0,1.5], [0,,]]) {
    assert.throws(() => reorder(input([1,2]), order), /段序/);
  }
  assert.throws(() => optimize(input(Array(9).fill(1))), /8/);
});

test('与 schedule.py 比对原始排程及穷举最优解', () => {
  const cases = [culverts, pavement, drainage, input([4]), { ...input([7],[3]), mode: 'multiple' }];
  // 覆盖两道工序、三段、每段用时 1 至 3 天的全部 729 组输入。
  for (let code = 0; code < 729; code++) {
    const d = Array.from({ length: 6 }, (_, i) => Math.floor(code / 3 ** i) % 3 + 1);
    cases.push(input(d.slice(0,3), d.slice(3)));
  }
  const script = `
import json, sys, itertools
from schedule import plan
out = []
for data in json.load(sys.stdin):
    rows, steps, days = plan(data)
    p = data["processes"]
    scores = []
    for order in itertools.permutations(range(len(p[0]["durations"]))):
        reordered = [dict(a, durations=[a["durations"][j] for j in order]) for a in p]
        scores.append((plan(dict(data, processes=reordered))[2], order))
    best, order = min(scores)
    out.append([rows, steps, days, dict(days=best, order=order, count=len(scores),
                                       ties=sum(t == best for t, _ in scores))])
json.dump(out, sys.stdout)
`;
  const reference = JSON.parse(execFileSync(process.env.PYTHON || 'python',
    ['-B', '-X', 'utf8', '-c', script], {
      cwd: join(__dirname, '..'), input: JSON.stringify(cases), encoding: 'utf8', windowsHide: true
    }));
  for (const [i, data] of cases.entries()) {
    const result = plan(data);
    const rows = result.rows.map(r => [r.name, r.segments.map(s => [s.j, s.start, s.duration])]);
    assert.deepEqual([rows, result.steps, result.days, optimize(data)], reference[i]);
    verify(data, result);
  }
});

test('八段五十工序的完整枚举耗时', t => {
  const data = input(...Array.from({ length: 50 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => ((i + j * 31) * 37) % 9999 + 1)));
  const start = performance.now();
  const result = optimize(data);
  t.diagnostic(`40320 种排列用时 ${(performance.now() - start).toFixed(2)} ms`);
  assert.equal(result.count, 40320);
  assert.equal(plan(reorder(data, result.order)).days, result.days);
});
