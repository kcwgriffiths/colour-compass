#!/usr/bin/env python3
"""Regenerate data/reports.js from the six reports/*.txt files.

Run this after editing any report text file:
    python3 scripts/build_reports.py
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = ["red", "yellow", "blue", "red-yellow", "red-blue", "yellow-blue"]

reports = {}
for key in KEYS:
    path = os.path.join(ROOT, "reports", f"{key}.txt")
    with open(path, "r", encoding="utf-8") as f:
        reports[key] = f.read()

out_path = os.path.join(ROOT, "data", "reports.js")
with open(out_path, "w", encoding="utf-8") as f:
    f.write("// Generated from /reports/*.txt — run scripts/build_reports.py after editing those files.\n")
    f.write("export const REPORTS = ")
    f.write(json.dumps(reports, indent=2))
    f.write(";\n")

print(f"Wrote {out_path}")
