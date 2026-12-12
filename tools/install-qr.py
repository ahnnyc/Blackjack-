"""Draws the QR code on the install page (install/index.html), which opens that page on a phone.
Prints an inline SVG; paste it between the QR markers in the page if the address ever changes.
Needs: pip install qrcode.   Run:  python3 tools/install-qr.py
"""
import qrcode

URL = "https://ahnnyc.github.io/Blackjack-/install/"
qr = qrcode.QRCode(border=4, error_correction=qrcode.constants.ERROR_CORRECT_M)
qr.add_data(URL)
qr.make(fit=True)
m = qr.get_matrix()
n = len(m)
path = "".join(f"M{x},{y}h1v1h-1z" for y, row in enumerate(m) for x, v in enumerate(row) if v)
print(f'<svg class="qr" viewBox="0 0 {n} {n}" role="img" aria-label="QR code that opens {URL}" shape-rendering="crispEdges">'
      f'<rect width="{n}" height="{n}" fill="#fff"/><path d="{path}" fill="#000"/></svg>')
