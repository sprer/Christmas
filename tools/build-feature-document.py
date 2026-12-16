"""Build the editable document and local reading page from the feature spec."""
from pathlib import Path
from html import escape
import re

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

root = Path(__file__).resolve().parents[1]
source = root / 'docs' / '功能说明.md'
output = root / 'output' / 'docs'
output.mkdir(parents=True, exist_ok=True)
doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = Inches(8.5), Inches(11)
section.top_margin = section.bottom_margin = Inches(1)
section.left_margin = section.right_margin = Inches(1)

for name in ('Normal', 'Title', 'Heading 1', 'Heading 2', 'List Number'):
    style = doc.styles[name]
    style.font.name = 'Times New Roman'
    style.font.size = Pt(12)
    style.font.color.rgb = RGBColor(0, 0, 0)
    fonts = style.element.get_or_add_rPr().get_or_add_rFonts()
    for attr in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme'):
        fonts.attrib.pop(qn('w:' + attr), None)
    # Times New Roman has no Chinese glyphs; use the native Chinese serif face.
    fonts.set(qn('w:eastAsia'), '宋体')
    style.paragraph_format.line_spacing = 1.1
    style.paragraph_format.space_after = Pt(6)
doc.styles['Title'].font.size = Pt(18)
doc.styles['Title'].paragraph_format.space_after = Pt(12)
doc.styles['Heading 1'].font.size = Pt(15)
doc.styles['Heading 1'].paragraph_format.space_before = Pt(12)
doc.styles['Heading 1'].paragraph_format.space_after = Pt(6)
for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):
    border.set(qn('w:val'), 'nil')

html = []
lines = source.read_text(encoding='utf-8-sig').splitlines()
i = 0
while i < len(lines):
    text = lines[i].strip()
    if not text:
        i += 1
        continue
    if text.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].strip().startswith('|'):
            cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
            if not all(re.fullmatch(r':?-+:?', c) for c in cells):
                rows.append(cells)
            i += 1
        table = doc.add_table(rows=0, cols=len(rows[0]))
        table.autofit = False
        table.columns[0].width = Inches(1.1)
        table.columns[1].width = Inches(5.4)
        html.append('<table>')
        for row_index, cells in enumerate(rows):
            row = table.add_row()
            no_split = OxmlElement('w:cantSplit')
            row._tr.get_or_add_trPr().append(no_split)
            if row_index == 0:
                repeat = OxmlElement('w:tblHeader')
                row._tr.get_or_add_trPr().append(repeat)
            html.append('<tr>')
            for col, value in enumerate(cells):
                cell = row.cells[col]
                cell.width = Inches(1.1 if col == 0 else 5.4)
                cell.text = value
                tc_pr = cell._tc.get_or_add_tcPr()
                edges = OxmlElement('w:tcBorders')
                for edge in ('top', 'left', 'bottom', 'right'):
                    border = OxmlElement('w:' + edge)
                    for key, val in (('val', 'single'), ('sz', '4'), ('color', 'D9D9D9')):
                        border.set(qn('w:' + key), val)
                    edges.append(border)
                tc_pr.append(edges)
                margins = OxmlElement('w:tcMar')
                for edge in ('top', 'bottom', 'left', 'right'):
                    margin = OxmlElement('w:' + edge)
                    margin.set(qn('w:w'), '80')
                    margin.set(qn('w:type'), 'dxa')
                    margins.append(margin)
                tc_pr.append(margins)
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(3)
                p.paragraph_format.space_before = Pt(3)
                if row_index == 0:
                    shading = OxmlElement('w:shd')
                    shading.set(qn('w:fill'), 'EEEEEE')
                    tc_pr.append(shading)
                    p.paragraph_format.keep_with_next = True
                    for run in p.runs:
                        run.bold = True
                tag = 'th' if row_index == 0 else 'td'
                html.append(f'<{tag}>{escape(value)}</{tag}>')
            html.append('</tr>')
        html.append('</table>')
        doc.add_paragraph().paragraph_format.space_after = Pt(0)
        continue
    if text.startswith('# '):
        value = text[2:]
        doc.add_paragraph(value, 'Title')
        html.append(f'<h1>{escape(value)}</h1>')
    elif text.startswith('## '):
        value = text[3:]
        doc.add_paragraph(value, 'Heading 1')
        html.append(f'<h2>{escape(value)}</h2>')
    elif re.match(r'^\d+\. ', text):
        value = re.sub(r'^\d+\. ', '', text)
        doc.add_paragraph(value, 'List Number')
        html.append(f'<p class="step">{escape(text)}</p>')
    else:
        doc.add_paragraph(text)
        html.append(f'<p>{escape(text)}</p>')
    i += 1

doc.core_properties.title = '照片圣诞树功能说明'
doc.core_properties.subject = '本地体验版功能、隐私与验收说明'
doc.core_properties.author = ''
doc.core_properties.last_modified_by = ''
target = output / '照片圣诞树功能说明.docx'
doc.save(target)
html_path = root / 'frontend' / 'public' / 'features.html'
html_path.write_text('''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>照片圣诞树功能说明</title><link rel="icon" href="data:,"><style>
*{box-sizing:border-box}body{margin:0;background:#e8e9e3;color:#283d30;font:15px/1.9 -apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif}main{max-width:880px;margin:28px auto;padding:32px 44px;background:#fffef9;border:1px solid #dce0d3;border-radius:10px}h1{font-size:26px;margin:5px 0 22px}h2{font-size:19px;margin:28px 0 12px}p{margin:10px 0}table{width:100%;border-collapse:collapse;margin:16px 0;line-height:1.8}td,th{border:1px solid #dce0d3;padding:10px 12px;vertical-align:top;text-align:left}th{background:#f0f2e9}td:first-child{width:120px}nav{margin-bottom:25px}a{color:#345d43} @media(max-width:600px){main{margin:0;padding:22px 18px;border:0;border-radius:0}table{font-size:13px}td,th{padding:8px}td:first-child{width:76px}}@media print{body{background:white}main{margin:0;padding:0;border:0}nav{display:none}tr{break-inside:avoid}h2{break-after:avoid}}
</style></head><body><main><nav><a href="/demo.html">返回本地预览</a></nav>''' + '\n'.join(html) + '</main></body></html>', encoding='utf-8')

print(target)
print(html_path)
