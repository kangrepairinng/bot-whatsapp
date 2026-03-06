import sys
import barcode
from barcode.writer import ImageWriter
from PIL import Image, ImageDraw, ImageFont
import os
import random
import string
import traceback

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def generate_ios_barcode(number, filename, m_width=0.35, m_height=12.0):
    code128 = barcode.get_barcode_class('code128')
    options = {
        'module_width': m_width,
        'module_height': m_height,
        'quiet_zone': 1.0,
        'write_text': False,
    }
    filepath = os.path.join(BASE_DIR, f"temp_{number[:5]}")
    my_barcode = code128(number, writer=ImageWriter())
    return my_barcode.save(filepath, options=options)

def create_from_template(imei1, imei2, output_filename="result.png"):
    try:
        template_path = os.path.join(BASE_DIR, "template.png")
        output_path = os.path.join(BASE_DIR, output_filename)
        
        if not os.path.exists(template_path):
            print(f"ERROR: File template tidak ditemukan di -> {template_path}")
            sys.exit(1)

        canvas = Image.open(template_path).convert('RGB')
        draw = ImageDraw.Draw(canvas)
        W, H = canvas.size

        meid = imei1[:14]
        eid = "89049032" + ''.join(random.choices(string.digits, k=24))

        temp_files = []

        # ==========================================================
        # ⚙️ AREA PENGATURAN PRESISI (iOS STANDAR) ⚙️
        # ==========================================================
        # 1. POSISI DAN JARAK
        TITIK_AWAL_CETAK = 280        
        JARAK_ANGKA_KE_BARCODE = 50   
        JARAK_ANTAR_BLOK = 200        
        
        # 2. UKURAN BARCODE Format: (Lebar, Tinggi)
        # Angka kedua (Tinggi) DITURUNKAN agar barcode semakin tipis/gepeng
        UKURAN_BARCODE_EID = (300, 80)   # Sebelumnya 50, sekarang 35 (Sangat tipis)
        UKURAN_BARCODE_IMEI = (380, 105)  # Sebelumnya 110, sekarang 80 (Lebih ramping)
        
        # 3. UKURAN TULISAN (FONT)
        UKURAN_FONT_LABEL_EID = 24       
        UKURAN_FONT_ANGKA = 24           
        # ==========================================================

        try:
            f_val = ImageFont.truetype("segoeui.ttf", UKURAN_FONT_ANGKA)
            f_label_eid = ImageFont.truetype("segoeui.ttf", UKURAN_FONT_LABEL_EID) 
        except:
            try:
                f_val = ImageFont.truetype("arial.ttf", UKURAN_FONT_ANGKA)
                f_label_eid = ImageFont.truetype("arial.ttf", UKURAN_FONT_LABEL_EID)
            except:
                f_val = f_label_eid = ImageFont.load_default()
        
        y_sekarang = TITIK_AWAL_CETAK

        # -----------------------------------------------
        # 1. BLOK EID 
        # -----------------------------------------------
        draw.text(((W - draw.textlength("EID", font=f_label_eid)) // 2, y_sekarang), "EID", fill=(130, 130, 130), font=f_label_eid)
        y_sekarang += 35 
        
        draw.text(((W - draw.textlength(eid, font=f_val)) // 2, y_sekarang), eid, fill="black", font=f_val)
        
        # Garis barcode EID dibuat lebih tipis (m_width=0.15)
        bc_eid = generate_ios_barcode(eid, "eid_bc", m_width=0.15, m_height=5.0)
        temp_files.append(bc_eid)
        with Image.open(bc_eid) as bc:
            bc_resized = bc.resize(UKURAN_BARCODE_EID, Image.Resampling.LANCZOS)
            canvas.paste(bc_resized, ((W - UKURAN_BARCODE_EID[0]) // 2, y_sekarang + JARAK_ANGKA_KE_BARCODE))

        y_sekarang += JARAK_ANTAR_BLOK 

        # -----------------------------------------------
        # 2. BLOK IMEI 1, IMEI 2, MEID 
        # -----------------------------------------------
        data_list = [
            {"label": f"IMEI {imei1}", "val": imei1},
            {"label": f"IMEI2 {imei2}", "val": imei2},
            {"label": f"MEID {meid}", "val": meid}
        ]

        for item in data_list:
            w_t = draw.textlength(item['label'], font=f_val)
            draw.text(((W - w_t) // 2, y_sekarang), item['label'], fill="black", font=f_val)
            
            # Garis barcode IMEI dibuat lebih tipis (m_width=0.35)
            bc_p = generate_ios_barcode(item['val'], f"bc_{item['val'][:5]}", m_width=0.35, m_height=12.0)
            temp_files.append(bc_p)
            with Image.open(bc_p) as bc:
                bc_resized = bc.resize(UKURAN_BARCODE_IMEI, Image.Resampling.LANCZOS)
                canvas.paste(bc_resized, ((W - UKURAN_BARCODE_IMEI[0]) // 2, y_sekarang + JARAK_ANGKA_KE_BARCODE))
            
            y_sekarang += JARAK_ANTAR_BLOK 

        # SIMPAN
        canvas.save(output_path, quality=100)
        
        for f in temp_files: 
            if os.path.exists(f): os.remove(f)
            
        print("BERHASIL")
        
    except Exception as e:
        print(f"ERROR PYTHON: {e}")
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) > 2:
        create_from_template(sys.argv[1], sys.argv[2])
    else:
        print("ERROR: Argumen IMEI kurang")
        sys.exit(1)