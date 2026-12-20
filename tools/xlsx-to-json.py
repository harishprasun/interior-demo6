"""Optional: refresh data/tenants.json (fallback for very old browsers) from data/tenants.xlsx.
Usage: pip install openpyxl ; python tools/xlsx-to-json.py"""
import json, os
from openpyxl import load_workbook
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ws = load_workbook(os.path.join(root, "data/tenants.xlsx"), read_only=True)["Customers"]
rows = list(ws.iter_rows(values_only=True)); head = [str(h or "").strip() for h in rows[0]]
out = [{h: ("" if v is None else str(v)) for h, v in zip(head, r) if h} for r in rows[1:] if any(v not in (None, "") for v in r)]
json.dump(out, open(os.path.join(root, "data/tenants.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(len(out), "customers written")
