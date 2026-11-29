"""Build data/the_indicators.json from scripts/catalog_raw.txt.
Source: THE Sustainability Impact Ratings Methodology 2026 v2 (Times Higher Education, Aug 2025).
'area' = one of THE's four broad areas (research / stewardship / outreach / teaching). The methodology PDF
does not tag each metric, so the default area per metric group below is SDG Move's classification; edit freely."""
import json
Q = set("1.2.1 2.2.2 2.4.1 3.2.1 4.2.1 4.4.1 5.2.1 5.4.1 5.5.1 6.2.2 7.3.1 7.5.1 8.3.1 8.4.1 8.5.1 9.2.1 9.3.1 9.4.1 10.2.1 10.3.1 10.4.1 10.5.1 11.3.1 12.3.2 13.2.2 16.4.1".split())
TEACHING = set("2.4 3.2 4.2 5.5 8.4 16.4 17.4".split())
OUTREACH = set("1.4 2.5 3.3a 4.3 6.5 7.4 11.2 13.3 14.2 14.3 14.5 15.2 15.3 16.3 17.2 17.3".split())
RESEARCH_EXTRA = set("9.2 9.3 9.4".split())
OUTREACH_CODES = set("3.3.1 3.3.2 3.3.3".split())
def area(code, metric):
    if metric.split('.')[1] == '1': return 'research'
    if metric in RESEARCH_EXTRA: return 'research'
    if metric in TEACHING: return 'teaching'
    if code in OUTREACH_CODES or metric in OUTREACH: return 'outreach'
    return 'stewardship'
SDG_NAMES = {1:"No Poverty",2:"Zero Hunger",3:"Good Health and Well-being",4:"Quality Education",5:"Gender Equality",6:"Clean Water and Sanitation",7:"Affordable and Clean Energy",8:"Decent Work and Economic Growth",9:"Industry, Innovation and Infrastructure",10:"Reduced Inequalities",11:"Sustainable Cities and Communities",12:"Responsible Consumption and Production",13:"Climate Action",14:"Life Below Water",15:"Life on Land",16:"Peace, Justice and Strong Institutions",17:"Partnerships for the Goals"}
rows=[]; parents={}
for line in open("scripts/catalog_raw.txt",encoding="utf-8"):
    if not line.strip(): continue
    code,title=line.strip().split("|",1)
    parts=code.split(".")
    if len(parts)==2: parents[code]=title; continue
    p=".".join(parts[:2])
    rows.append({"code":code,"sdg":int(parts[0]),"metric":p,"metric_title":parents[p],"title":title,
                 "type":"quantitative" if code in Q else "evidence","area":area(code,p)})
have={r["metric"] for r in rows}
for code,title in parents.items():
    if code not in have:
        rows.append({"code":code,"sdg":int(code.split(".")[0]),"metric":code,"metric_title":title,
                     "title":title+" (bibliometric, from Scopus/SciVal)","type":"research","area":"research"})
rows.sort(key=lambda r:[int(x) for x in r["code"].split(".")])
json.dump({"source":"THE Sustainability Impact Ratings Methodology 2026 v2","sdg_names":SDG_NAMES,"indicators":rows},
          open("data/the_indicators.json","w",encoding="utf-8"),ensure_ascii=False,indent=1)
from collections import Counter
print(len(rows), Counter(r["area"] for r in rows))
