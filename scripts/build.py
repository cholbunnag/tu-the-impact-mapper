"""Build apps-script/Code.gs (embeds indicator catalogue + unit list) and docs/indicators.json."""
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cat = json.load(open(os.path.join(root, "data/the_indicators.json"), encoding="utf-8"))
units = [dict(zip(["name", "type"], l.rstrip("\n").split("\t"))) for l in open(os.path.join(root, "data/units.tsv"), encoding="utf-8") if l.strip()]
tpl = open(os.path.join(root, "apps-script/Code.template.gs"), encoding="utf-8").read()
out = (tpl.replace("/*__INDICATORS__*/[]", json.dumps(cat["indicators"], ensure_ascii=False))
          .replace("/*__UNITS__*/[]", json.dumps(units, ensure_ascii=False))
          .replace("/*__SDG_NAMES__*/{}", json.dumps(cat["sdg_names"], ensure_ascii=False)))
out = out.replace(" * ไฟล์นี้สร้างจาก Code.template.gs", " * ไฟล์นี้สร้างจาก Code.template.gs")
open(os.path.join(root, "apps-script/Code.gs"), "w", encoding="utf-8").write(out)
print("Code.gs", len(out), "chars;", len(cat["indicators"]), "indicators;", len(units), "units")
