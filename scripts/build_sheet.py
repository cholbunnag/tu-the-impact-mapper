import json, re, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gs=open(os.path.join(root,'apps-script/Code.template.gs'),encoding='utf-8').read()
def arr(name):
    m=re.search(r"var "+name+r" = \[([\s\S]*?)\];",gs); return json.loads('['+m.group(1).replace("'",'"')+']')
A=arr('ACTIVITY_HEADERS'); L=arr('LONG_HEADERS')
cat=json.load(open(os.path.join(root,'data/the_indicators.json'),encoding='utf-8'))
units=[l.rstrip('\n').split('\t') for l in open(os.path.join(root,'data/units.tsv'),encoding='utf-8') if l.strip()]
H=Font(bold=True,color='FFFFFF'); F=PatternFill('solid',fgColor='1F3864'); W=Alignment(wrap_text=True,vertical='top')
wb=Workbook(); ws=wb.active; ws.title='README'
readme=[
 'ฐานข้อมูลกิจกรรม มธ. × ตัวชี้วัด THE Sustainability Impact Ratings',
 'บันทึกผ่านเว็บแอป TU × THE Impact Mapper (GitHub: cholbunnag/tu-the-impact-mapper) — ข้อมูลทุกแถวผ่านการตรวจทานและอนุมัติโดยผู้บันทึกแล้ว',
 '',
 'แท็บ Activities — 1 แถว = 1 กิจกรรม (หน่วยงาน/SDG/ตัวชี้วัดหลายค่าคั่นด้วย ;) ใช้ตัวกรองบนหัวตารางเพื่อจัดเรียง',
 'แท็บ Mapping_Long — 1 แถว = 1 หน่วยงาน × 1 ตัวชี้วัด ใช้จัดเรียง/กรองตามหน่วยงาน SDG หรือตัวชี้วัดได้ตรง ๆ (Data → Create a filter view เพื่อไม่กระทบผู้อื่น)',
 'แท็บ Summary — นับจำนวนกิจกรรมไม่ซ้ำตาม SDG หน่วยงาน และตัวชี้วัด (สร้างเมื่อรันฟังก์ชัน setup ใน Apps Script)',
 'แท็บ Indicators — รายการตัวชี้วัด THE ที่ AI ใช้ map (แก้ไข/เพิ่มได้ ระบบจะอ่านจากแท็บนี้)',
 'แท็บ Units — รายชื่อส่วนงาน มธ. ที่ใช้เป็นตัวเลือกและให้ AI จับคู่ชื่อ (ควรตรวจทานและเติมให้ครบ)',
 '',
 'แหล่งตัวชี้วัด: THE Impact Rankings Methodology 2025 v1.2 ซึ่ง THE ใช้ต่อใน Sustainability Impact Ratings 2026/2027 — ตรวจเทียบกับคู่มือฉบับล่าสุดก่อนส่งข้อมูลจริง',
 'อย่าเปลี่ยนชื่อแท็บหรือลำดับคอลัมน์ เพราะเว็บแอปเขียนข้อมูลตามตำแหน่งคอลัมน์']
for i,t in enumerate(readme,1): ws.cell(i,1,t)
ws['A1'].font=Font(bold=True,size=14); ws.column_dimensions['A'].width=140
def table(name,headers,rows=(),widths=None,filt=True):
    s=wb.create_sheet(name); s.append(headers)
    for c in s[1]: c.font=H; c.fill=F; c.alignment=W
    for r in rows: s.append(r)
    s.freeze_panes='A2'
    for i,h in enumerate(headers,1): s.column_dimensions[get_column_letter(i)].width=(widths or {}).get(h,18)
    if filt: s.auto_filter.ref=f"A1:{get_column_letter(len(headers))}{max(2,len(rows)+1)}"
    return s
table('Activities',A,filt=False,widths={'ชื่อกิจกรรม':40,'ชื่อกิจกรรม (EN)':32,'หน่วยงานผู้จัด (ทั้งหมด)':34,'ชื่อตัวชี้วัด THE':42,'เหตุผลการ map':50,'สรุปกิจกรรม':50,'ลิงก์ต้นทาง':34,'บันทึกเมื่อ':18})
table('Mapping_Long',L,filt=False,widths={'ชื่อกิจกรรม':40,'หน่วยงาน':32,'ชื่อตัวชี้วัด THE':42,'ลิงก์ต้นทาง':34})
s=wb.create_sheet('Summary'); s['A1']='สรุปจำนวนกิจกรรม — รันฟังก์ชัน setup ใน Apps Script หนึ่งครั้งเพื่อสร้างตารางสรุปอัตโนมัติ'; s['A1'].font=Font(bold=True)
table('Indicators',['รหัสตัวชี้วัด','SDG','Metric','ชื่อ Metric','ชื่อตัวชี้วัด','ประเภท (evidence/quantitative/research)'],
      [[i['code'],i['sdg'],i['metric'],i['metric_title'],i['title'],i['type']] for i in cat['indicators']],widths={'ชื่อ Metric':48,'ชื่อตัวชี้วัด':60,'ประเภท (evidence/quantitative/research)':22})
table('Units',['ชื่อหน่วยงาน','ประเภทหน่วยงาน'],units,widths={'ชื่อหน่วยงาน':60,'ประเภทหน่วยงาน':22})
os.makedirs(os.path.join(root,'dist'),exist_ok=True)
out=os.path.join(root,'dist/TU_THE_Impact_Mapping_DB.xlsx'); wb.save(out); print(out, len(A), len(L))
