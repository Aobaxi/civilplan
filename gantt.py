"""CivilPlan · 生成流水施工横道图 PNG"""
import argparse
from pathlib import Path

from schedule import load, plan

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

FONT_CANDIDATES = ["Microsoft YaHei", "SimHei", "SimSun", "Noto Sans CJK SC", "PingFang SC", "WenQuanYi Zen Hei"]
DY = [0.10, -0.12, 0.08, -0.04]


def setup_font():
    for f in FONT_CANDIDATES:
        try:
            font_manager.findfont(f, fallback_to_default=False)
            plt.rcParams["font.family"] = f
            return f
        except Exception:
            continue
    raise ValueError("请安装一个支持中文的字体，如 Noto Sans CJK SC")


def draw(data, out):
    rows, Ks, T = plan(data)
    setup_font()
    m = len(data["processes"][0]["durations"])
    labels = data.get("labels") or [str(i + 1) for i in range(m)]
    n = len(rows)

    fig, ax = plt.subplots(figsize=(min(17, max(11, T * 0.42)), 0.85 * n + 2.0))
    LW_COL = max(3.2, (T + 2) * 0.018 * max(len(name) for name, _ in rows))
    total = n + 1

    for i in range(T):
        ax.plot([i, i], [0, total], color="black", lw=0.55, zorder=1)
    for r in range(total + 1):
        ax.plot([-LW_COL, T], [r, r], color="black",
                lw=0.9 if r in (0, total) else 0.55, zorder=1)
    ax.plot([-LW_COL, -LW_COL], [0, total], color="black", lw=1.6)
    ax.plot([0, 0], [0, total], color="black", lw=1.6)
    ax.plot([T, T], [0, total], color="black", lw=1.6, ls=(0, (6, 4)))
    ax.plot([-LW_COL, T], [total, total], color="black", lw=1.6)
    ax.plot([-LW_COL, T], [0, 0], color="black", lw=1.6)

    ax.plot([-LW_COL, 0], [total - 1.0, total], color="black", lw=0.8, zorder=2)
    ax.text(-LW_COL + 0.42, total - 0.22, "工序", ha="left", va="center", fontsize=9.5)
    ax.text(-0.42, total - 0.80, "天", ha="right", va="center", fontsize=9.5)

    step = 5 if T <= 60 else 10
    for d in range(1, T + 1):
        ax.text(d - 0.5, total - 0.5, str(d), ha="center", va="center",
                fontsize=(7.4 if T > 40 else 8.4) if d % step else 8.6,
                fontweight="bold" if d % step == 0 else "normal")

    for k, (name, segs) in enumerate(rows):
        y = n - 1 - k
        ax.text(-LW_COL / 2, y + 0.5, name, ha="center", va="center", fontsize=10.5)
        for idx, t0, d in segs:
            off = DY[idx % len(DY)]
            yy = y + 0.42 + off
            ax.plot([t0, t0 + d], [yy, yy], color="black", lw=4.6,
                    solid_capstyle="butt", zorder=3)
            ax.text(t0 + d / 2, yy + 0.14, labels[idx], ha="center", va="bottom",
                    bbox={"facecolor": "white", "edgecolor": "none", "pad": 0.4},
                    fontsize=11, zorder=4)

    ax.text(-LW_COL, -0.45, ("K = " + " / ".join(str(k) for k in Ks) + " 天") if Ks else "",
            ha="left", va="top", fontsize=10.5)
    ax.text(T, -0.45, f"T = {T} 天", ha="right", va="top", fontsize=11.5)
    if data.get("title"):
        ax.set_title(data["title"], fontsize=12, pad=10)

    ax.set_xlim(-LW_COL - 2.4, T + 1.6)
    ax.set_ylim(-1.0, total + 1.0)
    ax.axis("off")
    plt.tight_layout()
    plt.savefig(out, dpi=175, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return rows, Ks, T


def main():
    parser = argparse.ArgumentParser(description="CivilPlan｜施工进度计划编制系统 · 生成流水施工横道图 PNG")
    parser.add_argument("--version", action="version", version="CivilPlan 2.1.0")
    parser.add_argument("source", type=Path, help="UTF-8 JSON")
    parser.add_argument("output", type=Path, help=".png")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".png":
        parser.error("输出文件请使用 " + ".png" + " 后缀")
    if args.output.exists():
        parser.error("输出文件已存在，请指定新路径")
    try:
        data = load(args.source)
        rows, steps, days = draw(data, args.output)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print("K =", steps, "T =", days)
    for name, segs in rows:
        print(name, [(idx + 1, start, start + duration) for idx, start, duration in segs])
    print("saved", args.output)


if __name__ == "__main__":
    main()
