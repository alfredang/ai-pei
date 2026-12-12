#!/usr/bin/env python3
"""Check that a PEI-Student Contract page's signature block follows v4.1 exactly (unchanged from v4.0).

Usage: check_signature_block.py <URL or saved .html file>
Exit 0 when the block has only the template's lines, 1 otherwise.
"""
import html
import re
import sys
import urllib.request

# Template lines, in order. Values (names, dates) may follow a label on the same
# or the next line; nothing else may appear.
TEMPLATE = [
    "The parties hereby acknowledge and agree to the terms stated in this Contract.",
    "SIGNED by the PEI",
    "Authorised Signatory of the PEI",
    "Name:",
    "Date:",
    "SIGNED by the Contracting Party",
    "Name of Contracting Party:",
    "Date:",
]
FORBIDDEN = [r"designation", r"signed electronically", r"name of student"]


def text_of(src: str) -> str:
    if re.match(r"https?://", src):
        with urllib.request.urlopen(src, timeout=60) as r:
            raw = r.read().decode("utf-8", "replace")
    else:
        raw = open(src, encoding="utf-8").read()
    raw = re.sub(r"<(script|style)\b.*?</\1>", "", raw, flags=re.S | re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", raw))
    return "\n".join(l.strip() for l in t.splitlines() if l.strip())


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    t = text_of(sys.argv[1])
    start = t.find(TEMPLATE[0])
    end = t.find("Regulation 25(5)(b)", start)
    if start < 0 or end < 0:
        print("FAIL: signature page not found (is this a contract page?)")
        return 1
    lines = t[start:end].splitlines()
    problems = []
    for pat in FORBIDDEN:
        for l in lines:
            if re.search(pat, l, re.I):
                problems.append(f"line not in v4.1: {l!r}")
    # Walk the template; a non-template line is allowed only as the value right after a label.
    i, prev_label = 0, None
    for l in lines:
        if i < len(TEMPLATE) and l.startswith(TEMPLATE[i]):
            prev_label = TEMPLATE[i] if TEMPLATE[i].endswith(":") and l == TEMPLATE[i] else None
            i += 1
        elif prev_label:
            prev_label = None  # the value of the preceding label
        elif l.startswith("Standard PEI-Student Contract"):
            continue  # page header
        else:
            problems.append(f"extra line: {l!r}")
    if i < len(TEMPLATE):
        problems.append(f"missing or out of order: {TEMPLATE[i]!r}")
    if problems:
        print("FAIL\n" + "\n".join(sorted(set(problems))))
        return 1
    print("OK: signature block matches PEI-Student Contract v4.1")
    return 0


if __name__ == "__main__":
    sys.exit(main())
