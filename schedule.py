"""流水步距计算和排程。所有时刻从 0 起算。"""
import json
import math
from functools import reduce


def validate(data):
    if not isinstance(data, dict):
        raise ValueError("输入须为 JSON 对象")
    mode = data.get("mode", "nonrhythmic")
    if mode not in ("fixed", "multiple", "nonrhythmic"):
        raise ValueError("mode 只接受 fixed、multiple、nonrhythmic")
    if not isinstance(data.get("title", ""), str):
        raise ValueError("title 须为字符串")
    procs = data.get("processes")
    if not isinstance(procs, list) or not procs:
        raise ValueError("processes 至少需要一道工序")
    m = first = None
    for index, proc in enumerate(procs, 1):
        if not isinstance(proc, dict) or not isinstance(proc.get("name"), str) or not proc["name"].strip():
            raise ValueError(f"第 {index} 道工序缺少名称")
        times = proc.get("durations")
        if not isinstance(times, list) or not times or any(type(t) is not int or t <= 0 for t in times):
            raise ValueError(f"第 {index} 道工序的施工天数须为正整数数组")
        if m is None:
            m, first = len(times), times[0]
        if len(times) != m:
            raise ValueError("各工序的施工段数量必须相同")
        if mode == "fixed" and any(t != first for t in times):
            raise ValueError("固定节拍要求全部工序的每个施工段用时相等")
        if mode == "multiple" and any(t != times[0] for t in times):
            raise ValueError("成倍节拍要求同一工序的各施工段用时相等")
    if "labels" in data:
        labels = data["labels"]
        if not isinstance(labels, list) or len(labels) != m or any(
            not isinstance(label, str) or not label.strip() for label in labels
        ):
            raise ValueError("labels 要为每个施工段提供一个非空字符串")
        if len(set(labels)) != m:
            raise ValueError("施工段名不能重复")


def load(path):
    with open(path, encoding="utf-8-sig") as stream:
        data = json.load(stream)
    validate(data)
    return data


def cum(durs):
    out, s = [], 0
    for d in durs:
        s += d
        out.append(s)
    return out


def k_nonrhythmic(a, b):
    ca, cb = cum(a), cum(b)
    diffs = [ca[0]] + [ca[j] - cb[j - 1] for j in range(1, len(ca))]
    return max(diffs), diffs


def gcd_list(xs):
    return reduce(math.gcd, xs)


def plan(data):
    """返回 (rows, Ks, T)。rows = [(名字, [(段序, 开始, 天数)])]"""
    validate(data)
    procs = data["processes"]
    mode = data.get("mode", "nonrhythmic")
    durs = [p["durations"] for p in procs]
    m = len(durs[0])

    if mode == "fixed":
        t = durs[0][0]
        Ks = [t] * (len(durs) - 1)
        rows = []
        for i, p in enumerate(procs):
            segs = [(j, i * t + j * t, durs[i][j]) for j in range(m)]
            rows.append((p["name"], segs))
        T = (m + len(procs) - 1) * t
        return rows, Ks, T

    if mode == "multiple":
        K = gcd_list([t for d in durs for t in d])
        b = [d[0] // K for d in durs]
        N = sum(b)
        rows = []
        base = 0
        for i, p in enumerate(procs):
            crews = b[i]
            for c in range(min(m, crews)):
                segs = [(j, base + j * K, durs[i][j]) for j in range(m) if j % crews == c]
                rows.append((p["name"] if crews == 1 else f"{p['name']}-{c + 1}队", segs))
            base += crews * K
        T = (m + N - 1) * K
        return rows, [K], T

    Ks = []
    for i in range(len(durs) - 1):
        k, _ = k_nonrhythmic(durs[i], durs[i + 1])
        Ks.append(k)
    starts = [0]
    for k in Ks:
        starts.append(starts[-1] + k)
    rows = []
    for i, p in enumerate(procs):
        c = cum(durs[i])
        segs = [(j, starts[i] + (c[j - 1] if j else 0), durs[i][j]) for j in range(m)]
        rows.append((p["name"], segs))
    T = sum(Ks) + sum(durs[-1])
    return rows, Ks, T
