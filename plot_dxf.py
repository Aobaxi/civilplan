"""Render the original CivilPlan A3 DXF. Plot third-party or modified drawings in CAD."""
import sys
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import ezdxf
from ezdxf.addons.drawing import Frontend, RenderContext, config
from ezdxf.addons.drawing.matplotlib import MatplotlibBackend

def plot(file, target, preview=False):
    doc = ezdxf.readfile(file)
    audit = doc.audit()
    if audit.errors or audit.fixes:
        raise ValueError("DXF 审计有异常，请核对原图。")
    paper = doc.layout("A3")
    d = paper.dxf_layout.dxf
    assert (d.paper_width,d.paper_height)==(420,297) and d.plot_type==5
    assert d.scale_numerator==d.scale_denominator==1
    vp = [v for v in paper.viewports() if v.dxf.id != 1]
    assert len(vp)==1 and vp[0].dxf.view_height==297
    assert vp[0].dxf.flags & 16384
    assert not doc.layers.get("VIEWPORTS").dxf.plot
    assert not target.exists()
    fig = plt.figure(figsize=(420/25.4,297/25.4),dpi=100)
    ax = fig.add_axes([0,0,1,1])
    cfg = config.Configuration(color_policy=config.ColorPolicy.BLACK,background_policy=config.BackgroundPolicy.WHITE,
                               lineweight_scaling=72/25.4,min_lineweight=.1,text_policy=config.TextPolicy.IGNORE)
    backend=MatplotlibBackend(ax,adjust_figure=False)
    Frontend(RenderContext(doc),backend,config=cfg).draw_layout(paper)
    # Restore each CAD TEXT outline from the TTF rather than clipped glyph paths.
    from matplotlib.font_manager import FontProperties
    from matplotlib.textpath import TextPath
    from matplotlib.transforms import Affine2D
    from matplotlib.patches import PathPatch
    import os
    fonts=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
    for e in doc.modelspace().query("TEXT"):
        style=doc.styles.get(e.dxf.style)
        font=fonts/style.dxf.font
        if not font.is_file():
            raise FileNotFoundError(font)
        h=e.dxf.height*256/171
        anchor=e.dxf.align_point
        t=TextPath((0,0),e.plain_text(),size=h,prop=FontProperties(fname=str(font)),usetex=False)
        extent=t.get_extents()
        dx=(extent.x0,extent.x0+extent.width/2,extent.x1)[e.dxf.halign]
        place=Affine2D().translate(-dx,-extent.y0-extent.height/2).scale(e.dxf.width,1).translate(anchor.x,anchor.y)
        ax.add_patch(PathPatch(t,lw=0,fc='black',transform=place+ax.transData,zorder=99999))
    ax.set_xlim(0,420)
    ax.set_ylim(0,297)
    ax.set_aspect('equal',adjustable='box')
    ax.set_axis_off()
    if len(ax.lines)+len(ax.patches)+len(ax.collections)<2:
        raise ValueError('图纸为空')
    fig.savefig(target,format="pdf",dpi=300,facecolor='white',metadata={'Title':file.stem})
    if preview:
        png=target.with_suffix('.png')
        assert not png.exists()
        fig.savefig(png,dpi=92,facecolor='white')
    plt.close(fig)
    assert target.read_bytes().startswith(b'%PDF-')
    print(file.name,len(doc.modelspace()),'entities,',target.stat().st_size,'bytes')
if __name__ == '__main__':
    plot(Path(sys.argv[1]),Path(sys.argv[2]),'--preview' in sys.argv[3:])
