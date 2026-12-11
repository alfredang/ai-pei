"""Build the Marketing Brochure PDF for the Advanced Certificate in AI Security
and Governance Management (January 2027 intake).

    python3 build_brochure.py            # writes "Marketing Brochure.pdf" here
    cp "Marketing Brochure.pdf" ../../public/brochures/ai-security-and-governance-january-2027.pdf

Inputs: "Marketing Flyer.png" (page 1 artwork, in this folder) and the site's
image public/images/programmes/ai-security-governance.webp (page 2).
Page 1's delivery strip is baked into the flyer artwork, so it is repainted
here (see repaint_strip). Class format (owner, 8 Dec 2026): live
instructor-led online, 3 evenings a week, 7pm to 10pm SGT, highly hands-on.
"""
from io import BytesIO
from pathlib import Path
import qrcode
from PIL import Image, ImageDraw, ImageFont, ImageOps
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfgen.canvas import Canvas
from reportlab import rl_config
rl_config.useA85 = False

here = Path(__file__).resolve().parent
repo = here.parent.parent
out = here / "Marketing Brochure.pdf"
flyer = Image.open(here / "Marketing Flyer.png").convert("RGB")
hero = Image.open(repo / "public/images/programmes/ai-security-governance.webp").convert("RGB")
w, h = A4
NAVY = "#081C38"
INK = "#142E4A"
TEAL = "#006A80"
CYAN = "#21E8F7"
MUTED = "#40546A"
PAPER = "#F1F8FB"
PEI = "Tertiary Infotech Academy"
STATUS = "Tertiary Infotech Academy  •  PEI registration 201200696W  •  19 Nov 2025 to 18 Nov 2027"
RENEWAL = "Offer availability after 18 Nov 2027 is subject to renewal of the Academy’s PEI registration."
TITLE = "Advanced Certificate in AI Security and Governance Management"
CODE = "Course Code: TGS-2026065022"
URL = "https://www.tertiaryinfotech.edu.sg/courses/advanced-certificate-in-ai-security-and-governance-management.html#register"
KEYWORDS = "AI Security, AI Governance, AI Cyber Security, AI Security Management, AI security course Singapore, live online AI governance course"
MODS = [
    ("AI Governance, Policy and Program Leadership", "Develop AI security policies, set governance responsibilities and plan incident response."),
    ("Managing AI Risks, Threats and Supply Chains", "Assess AI risks and vulnerabilities, decide how to treat them and evaluate suppliers."),
    ("AI Security Architecture, Controls and Monitoring", "Design security controls for AI systems and plan how to monitor them throughout the AI life cycle."),
]
fonts = Path("/System/Library/Fonts/Supplemental")
pdfmetrics.registerFont(TTFont("ArialCopy", fonts / "Arial.ttf"))
pdfmetrics.registerFont(TTFont("ArialStrong", fonts / "Arial Bold.ttf"))


def fits(text, font, size, width):
    used = pdfmetrics.stringWidth(text, font, size)
    assert used <= width, f"{text!r} is {used:.0f}pt wide, {width:.0f}pt available"


