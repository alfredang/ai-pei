#!/usr/bin/env python3
"""Compare a PEI-Student Contract PDF word by word with SWDA's current template (v4.1, 1 July 2026) and Form 12.

Usage: check_contract_v4.py <contract.pdf> [--all]

Prints every place where the contract's wording differs from the template. Filled-in values
(names, ID, dates, fees, schedule entries) and the template's blanks ("____", "[●]") show up
as differences too: read the list and confirm that each one is a filled blank, never changed
or missing regulator wording. Exits 1 when a structural check fails:
  - a template heading or fixed line is missing,
  - the header "Standard PEI-Student Contract Version 4.1" or "N of M" is missing on a contract page,
  - Form 12 is not on its own sheet after the contract,
  - lines the template does not have and we have added before (designation, e-signature note,
    contract number) are present.
--all prints differences inside the schedules' filled cells as well (default: clauses, notes,
signature page and Form 12 only).
"""
import difflib
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")
TEMPLATE = os.path.join(REF, "pei_student_contract_v4_1_template.txt")  # v4.0 kept for history only
FORM12 = os.path.join(REF, "form12_v2_template.txt")

REQUIRED = [
    "PRIVATE EDUCATION INSTITUTION-STUDENT CONTRACT",
    "(To be used if the Student is 18 and above years of age)",
    "(To be used if the Student is under 18 years of age)",
    "Please delete as appropriate by striking through",
    "1. DEFINITIONS", "2. COURSE INFORMATION AND FEES", "3. TERMINATION AND REFUND POLICY",
    "4. ADDITIONAL INFORMATION", "SCHEDULE A", "SCHEDULE B", "SCHEDULE C", "SCHEDULE D", "SCHEDULE E",
    "The parties hereby acknowledge and agree to the terms stated in this Contract.",
    "SIGNED by the PEI", "Authorised Signatory of the PEI", "SIGNED by the Contracting Party",
    "Name of Contracting Party:",
    "FORM 12", "ADVISORY NOTE TO STUDENTS", "Please delete whichever is inapplicable",
    "(name of student/parent/guardian)", "(NRIC/passport no.)", "(name of PEI)",
]
FORBIDDEN = [r"\bDesignation\b", r"Signed electronically", r"Contract no\.", r"Name of Student:",
             # v4.0-era and older wording that v4.1 (1 July 2026) replaced
             r"\bSSG\b", r"SkillsFuture Singapore Agency", r"Version 4\.0", r"Seven \(7\) working days commencing"]

# Sections compared word by word (start marker, end marker), template vs contract.
SECTIONS = [
    ("Clauses 1-4", "DEFINITIONS", "SCHEDULE A"),
    ("Schedule B notes", "Each instalment amount", "SCHEDULE C"),
    ("Schedule D/E headings", "SCHEDULE D", "Section 3.1(a)"),
    ("Signature page", "The parties hereby", "FORM 12"),
]
SCHEDULE_SECTIONS = [("Schedule A", "SCHEDULE A", "SCHEDULE B"), ("Schedule C", "SCHEDULE C", "SCHEDULE D")]


def words(text: str) -> list[str]:
    for a, b in [("’", "'"), ("ʼ", "'"), ("“", '"'), ("”", '"'), ("–", "-"), ("—", "-"), ("­", "")]:
        text = text.replace(a, b)
    text = re.sub(r"Standard PEI-Student Contract Version 4\.\d|\bPage \d+ of \d+\b|\b\d+ of \d+\b(?!\))", " ", text)
    text = re.sub(r"-\s*\n\s*", "-", text)
    text = re.sub(r"_{2,}|\[●\]|●", " ", text)
    return re.findall(r"[A-Za-z0-9'\"()\[\]%.,;:/&*-]+", text)


def segment(w: list[str], start: str, end: str) -> list[str]:
    s = " ".join(w)
    a = s.find(start)
    if a < 0:
        return []
    b = s.find(end, a + len(start))
    return s[a: b if b > 0 else None].split()


def diff(name: str, a: list[str], b: list[str]) -> int:
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    n = 0
    print(f"== {name}: template {len(a)} words, contract {len(b)} words, similarity {sm.ratio():.3f}")
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            continue
        n += 1
        print(f"  {op:7} template: {' '.join(a[i1:i2])[:150]!r}\n          contract: {' '.join(b[j1:j2])[:150]!r}")
    return n


def main() -> int:
    args = [x for x in sys.argv[1:] if not x.startswith("--")]
    if len(args) != 1:
        print(__doc__)
        return 2
    pdf = args[0]
    raw = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    pages = [p for p in raw.split("\f") if p.strip()]
    flat = re.sub(r"\s+", " ", raw)
    problems = []

    for r in REQUIRED:
        if re.sub(r"\s+", " ", r) not in flat:
            problems.append(f"missing template line: {r!r}")
    for pat in FORBIDDEN:
        if re.search(pat, raw):
            problems.append(f"line not in the template: /{pat}/")

    form12_at = next((i for i, p in enumerate(pages) if "ADVISORY NOTE TO STUDENTS" in p), None)
    if form12_at is None or form12_at != len(pages) - 1:
        problems.append("Form 12 is not the last sheet")
    contract_pages = pages[:form12_at] if form12_at is not None else pages
    if form12_at is not None and "PRIVATE EDUCATION INSTITUTION-STUDENT CONTRACT" in pages[form12_at]:
        problems.append("Form 12 shares a sheet with the contract")
    total = len(contract_pages)
    for i, p in enumerate(contract_pages, 1):
        if "Standard PEI-Student Contract Version 4.1" not in p:
            problems.append(f"contract page {i}: header missing")
        if not re.search(rf"\b{i} of {total}\b", p):
            problems.append(f"contract page {i}: '{i} of {total}' missing")

    tpl = words(open(TEMPLATE, encoding="utf-8").read())
    ours = words(raw)
    for name, a, b in SECTIONS + (SCHEDULE_SECTIONS if "--all" in sys.argv else []):
        diff(name, segment(tpl, a, b), segment(ours, a, b))
    f12_tpl = words(open(FORM12, encoding="utf-8").read())
    diff("Form 12 (OCR of the regulator's scan: expect small OCR noise)", segment(f12_tpl, "This note is for", "This portion below"), segment(ours, "This note is for", "This portion below"))

    if problems:
        print("\nFAIL\n" + "\n".join(problems))
        return 1
    print(f"\nOK: structure matches v4.1 ({total} contract pages + Form 12). Review the word differences above.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
