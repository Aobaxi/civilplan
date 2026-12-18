# 流水施工横道图

用一份 JSON 描述工序、施工段和节拍，计算流水步距与总工期，生成黑白网格 PNG 或可编辑的 CAD DXF。PNG 和 DXF 共用 `schedule.py`，使用相同的步距与起止时刻。

**[下载工具和四座涵洞算例（ZIP）](https://github.com/Aobaxi/construction-gantt/releases/download/v1.0.0/construction-gantt.zip)** · [校验值与版本说明](https://github.com/Aobaxi/construction-gantt/releases/tag/v1.0.0)

解压后在 examples 中打开 culverts.png 看排程，或用 CAD 打开 culverts.dxf 编辑。直接查看样例无需 Python。生成自己的图时，复制 culverts.json，按施工顺序修改各工序天数，再将 README 两条绘图命令中的 examples/culverts.json 换成新文件路径。

![四座涵洞施工顺序为三、二、一、四，总工期 36 天](examples/culverts.png)

## 运行

建议 Python 3.12。在仓库根目录执行以下命令，输出路径须为新文件。

```sh
python -m pip install -r requirements.txt
python gantt.py examples/culverts.json culverts.png
python gantt_dxf.py examples/culverts.json culverts.dxf
python -m unittest -v
```

[四座涵洞算例](examples/culverts.json) 的施工顺序为三、二、一、四。四道工序依次从第 1、5、11、15 天开始，流水步距为 4、6、4 天。最后一道工序连续施工 22 天，总工期 36 天。

## 输入约定

- `processes` 按工序先后排列。每项包含工序名 `name` 和正整数天数数组 `durations`，每道工序的施工段数须一致。
- 每个数组都要按实际施工顺序填写。`labels` 只标注段名，不自动重排天数。省略后按 1、2、3…标注。
- 控制台中每段的三个数依次为施工顺序号、开始时刻、完成时刻。时刻从 0 开始，例如 (1, 0, 4) 占用第 1 到第 4 天。

| mode | 使用条件 | 排程方式 |
| --- | --- | --- |
| nonrhythmic（默认） | 各段节拍可不同 | 前工序累加值减去下一工序上一段的累加值，取最大差值 |
| fixed | 所有工序、所有段节拍相同 | 相邻工序间隔一个节拍启动 |
| multiple | 同一工序各段节拍相同 | 以各工序节拍的最大公约数作步距，按队轮换施工 |

按连续工作日计算，未计入节假日、技术间歇、额外搭接与资源冲突。仅用于初步排程和教学。每天一格，长工期或长标签请在 CAD 中调整比例和文字。

PNG 需要微软雅黑、黑体、宋体、Noto Sans CJK SC 等中文字体之一。DXF 使用 R2010 格式，按 GRID、FRAME、BAR、TEXT 分层。文字样式 HZ 使用 simhei.ttf，缺少时可在 CAD 中替换中文字体。测试会重新读取 DXF，核对 16 条进度线、工期文字和结构审计结果。
