// CivilPlan · 连续工作日，时刻从 0 起算，作业占用 [start, start + duration)。
(function (root) {
  'use strict';

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function readInput(data) {
    if (!isObject(data)) throw new Error('输入须为 JSON 对象');
    const { mode = 'nonrhythmic', processes } = data;
    if (!['nonrhythmic', 'fixed', 'multiple'].includes(mode)) {
      throw new Error('流水方式只接受 fixed、multiple、nonrhythmic');
    }
    if ('title' in data && typeof data.title !== 'string') throw new Error('标题须为字符串');
    if (!Array.isArray(processes) || processes.length < 1 || processes.length > 50) {
      throw new Error('工序数量须为 1 至 50 道');
    }

    const durations = [];
    for (const [i, proc] of processes.entries()) {
      if (!isObject(proc) || typeof proc.name !== 'string' || !proc.name.trim()) {
        throw new Error(`第 ${i + 1} 道工序缺少名称`);
      }
      const times = proc.durations;
      if (!Array.isArray(times) || times.length < 1 || times.length > 50) {
        throw new Error(`第 ${i + 1} 道工序须有 1 至 50 个施工段`);
      }
      if (i && times.length !== durations[0].length) {
        throw new Error('各工序的施工段数量必须相同');
      }
      durations.push(times);
      for (const [j, t] of times.entries()) {
        if (!Number.isInteger(t) || t < 1 || t > 9999) {
          throw new Error(`第 ${i + 1} 道工序第 ${j + 1} 段的施工天数须为 1 至 9999 的整数`);
        }
        if (mode === 'fixed' && t !== durations[0][0]) {
          throw new Error('固定节拍要求全部工序的每个施工段用时相等');
        }
        if (mode === 'multiple' && t !== times[0]) {
          throw new Error('成倍节拍要求同一工序的各施工段用时相等');
        }
      }
    }

    const m = durations[0].length;
    const labels = 'labels' in data ? data.labels : Array.from({ length: m }, (_, j) => String(j + 1));
    if (!Array.isArray(labels) || labels.length !== m) {
      throw new Error('施工段名数量须与施工段数相同');
    }
    const seen = new Set();
    for (const label of labels) {
      if (typeof label !== 'string' || !label.trim()) throw new Error('施工段名须为非空字符串');
      if (seen.has(label.trim())) throw new Error('施工段名不能重复');
      seen.add(label.trim());
    }
    return { mode, labels, durations };
  }

  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
  }

  // 累加数列错位相减。优化时复用步距计算，省去每种排列的明细分配。
  function step(a, b, order, detail) {
    let left = 0, right = 0, k = 0;
    for (let i = 0; i < a.length; i++) {
      const j = order ? order[i] : i;
      left += a[j];
      const diff = left - right;
      right += b[j];
      if (diff > k) k = diff;
      if (detail) {
        detail.left.push(left);
        detail.right.push(right);
        detail.diff.push(diff);
      }
    }
    return k;
  }

  function plan(data) {
    const { mode, durations, labels } = readInput(data);
    const rows = [], steps = [], details = [], crews = [];
    const m = labels.length;
    const multiple = mode === 'multiple';
    const beat = multiple ? durations.map(d => d[0]).reduce(gcd) : durations[0][0];
    if (multiple) steps.push(beat);

    let base = 0, days = 0;
    for (const [pi, times] of durations.entries()) {
      if (pi > 0 && !multiple) {
        if (mode === 'fixed') {
          steps.push(beat);
        } else {
          const detail = { left: [], right: [], diff: [] };
          detail.k = step(durations[pi - 1], times, null, detail);
          steps.push(detail.k);
          details.push(detail);
        }
        base += steps[pi - 1];
      }

      // 成倍节拍按理论队数轮换，只列实际分到施工段的班组。
      const count = multiple ? times[0] / beat : 1;
      crews.push(count);
      const name = data.processes[pi].name;
      for (let c = 0; c < Math.min(m, count); c++) {
        const segments = [];
        let start = base + c * beat;
        for (let j = c; j < m; j += count) {
          segments.push({ j, start, duration: times[j] });
          start += times[j];
        }
        rows.push({ name: count === 1 ? name : `${name}-${c + 1}队`, pi, segments });
        days = Math.max(days, start);
      }
      if (multiple) base += times[0];
    }
    return { rows, steps, days, details, crews };
  }

  function reorder(data, order) {
    const { labels } = readInput(data);
    const m = labels.length;
    if (!Array.isArray(order) || order.length !== m || new Set(order).size !== m ||
        order.some(j => !Number.isInteger(j) || j < 0 || j >= m) || order.includes(undefined)) {
      throw new Error('段序须包含每个施工段的下标各一次，下标从 0 开始');
    }
    return {
      ...data,
      labels: order.map(j => labels[j]),
      processes: data.processes.map(proc => ({
        ...proc, durations: order.map(j => proc.durations[j])
      }))
    };
  }

  function optimize(data) {
    const { mode, durations, labels } = readInput(data);
    const m = labels.length;
    if (m > 8) throw new Error('段序优化仅支持 1 至 8 个施工段');

    const n = durations.length;
    const last = durations[n - 1].reduce((a, b) => a + b, 0);
    const constant = mode === 'nonrhythmic' ? null : plan(data).days;
    const result = { days: Infinity, order: [], count: 0, ties: 0 };
    const order = [];
    // 按原下标的字典序枚举。原序首先受检，同工期保留最先找到的方案。
    function visit(used) {
      if (order.length === m) {
        let days = constant ?? last;
        if (constant === null) {
          for (let i = 1; i < n; i++) days += step(durations[i - 1], durations[i], order);
        }
        result.count++;
        if (days < result.days) {
          result.days = days;
          result.order = order.slice();
          result.ties = 1;
        } else if (days === result.days) {
          result.ties++;
        }
        return;
      }
      for (let j = 0; j < m; j++) {
        if (used & (1 << j)) continue;
        order.push(j);
        visit(used | (1 << j));
        order.pop();
      }
    }
    visit(0);
    return result;
  }

  const api = { plan, reorder, optimize };
  root.CivilEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
