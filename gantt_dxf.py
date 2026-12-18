"""CivilPlan · 生成可编辑的流水施工横道图 DXF"""
import argparse
from pathlib import Path

from schedule import load, plan

import ezdxf
from ezdxf.enums import TextEntityAlignment as TA

DY = [0.10, -0.12, 0.08, -0.04]



def build(data, out_dxf):
    rows, Ks, T = plan(data)
    LW_COL = max(2.4, 0.31 * max(len(name) for name, _ in rows) + 0.5)
    m = len(data["processes"][0]["durations"])
    labels = data.get("labels") or [str(i + 1) for i in range(m)]
    n = len(rows)
    total = n + 1

    doc = ezdxf.new("R2010", setup=True)
    doc.header["$INSUNITS"] = 4
    doc.header["$LUNITS"] = 2
    doc.header["$TEXTSTYLE"] = "HZ"
    msp = doc.modelspace()
    for name, lw, color in [("GRID", 9, 7), ("FRAME", 35, 7), ("BAR", 50, 7), ("TEXT", 25, 7)]:
        doc.layers.add(name, color=color, lineweight=lw)
    st = doc.styles.add("HZ", font="simhei.ttf")
    st.dxf.width = 1.0

    # 网格：每日竖线 0..T
    for i in range(T):
        msp.add_line((i, 0), (i, total), dxfattribs={"layer": "GRID", "lineweight": 9})
    # 表头横线（工序/天 行下边界）与各行横线
    for r in range(1, total):
        msp.add_line((-LW_COL, r), (T, r), dxfattribs={"layer": "GRID", "lineweight": 9})
    # 外框
    msp.add_lwpolyline([(T, 0), (-LW_COL, 0), (-LW_COL, total), (T, total)], close=False,
                       dxfattribs={"layer": "FRAME", "const_width": 0.03})
    msp.add_line((-LW_COL, total - 1), (0, total), dxfattribs={"layer": "FRAME", "lineweight": 18})
    # 最右一天竖虚线
    msp.add_line((T, 0), (T, total),
                 dxfattribs={"layer": "FRAME", "linetype": "DASHED", "lineweight": 18})

    def txt(s, x, y, h, align=TA.MIDDLE_CENTER, layer="TEXT"):
        t = msp.add_text(s, dxfattribs={"style": "HZ", "height": h, "layer": layer})
        t.set_placement((x, y), align=align)
        return t

    # 表头 工序 / 天
    txt("工序", -LW_COL + 0.12, total - 0.32, 0.26, TA.MIDDLE_LEFT)
    txt("天", -0.12, total - 0.74, 0.26, TA.MIDDLE_RIGHT)
    # 天号
    for d in range(1, T + 1):
        txt(str(d), d - 0.5, total - 0.5, 0.26)

    # 行名 + 进度线 + 段号
    for k, (name, segs) in enumerate(rows):
        y = n - 1 - k
        txt(name, -LW_COL / 2, y + 0.5, 0.28)
        for idx, t0, d in segs:
            off = DY[idx % len(DY)]
            yy = y + 0.42 + off
            msp.add_lwpolyline([(t0, yy), (t0 + d, yy)],
                               dxfattribs={"layer": "BAR", "const_width": 0.14})
            txt(labels[idx], t0 + d / 2, yy + 0.11, 0.30, TA.BOTTOM_CENTER)

    # 图下 K / T
    if Ks:
        txt("K = " + " / ".join(str(k) for k in Ks) + " 天", -LW_COL, -0.25, 0.30, TA.TOP_LEFT)
    txt(f"T = {T} 天", T, -0.25, 0.32, TA.TOP_RIGHT)
    if data.get("title"):
        txt(data["title"], T / 2, total + 0.75, 0.42, TA.BOTTOM_CENTER)

    audit = doc.audit()
    if audit.errors or audit.fixes:
        raise ValueError("DXF 结构校验未通过")
    doc.saveas(out_dxf)
    return rows, Ks, T


def main():
    parser = argparse.ArgumentParser(description="CivilPlan｜施工进度计划编制系统 · 生成可编辑的流水施工横道图 DXF")
    parser.add_argument("--version", action="version", version="CivilPlan 1.1.1")
    parser.add_argument("source", type=Path, help="UTF-8 JSON")
    parser.add_argument("output", type=Path, help=".dxf")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".dxf":
        parser.error("输出文件请使用 " + ".dxf" + " 后缀")
    if args.output.exists():
        parser.error("输出文件已存在，请指定新路径")
    try:
        data = load(args.source)
        rows, steps, days = build(data, args.output)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print("K =", steps, "T =", days)
    for name, segs in rows:
        print(name, [(idx + 1, start, start + duration) for idx, start, duration in segs])
    print("saved", args.output)


if __name__ == "__main__":
    main()
