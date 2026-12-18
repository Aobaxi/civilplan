# CivilPlan｜施工进度计划编制系统

从节拍表生成施工进度计划，比较施工段顺序，导出带图框、图签和工作日历的 A3 横道图。支持无节奏、固定节拍和成倍节拍流水施工。

**[下载完整包 · Windows x64、离线网页和算例](https://github.com/Aobaxi/civilplan/releases/download/v2.1.0/CivilPlan.zip)** · [单文件离线网页](https://github.com/Aobaxi/civilplan/releases/download/v2.1.0/CivilPlan.html) · [A3 样张 PDF](https://github.com/Aobaxi/civilplan/releases/download/v2.1.0/CivilPlan-A3.pdf) · [SHA-256](https://github.com/Aobaxi/civilplan/releases/download/v2.1.0/SHA256SUMS.txt)

解压后运行 `CivilPlan-Windows/CivilPlan.exe`，保留同目录 3 个 DLL。Windows 版未签名，依赖 .NET Framework 4.8 和 Edge WebView2。也可用新版 Edge 或 Chrome 打开 `CivilPlan.html`。日常排程与出图可在本机离线完成，无需 Python 或 Node.js。

![四座涵洞施工进度计划，原方案 36 个工作日，A3 横向](docs/culverts-a3.png)

上图由示例 DXF 回读生成。通用图框可在 CAD 内修改。用于施工初排和教学，工程使用前须结合现场条件复核技术间歇、资源安排及签审要求。

## A3 出图

选「CAD 出图」设置工程、图签和日历，单张输出带 A3 图纸空间的 R2010 DXF，多张按页导出 ZIP。Ctrl+P 在该页打印 A3 进度图，其余页面打印 A4 计算书。打印设置与限制见[出图说明](PRINTING.md)。图签、休息日和起算日随工程 JSON 保存，旧版 JSON 可直接打开。

- `web/sheet.js` 生成以毫米计的图面对象，供预览和 CAD 共用。`web/plot.js` 管理图签、日期明细、分张打包和打印。
- `cad/writer.js` 写 CAD 图元。模板 `cad/base.js` 已包含在内，使用 `python cad/make_template.py` 可重新生成。
- `node cad.test.cjs` 与网页测试使用相同环境，覆盖日期、分幅、长段名、双纸型和草稿。
- Windows 可执行 `python plot_dxf.py A3.dxf A3.pdf` 回读本版原始 A3 图并输出矢量样张。需要仿宋和黑体。该脚本按原始图纸的单行文字和固定视口绘制，第三方图和修改后的成品请由 CAD 重出。

## 从四座涵洞开始

- 在「进度计划」中修改节拍。点横道图中的作业条可定位到表格。拖动行号调整工序，拖动列头箭头调整施工顺序。方向键移动，回车向下，Ctrl+Z 撤销，Ctrl+Y 重做。
- 在「计算过程」中检查累加、错位、差值和最大值。在计算过程页按 Ctrl+P 打印计算书或保存为 PDF。工期或行数超过单图限制时，计算书保留数据表和推导，省略横道图。
- 在「顺序比选」中，四个施工段共 24 种排列，4 种并列最短。推荐二、三、一、四，最后一道步距从 4 天变为 3 天，工期从 36 天降至 35 天。确认现场允许调整施工段顺序再应用。最多穷举 8 个施工段，工序先后与每段用时不变。
- 「文件」可新建、打开 JSON、导入 UTF-8 CSV 或载入其他案例。Ctrl+S 另存 JSON 可保留流水方式。草稿只存最近一个有效工程，桌面版和网页各自保存。无痕模式或清理浏览数据可能移除草稿。多窗口发生冲突时请另存 JSON。
- 从 Excel 复制矩形区域可粘贴到现有数据格。整表导入请使用「粘贴」，首行填段名，首列填工序名。CSV 及整表粘贴按无节奏流水导入。固定节拍编辑一格会改整表，成倍节拍会改整行。
- 支持 1 至 50 道工序、1 至 50 个施工段和每格 1 至 9999 个整天。段名须唯一。PNG 单图上限为 420 天和 180 行，同时受位图容量限制。工作日长卷 DXF 上限为 5000 天，A3 图每张最多 40 天、10 行，全套上限 48 张。超长工程请导出进度明细 CSV。

## 构建与测试

在源码目录中使用 Node.js 20 或更新版本执行 `node build.cjs`，生成 `dist/CivilPlan.html`。脚本会备份同名旧网页。Windows 桌面版需要 64 位 Node.js、系统自带的 .NET Framework 编译器和 tar、Edge WebView2 运行时，以及 Microsoft.Web.WebView2 1.0.2365.46 的原始 NuGet 包。将 SDK 放在本目录下并命名为 `webview2.nupkg`，再运行 `node desktop/build.cjs`。构建脚本会校验 SDK，生成独立目录并执行自检。SDK、测试工具及运行时未打入源码目录。

- `node --test engine/engine.test.js` 需要命令行可用的 Python 3。与 Python 算法对照 734 组排程和顺序比选。
- `node ui.test.cjs` 使用本机已安装的 playwright-core 和匹配的 Chromium，离线测试真实页面。下载和截图写到临时目录。
- `python -m unittest -v` 使用下方 Python 依赖，覆盖原版排程和 DXF 结构。
- `web/dxf-base.js` 是由 ezdxf 生成的空白图纸结构，已包含在源码中。如需重建，先将原文件备份到其他位置，再执行 `python make_template.py`。

## Python 命令行工具

CivilPlan 根据施工段、工序和节拍计算流水步距与总工期，支持固定节拍、成倍节拍和无节奏流水施工。用一份 JSON 即可生成 PNG 横道图和可编辑的 CAD DXF，两种图纸共用同一份排程。

`examples` 目录保留三套输入数据和旧版四座涵洞示意图。

![四座涵洞施工顺序为三、二、一、四，总工期 36 天](examples/culverts.png)

### 运行命令

建议使用 Python 3.12。请下载 [v2.1.0 源码](https://github.com/Aobaxi/civilplan/archive/refs/tags/v2.1.0.zip)，解压后在含 `requirements.txt` 的源码根目录执行以下命令。便携包只包含运行程序和示例。自定义排程时，复制 `examples/culverts.json`，按施工顺序修改各工序天数，再将两条绘图命令中的输入路径替换为新文件路径。输出文件须使用尚未占用的文件名。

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

排水沟算例中，开挖仅需一队，垫层分两队，砌筑分三队。第一段需 12 天，每隔 2 天再完成一段，六段共需 22 天。示例只演示排程算法，未计入养护和其他技术间歇。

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

交互版图标使用 Lucide 0.468.0，见 [Lucide 许可](Lucide-LICENSE.txt)。Windows 便携目录中包含 WebView2 对应 DLL、许可和第三方声明。Python 命令行工具绘制 PNG 使用 Matplotlib，导出 DXF 使用 ezdxf。两项依赖由 requirements.txt 安装，各自的许可证随发行包提供。示例图由仓库内的教学数据生成，未附字体文件。
