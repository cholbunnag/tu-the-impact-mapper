import json
Q = set("1.2.1 2.2.2 2.4.1 3.2.1 4.2.1 4.4.1 5.2.1 5.4.1 5.5.1 6.2.2 7.3.1 7.5.1 8.3.1 8.4.1 8.5.1 9.2.1 9.3.1 9.4.1 10.2.1 10.3.1 10.4.1 10.5.1 11.3.1 12.3.2 13.2.2 16.4.1".split())
SDG_NAMES = {1:"No Poverty",2:"Zero Hunger",3:"Good Health and Well-being",4:"Quality Education",5:"Gender Equality",6:"Clean Water and Sanitation",7:"Affordable and Clean Energy",8:"Decent Work and Economic Growth",9:"Industry, Innovation and Infrastructure",10:"Reduced Inequalities",11:"Sustainable Cities and Communities",12:"Responsible Consumption and Production",13:"Climate Action",14:"Life Below Water",15:"Life on Land",16:"Peace, Justice and Strong Institutions",17:"Partnerships for the Goals"}
rows=[]; parents={}
for line in open("scripts/catalog_raw.txt",encoding="utf-8"):
    code,title=line.strip().split("|",1)
    parts=code.split(".")
    if len(parts)==2: parents[code]=title; continue
    p=".".join(parts[:2])
    t = "quantitative" if code in Q else "evidence"
    rows.append({"code":code,"sdg":int(parts[0]),"metric":p,"metric_title":parents[p],"title":title,"type":t})
# research metrics: one row per SDG (bibliometric, not for activities)
for code,title in parents.items():
    if code.endswith(".1") and code.split(".")[1]=="1":
        rows.append({"code":code,"sdg":int(code.split(".")[0]),"metric":code,"metric_title":title,"title":title+" (bibliometric, from Scopus/SciVal)","type":"research"})
have={r["metric"] for r in rows}
for code,title in parents.items():
    if code not in have:
        rows.append({"code":code,"sdg":int(code.split(".")[0]),"metric":code,"metric_title":title,"title":title+" (one report per SDG: 17.3.1-17.3.17)","type":"evidence"})
rows.sort(key=lambda r:[int(x) for x in r["code"].split(".")])
json.dump({"source":"THE Impact Rankings Methodology 2025 v1.2 (carried into Sustainability Impact Ratings 2026/2027)","sdg_names":SDG_NAMES,"indicators":rows},open("data/the_indicators.json","w",encoding="utf-8"),ensure_ascii=False,indent=1)
print(len(rows), sum(r["type"]=="evidence" for r in rows))
