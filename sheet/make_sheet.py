"""Makes the starting Google Sheet (as .xlsx) from an items CSV. Usage: python3 sheet/make_sheet.py items.csv out.xlsx

Items is the log, with private columns on the right. Website mirrors only the public columns,
and is the only tab that gets published.
"""
import csv
import datetime
import json
import subprocess
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
ROWS = 2000
fields = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", "import {FIELDS} from './site/js/fields.js'; console.log(JSON.stringify(FIELDS))"], cwd=ROOT))
columns = list(fields)
public = [c for c in columns if not fields[c].get("private")]
assert columns[: len(public)] == public, "private columns must come last, or the Website tab would leak them"

wb = Workbook()
ws = wb.active
ws.title = "Items"
head, secret = PatternFill("solid", fgColor="F3E7BC"), PatternFill("solid", fgColor="F4CCCC")
wide = {"official_name": 44, "nickname": 22, "event": 38, "notes": 40, "listing_url": 34, "image_url": 34, "id": 26, "tags": 24}


def fmt(c):
    return {"date": "yyyy-mm-dd", "number": "General"}.get(fields[c]["kind"], "@")


for i, c in enumerate(columns, 1):
    cell = ws.cell(1, i, c)
    cell.font = Font(bold=True)
    cell.fill = secret if fields[c].get("private") else head
    ws.column_dimensions[L(i)].width = wide.get(c, 15)
    options = fields[c].get("options")
    if options:
        dv = DataValidation(type="list", formula1='"' + ",".join(options) + '"', allow_blank=True, showErrorMessage=False)
        ws.add_data_validation(dv)
        dv.add(f"{L(i)}2:{L(i)}{ROWS}")

items = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
for r in range(2, ROWS + 1):
    it = items[r - 2] if r - 2 < len(items) else {}
    for i, c in enumerate(columns, 1):
        cell = ws.cell(r, i)
        cell.number_format = fmt(c)
        v = it.get(c) or None
        if v and fields[c]["kind"] == "number" and v.replace(".", "", 1).isdigit():
            v = float(v) if "." in v else int(v)
        elif v and fields[c]["kind"] == "date":
            try:
                v = datetime.date.fromisoformat(v)
            except ValueError:
                pass  # Only a year or a month is known, so it stays as text.
        if v is not None:
            cell.value = v
            if isinstance(v, str):
                cell.data_type = "s"
ws.freeze_panes = "E2"
ws.auto_filter.ref = f"A1:{L(len(columns))}{ROWS}"
have, track = L(columns.index("have") + 1), L(columns.index("tracking") + 1)
area = f"A2:{L(len(columns))}{ROWS}"
ws.conditional_formatting.add(area, FormulaRule(formula=[f'OR(${track}2="ordered",${track}2="paid",${track}2="shipped",${track}2="at forwarder")'], fill=PatternFill("solid", bgColor="FCE5CD")))
ws.conditional_formatting.add(area, FormulaRule(formula=[f'${have}2="no"'], font=Font(color="888888")))

web = wb.create_sheet("Website")
# Google keeps its own formulas in Excel files in this wrapped form, and restores them when the file is converted.
web["A1"] = f'=IFERROR(__xludf.DUMMYFUNCTION("ARRAYFORMULA(Items!A1:{L(len(public))}{ROWS})"),"id")'
for i, c in enumerate(public, 1):
    for r in range(1, ROWS + 1):
        web.cell(r, i).number_format = "yyyy-mm-dd" if fields[c]["kind"] == "date" else "General"

help_tab = wb.create_sheet("Read me")
for line in [
    "This Sheet is the log. The website copies it a few times a day.",
    "Items: one row per thing. Every cell is optional. Pink columns are private and never reach the website.",
    "Website: a copy of the public columns, made by a formula. Do not type in it. This is the only tab to publish.",
    "To add something fast, paste its shop link into listing_url and use the Collection menu, or just wait: the site fills in the name and photo.",
    "To move an item, change collections. Two at once: lego; other. The first one is its main shelf.",
    "have: owned, wishlist, or no (in the catalogue but not mine).",
    "tracking: ordered, paid, shipped, at forwarder, arrived. Anything not arrived shows under On the way.",
]:
    help_tab.append([line])
help_tab.column_dimensions["A"].width = 130
wb.save(sys.argv[2])
print(f"{len(items)} items, {len(public)} public columns, {len(columns) - len(public)} private")
