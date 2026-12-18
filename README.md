# CivilPlan｜施工进度计划编制系统

CivilPlan 根据施工段、工序和节拍计算流水步距与总工期，支持固定节拍、成倍节拍和无节奏流水施工。用一份 JSON 即可生成 PNG 横道图和可编辑的 CAD DXF，两种图纸共用同一份排程。

**[下载 CivilPlan 与三套算例（ZIP）](https://github.com/Aobaxi/civilplan/releases/download/v1.1.1/CivilPlan.zip)** · [校验值与版本说明](https://github.com/Aobaxi/civilplan/releases/tag/v1.1.1)

解压后打开 `examples` 目录，可以直接查看四座涵洞、四段路面和六段排水沟的 PNG，或用 CAD 编辑对应的 DXF。查看算例无需安装 Python。

![四座涵洞施工顺序为三、二、一、四，总工期 36 天](examples/culverts.png)

## 运行

建议使用 Python 3.12。在解压后的 `CivilPlan` 目录或源码根目录执行以下命令。自定义排程时，复制 `examples/culverts.json`，按施工顺序修改各工序天数，再将两条绘图命令中的输入路径替换为新文件路径。输出文件须使用尚未占用的文件名。

```sh
python -m pip install -r requirements.txt
python gantt.py examples/culverts.json culverts.png
python gantt_dxf.py examples/culverts.json culverts.dxf
python -m unittest -v
```

[四座涵洞算例](examples/culverts.json) 的施工顺序为三、二、一、四。四道工序依次从第 1、5、11、15 天开始，流水步距为 4、6、4 天。最后一道工序连续施工 22 天，总工期 36 天。

## 另外两种排程

| 输入文件 | 工序与分段 | 预期结果 |
| --- | --- | --- |
| [四段路面](examples/pavement.json) | 底基层、基层、面层，每段各 2 天 | 固定节拍，3 支队伍，12 天 |
| [六段排水沟](examples/drainage.json) | 开挖、垫层、砌筑，每段分别为 2、4、6 天 | 成倍节拍，步距 2 天，6 支队伍，22 天 |

排水沟算例中，开挖仅需一队，垫层分两队，砌筑分三队。第一段需 12 天，每隔 2 天再完成一段，六段共需 22 天。示例只演示排程算法，未计入养护和其他技术间歇。下载包的 examples 目录内附三个算例的 PNG 和 DXF。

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

## 许可与来源

自有代码采用 [MIT 许可证](LICENSE)。第三方组件沿用各自的许可。图片和演示素材不在自有代码授权范围内。

PNG 绘制使用 Matplotlib，DXF 导出使用 ezdxf。两项依赖由 requirements.txt 安装，各自的许可证随发行包提供。示例图由仓库内的教学数据生成，未附字体文件。
