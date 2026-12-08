"""Build the one-page Enrolment Registration PDF for the Advanced Certificate in
AI Security and Governance Management (January 2027 intake).

    python3 build_enrolment.py           # writes "Enrolment Registration.pdf" here

Rebuilt on 8 Dec 2026 from the first (script-less) version's layout. Header
image: the site's public/images/programmes/ai-security-governance.webp.
Class format (owner, 8 Dec 2026): live instructor-led online, 3 evenings a
week, 7pm to 10pm SGT, highly hands-on. The course code replaces the old SWDA
course permission ref.; keep both in step with build_brochure.py.
"""
from io import BytesIO
from pathlib import Path
import qrcode
from PIL import Image
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab import rl_config
rl_config.useA85 = False

here = Path(__file__).resolve().parent
repo = here.parent.parent
out = here / "Enrolment Registration.pdf"
w, h = A4
NAVY = "#081C38"
INK = "#142E4A"
TEAL = "#006A80"
CYAN = "#21E8F7"
MUTED = "#40546A"
PAPER = "#F1F8FB"
PALE = "#C5E3EF"
PEI = "Tertiary Infotech Academy"
TITLE = "Advanced Certificate in AI Security and Governance Management"
CODE = "Course Code: TGS-2026065022"
URL = "https://www.tertiaryinfotech.edu.sg/courses/advanced-certificate-in-ai-security-and-governance-management.html#register"
ERF = "https://www.tpgateway.gov.sg/resources/information-for-private-education-institutions-(peis)/enhanced-registration-framework-(erf)/where-can-i-get-more-information"
KEYWORDS = "AI Security, AI Governance, AI Cyber Security, AI Security Management, enrolment, live online AI governance course"
STATUS = "Tertiary Infotech Academy  •  PEI registration 201200696W  •  19 Nov 2025 to 18 Nov 2027"
RENEWAL = "Offer availability after 18 Nov 2027 is subject to renewal of the Academy’s PEI registration."
STEPS = [
    ("Admissions reviews your application",
     ["The Academy confirms your eligibility, intake dates, class days and promotional offer."]),
    ("Review Form 12 and your student contract",
     ["Acknowledge the Advisory Note and sign the completed contract before paying."]),
    ("Pay the Academy’s invoices in two instalments",
     ["Pay S$545 before class and S$545 two months after the first class (T+2). The signed contract will state the",
      "exact dates."]),
]
fonts = Path("/System/Library/Fonts/Supplemental")
pdfmetrics.registerFont(TTFont("ArialCopy", fonts / "Arial.ttf"))
pdfmetrics.registerFont(TTFont("ArialStrong", fonts / "Arial Bold.ttf"))
B, R = "ArialStrong", "ArialCopy"


def fits(text, font, size, width):
    used = pdfmetrics.stringWidth(text, font, size)
    assert used <= width, f"{text!r} is {used:.0f}pt wide, {width:.0f}pt available"


def text(c, x, y, s, font, size, colour, width=None):
    if width:
        fits(s, font, size, width)
    c.setFillColor(HexColor(colour))
    c.setFont(font, size)
    c.drawString(x, y, s)


def panel(c, x, y, pw, ph, r, colour):
    c.setFillColor(HexColor(colour))
    c.roundRect(x, y, pw, ph, r, stroke=0, fill=1)


# Header image: the site's programme image, scaled to 624px high and cropped
# at the same place as the first version.
hero = Image.open(repo / "public/images/programmes/ai-security-governance.webp").convert("RGB")
hero = hero.resize((round(hero.width * 624 / hero.height), 624), Image.LANCZOS).crop((147, 0, 147 + 691, 624))
hero_jpeg = BytesIO()
hero.save(hero_jpeg, "JPEG", quality=88)  # embedded as JPEG: keeps the PDF small
hero_jpeg.seek(0)
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=4)
qr.add_data(URL)
qr.make(fit=True)
qr_image = qr.make_image(fill_color=NAVY, back_color="white").convert("RGB")

c = Canvas(str(out), pagesize=A4)
c.setTitle(TITLE + " Enrolment Registration")
c.setSubject("AI security and AI governance course enrolment: live instructor-led online, 3 evenings a week, 7pm to 10pm SGT")
c.setKeywords(KEYWORDS)
c.setAuthor(PEI)

