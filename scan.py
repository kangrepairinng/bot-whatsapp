import sys
import cv2
from pyzbar.pyzbar import decode

img = cv2.imread(sys.argv[1])

if img is None:
    print("ERROR")
    exit()

gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
barcodes = decode(gray)

imeis = []

for barcode in barcodes:
    data = barcode.data.decode("utf-8")
    if data.isdigit() and len(data) in [15]:
        imeis.append(data)

if imeis:
    print(",".join(imeis))
else:
    print("NOT_FOUND")