def repaint_instalments(img):
    """Replace "S$545 two months after the first class" in the flyer artwork with "S$545 after Module 1".

    Owner, 11 Dec 2026. "S$545" stays; the words after it sit on a near-white ground.
    """
    img = img.copy()
    scale = img.width / 1654
    x0, y0, x1, y1 = (round(v * scale) for v in (1068, 1974, 1580, 2022))
    ground = img.getpixel((x1 + 8, (y0 + y1) // 2))
    draw = ImageDraw.Draw(img)
    draw.rectangle((x0, y0, x1, y1), fill=ground)
    face = ImageFont.truetype("/System/Library/Fonts/Avenir Next.ttc", round(34.5 * scale), index=5)  # Medium
    draw.text((x0 + round(4 * scale), round(2008 * scale)), "after Module 1", font=face, fill="#101318", anchor="ls")
    return img


def repaint_strip(img):
    """Replace "100% LIVE ONLINE • PART-TIME • 117 HOURS" in the flyer artwork.

    The strip sits on flat navy from x=0 to about x=900 (artwork pixels), with
    the waterfront lights to the right; text caps run from y=630 to y=654.
    """
    img = img.copy()
    px = img.load()
    top, bottom, solid, fade = 622, 663, 945, 1000
    for y in range(top, bottom):
        navy = px[30, y]
        for x in range(40, fade):
            a = 1.0 if x < solid else (fade - x) / (fade - solid)
            r, g, b = px[x, y]
            px[x, y] = tuple(round(n * a + o * (1 - a)) for n, o in zip(navy, (r, g, b)))
    draw = ImageDraw.Draw(img)
    face = ImageFont.truetype("/System/Library/Fonts/Avenir Next.ttc", 32, index=2)  # Demi Bold
    parts = ["LIVE INSTRUCTOR-LED", "HANDS-ON", "117 HOURS"]
    gap, dot = 20, 15
    x, baseline = 80, 654
    for i, part in enumerate(parts):
        if i:
            x += gap
            draw.ellipse((x, 635, x + dot, 650), fill=(33, 222, 234))
            x += dot + gap
        draw.text((x, baseline), part, font=face, fill=(255, 255, 255), anchor="ls")
        x += draw.textlength(part, font=face)
    assert x <= solid - 8, f"strip text ends at x={x:.0f}, past the navy area"
    return img


def box(c, x, y, bw, bh, fill, radius=0):
    c.setFillColor(HexColor(fill))
    if radius:
        c.roundRect(x, y, bw, bh, radius, fill=1, stroke=0)
    else:
        c.rect(x, y, bw, bh, fill=1, stroke=0)


def label(c, t, x, y, size=11, color=INK, bold=False, center=False):
    c.setFillColor(HexColor(color))
    c.setFont("ArialStrong" if bold else "ArialCopy", size)
    (c.drawCentredString if center else c.drawString)(x, y, t)


def flow(c, t, x, top, bw, size=11, color=INK, bold=False, leading=None):
    item = Paragraph(t, ParagraphStyle("row", fontName="ArialStrong" if bold else "ArialCopy", fontSize=size, leading=leading or size*1.33, textColor=HexColor(color)))
    _, bh = item.wrap(bw, h)
    item.drawOn(c, x, top - bh)
    return top - bh


def picture(c, img, x, y, bw, bh, crop=False):
    if crop:
        img = ImageOps.fit(img, (round(bw*3), round(bh*3)), Image.Resampling.LANCZOS, centering=(0.60, 0.43))
    data = BytesIO()
    img.save(data, "JPEG", quality=96, subsampling=0, optimize=True)
    data.seek(0)
    c.drawImage(ImageReader(data), x, y, bw, bh)


def footer(c, number=None):
    box(c, 0, 0, w, 45, NAVY)
    label(c, STATUS, 32, 26, 8.35, "#FFFFFF")
    label(c, RENEWAL, 32, 13, 7.8, "#C5E3EF")
    if number:
        label(c, number, w-42, 19, 8.8, CYAN, True)


def button(c, x, y, bw, text, link=URL):
    box(c, x, y, bw, 34, CYAN, 8)
    label(c, text, x+bw/2, y+12, 11, NAVY, True, True)
    c.linkURL(link, (x, y, x+bw, y+34), relative=0)


qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=4)
qr.add_data(URL)
qr.make(fit=True)
qr_image = qr.make_image(fill_color=NAVY, back_color="white").convert("RGB")


def draw_qr(c, x, y, size):
    c.drawImage(ImageReader(qr_image), x, y, size, size)
    c.linkURL(URL, (x, y, x+size, y+size), relative=0)


def flyer_page(c):
    # Embedded at 1055 x 1491 (about 180 dpi on A4), as in the earlier brochures.
    picture(c, repaint_instalments(repaint_strip(flyer)).resize((1055, 1491), Image.Resampling.LANCZOS), 0, 0, w, h)
    box(c, 0, 538, w, 47, "#FFFFFF")
    headline = "3 EVENINGS A WEEK  /  7–10PM SGT"
    fits(headline, "ArialStrong", 19.5, 395 - 25)
    label(c, headline, 25, 555, 19.5, NAVY, True)
    detail = "Part-time  ·  3 modules over approx. 3.5 months  ·  Permitted course  ·  (MC) " + TITLE + " (E-Learning)"
    fits(detail, "ArialCopy", 7.4, w - 50)
    label(c, detail, 25, 542, 7.4, MUTED)
    label(c, CODE, 407, 556, 8.15, TEAL, True)
    box(c, 0, 0, w, 22.3, NAVY)
    label(c, STATUS, w/2, 15.1, 6.6, "#FFFFFF", False, True)
    label(c, CODE + "  ·  Developed and awarded by Tertiary Infotech Academy, Singapore", w/2, 8.1, 6.3, "#E0F4FC", False, True)
    label(c, RENEWAL, w/2, 1.8, 5.7, "#C5E3EF", False, True)
    c.linkURL(URL, (86, 41, 417, 92), relative=0)
    box(c, 430, 29, 75, 71, "#FFFFFF")
    draw_qr(c, 433, 30, 68)
    accessible_copy = [
        PEI, TITLE, "AI security and AI governance course. " + CODE + ".",
        "January 2027 intake. Live instructor-led online classes. Part-time. 117 hours.",
        "3 evenings a week, 7pm to 10pm Singapore time (SGT). Highly hands-on and practical.",
        "3 modules over approximately 3.5 months.", *(m[0] for m in MODS), "Learning outcomes",
        "Lead AI security governance and policy. Assess AI risks and supplier exposure.",
        "Design AI security controls and monitoring.",
        "Original course fee: S$5,886 including GST. S$5,400 before GST.",
        "Promotional course fee: S$1,090 including GST. S$1,000 before GST.",
        "1 Jan 2027 to 31 Dec 2027.",
        "S$545 before the first class. S$545 after Module 1.",
        "Register your interest.",
    ]
    t = c.beginText(28, h-25)
    t.setFont("ArialCopy", 10)
    t.setTextRenderMode(3)
    for line in accessible_copy:
        t.textLine(line)
    c.drawText(t)
    c.showPage()


def brochure_details(c):
    box(c, 0, 644, w, h-644, NAVY)
    picture(c, hero, 323, 644, w-323, h-644, True)
    box(c, 0, 644, 326, h-644, NAVY)
    label(c, "TERTIARY INFOTECH ACADEMY", 32, 804, 10.5, CYAN, True)
    label(c, "Course timeline", 32, 765, 26, "#FFFFFF", True)
    label(c, "and learning outcomes", 32, 736, 25, "#FFFFFF", True)
    bottom = flow(c, "January 2027 intake · Part-time · 117 hours<br/>Live instructor-led online · Highly hands-on<br/>3 evenings a week, 7pm to 10pm (SGT)",
                  32, 722, 284, 10.6, "#DAECF5", False, 14.5)
    assert bottom >= 672, bottom
    flow(c, "Four AI security pillars<br/>LLM Security · AI APIs and MCP · Agentic AI · Vibe Coding", 32, 667, 284, 8.4, CYAN, True, 10)
    label(c, "Three modules over approximately 3.5 months", 32, 613, 16, NAVY, True)
    sessions = "39 live sessions of 3 hours, 3 evenings a week (7pm to 10pm SGT), with one assessment per module."
    fits(sessions, "ArialCopy", 10.8, w - 64)
    label(c, sessions, 32, 592, 10.8, MUTED)
    label(c, CODE, 32, 578, 9.15, TEAL, True)
    for i, (name, description) in enumerate(MODS):
        y = 506-i*77
        box(c, 32, y, w-64, 65, PAPER, 9)
        box(c, 44, y+16, 36, 33, NAVY, 7)
        label(c, str(i+1).zfill(2), 62, y+27, 12, CYAN, True, True)
        label(c, name, 91, y+44, 12, INK, True)
        flow(c, description, 91, y+38, w-230, 10.25, MUTED, False, 13)
        label(c, "39 HOURS", w-111, y+27, 9.2, TEAL, True)
    label(c, "Entry and award requirements", 32, 326, 15, NAVY, True)
    y = flow(c, "Applicants must be at least 21 and have at least C6 in three GCE O-Level subjects or equivalent. Mature applicants may qualify from age 25 with at least four years of work experience.", 32, 310, w-64, 10.4, MUTED)
    y = flow(c, "To earn the Advanced Certificate, pass all three module assessments and attend at least 75% of the course. Every class is hands-on and practical.", 32, y-7, w-64, 10.4, MUTED)
    assert y >= 245, y  # the fee line below sits at 234
    label(c, "Original S$5,886  •  Promotional S$1,090  •  Both including GST", 32, 234, 11, TEAL, True)
    box(c, 32, 70, w-64, 151, NAVY, 12)
    label(c, "Register for the January 2027 intake", 49, 193, 17, "#FFFFFF", True)
    flow(c, "Enter your name and email to enquire about the full certificate. Admissions will confirm your dates, offer and invoicing.",
         49, 178, 322, 10.75, "#D1E4F1")
    button(c, 49, 91, 211, "Open registration form")
    draw_qr(c, w-164, 88, 115)
    footer(c, "02")
    c.showPage()


c = Canvas(str(out), pagesize=A4, pageCompression=1)
c.setTitle(TITLE + " Marketing Brochure")
c.setSubject("AI security and AI governance course: live instructor-led online, 3 evenings a week, 7pm to 10pm SGT")
c.setKeywords(KEYWORDS)
c.setAuthor(PEI)
flyer_page(c)
brochure_details(c)
c.save()
print("wrote", out)