# Header band: image on the right, navy text panel on the left.
band = 634
c.setFillColor(HexColor(NAVY))
c.rect(0, band, w, h - band, stroke=0, fill=1)
c.drawImage(ImageReader(hero_jpeg), 365, band, w - 365, h - band)
c.rect(0, band, 368, h - band, stroke=0, fill=1)
head = 368 - 32 - 8
text(c, 32, 806, PEI.upper(), B, 10.5, CYAN)
text(c, 32, 771, "Enrolment registration", B, 27, "#FFFFFF", head)
text(c, 32, 737, "Advanced Certificate in AI Security and", B, 16, "#FFFFFF", head)
text(c, 32, 717, "Governance Management", B, 16, "#FFFFFF", head)
text(c, 32, 685, "January 2027 intake  •  Live online, instructor-led", R, 11, PALE, head)
text(c, 32, 669, "3 evenings a week, 7pm to 10pm SGT  •  Hands-on", R, 11, PALE, head)
text(c, 32, 649, CODE, B, 9.1, PALE, head)

# Registration card with button and QR code.
panel(c, 32, 450, w - 64, 160, 11, PAPER)
text(c, 48, 581, "Open the course registration form", B, 17, NAVY)
text(c, 48, 550.5, "Enter your name and email to enquire about the full certificate.", R, 11.5, MUTED, 360)
text(c, 48, 535.2, "You can add a phone number or a message.", R, 11.5, MUTED, 360)
panel(c, 48, 474, 224, 34, 8, CYAN)
label = "Register your interest"
c.setFillColor(HexColor(NAVY))
c.setFont(B, 11)
c.drawCentredString(160, 486, label)
c.linkURL(URL, (48, 474, 272, 508), relative=0)
c.drawImage(ImageReader(qr_image), 420.2756, 463, 126, 126)
c.linkURL(URL, (420.2756, 463, 546.2756, 589), relative=0)

# Steps.
text(c, 32, 418, "From application to first class", B, 16, NAVY)
top = 396
for i, (title, lines) in enumerate(STEPS):
    y = top - 64 * i
    panel(c, 32, y - 27, 27, 27, 6, NAVY)
    c.setFillColor(HexColor(CYAN))
    c.setFont(B, 11)
    c.drawCentredString(45.5, y - 18, str(i + 1))
    text(c, 72, y - 10, title, B, 11.4, INK, w - 72 - 32)
    for j, line in enumerate(lines):
        text(c, 72, y - 27.3 - 13.7 * j, line, R, 10.3, MUTED, w - 72 - 32)
    if i == 1:
        c.linkURL(ERF, (72, y - 21, 339, y - 6), relative=0)

# Fees.
panel(c, 32, 102, w - 64, 87, 9, PAPER)
text(c, 48, 172, "PROMOTIONAL FEE", B, 8.8, TEAL)
text(c, 48, 150, "S$1,090 including GST", B, 18, TEAL)
text(c, 48, 136, "S$1,000 before GST", B, 10.2, INK)
text(c, 48, 120, "Promotion 1 Jan 2027 to 31 Dec 2027", R, 9.8, MUTED)
text(c, 310, 172, "ORIGINAL COURSE FEE", B, 8.8, MUTED)
text(c, 310, 150, "S$5,886 including GST", B, 16, INK)
text(c, 310, 136, "S$5,400 before GST", B, 10.2, INK)

# Contact and footer.
text(c, 32, 69, "enquiry@tertiaryinfotech.com  •  +65 6100 0613", B, 10, TEAL)
c.linkURL("mailto:enquiry@tertiaryinfotech.com", (32, 65, 200, 81), relative=0)
c.setFillColor(HexColor(NAVY))
c.rect(0, 0, w, 45, stroke=0, fill=1)
text(c, 32, 26, STATUS, R, 8.35, "#FFFFFF", w - 64)
text(c, 32, 13, RENEWAL, R, 7.8, PALE, w - 64)
c.showPage()
c.save()
print(f"wrote {out} ({out.stat().st_size:,} bytes)")
