const { 
  default: makeWASocket, 
  useMultiFileAuthState, 
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage 
} = require("@whiskeysockets/baileys")

const qrcode = require("qrcode-terminal")
const { exec } = require("child_process")
const fs = require("fs")
const pino = require("pino")
const path = require("path")

async function startBot() {
  // Setup Session & Versi WA
  const { state, saveCreds } = await useMultiFileAuthState("session")
  const { version } = await fetchLatestBaileysVersion()
  
  // Konfigurasi Bot Utama
  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    auth: state,
    browser: ["Ubuntu", "Chrome", "120.0.0.0"], 
    syncFullHistory: false,
    keepAliveIntervalMs: 10000, 
    connectTimeoutMs: 60000,    
    defaultQueryTimeoutMs: 60000, 
    markOnlineOnConnect: true   
  })

  // Simpan login
  sock.ev.on("creds.update", saveCreds)
  
  // Logika Koneksi & Auto-Reconnect
  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update
    
    if (qr) qrcode.generate(qr, { small: true })
    
    if (connection === "open") {
      console.log("✅ Bot Terhubung Super Stabil (Fitur Auto-Scan & Generator Aktif)!")
    }
    
    if (connection === "close") {
      const reason = lastDisconnect.error?.output?.statusCode
      console.log(`⚠️ Koneksi terputus! Kode: ${reason}`)
      
      if (reason !== DisconnectReason.loggedOut) {
        console.log("🔄 Menyambung ulang otomatis dalam 3 detik...")
        setTimeout(startBot, 3000) 
      } else {
        console.log("❌ Sesi kedaluwarsa. Hapus folder 'session' dan scan QR ulang.")
      }
    }
  })

  // Logika Pesan Masuk
  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0]
    if (!msg.message || msg.key.fromMe) return

    const from = msg.key.remoteJid
    
    // Deteksi apakah pesan adalah gambar
    const isImage = msg.message.imageMessage !== null && msg.message.imageMessage !== undefined;
    
    // Ambil isi pesan teks (jika ada)
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || "";

    // ==========================================
    // FITUR 1: AUTO-SCAN GAMBAR (Tanpa Perintah)
    // ==========================================
    if (isImage) {
      await sock.sendMessage(from, { text: "🔍 Memindai gambar untuk mencari IMEI..." })
      
      try {
        const buffer = await downloadMediaMessage(
            msg,
            'buffer',
            { },
            { logger: pino({ level: 'silent' }) }
        )
        
        // Simpan sementara gambar yang dikirim
        const tempImageName = `temp_scan_${Date.now()}.jpg`;
        const imagePath = path.join(__dirname, tempImageName)
        fs.writeFileSync(imagePath, buffer)
        
        const scanScript = path.join(__dirname, "scan.py")
        
        // Jalankan Python pembaca barcode
        exec(`python "${scanScript}" "${imagePath}"`, async (error, stdout, stderr) => {
          // Selalu hapus gambar sementara agar memori tidak penuh
          if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath)
            
          if (error) {
            console.error("Error Detail:", stderr);
            return sock.sendMessage(from, { text: `❌ Gagal memindai gambar.` })
          }

          const result = stdout.trim()
          
          if (result === "ERROR") {
            sock.sendMessage(from, { text: "❌ Gambar tidak terbaca oleh sistem." })
          } else if (result === "NOT_FOUND") {
            sock.sendMessage(from, { text: "⚠️ Barcode 15 digit (IMEI) tidak ditemukan pada gambar ini." })
          } else {
            // Berhasil! Pisahkan hasil dan buat balasan interaktif
            const imeis = result.split(",")
            let balasan = `✅ *IMEI Berhasil Ditemukan!*\n\n`
            imeis.forEach((imei, i) => balasan += `*IMEI ${i+1}:* ${imei}\n`)
            
            if (imeis.length >= 2) {
                balasan += `\nCopy teks ini untuk generate gambar iOS:\n*/bc ${imeis[0]} ${imeis[1]}*`
            } else {
                balasan += `\nCopy teks ini untuk generate gambar iOS:\n*/bc ${imeis[0]} [MASUKKAN_IMEI_2]*`
            }
            
            sock.sendMessage(from, { text: balasan })
          }
        })
      } catch (err) {
        console.error(err)
        sock.sendMessage(from, { text: "❌ Gagal mengunduh gambar dari WhatsApp." })
      }
      // Hentikan proses agar tidak menjalankan perintah /bc di bawahnya secara tidak sengaja
      return; 
    }

    // ==========================================
    // FITUR 2: BUAT BARCODE (Perintah /bc)
    // ==========================================
    if (text.startsWith("/bc")) {
      const args = text.split(" ")
      if (args.length < 3) return sock.sendMessage(from, { text: "⚠️ Format: /bc [IMEI1] [IMEI2]" })

      const imei1 = args[1]
      const imei2 = args[2]

      await sock.sendMessage(from, { text: "⏳ Sedang memproses Barcode iOS..." })

      const pythonScript = path.join(__dirname, "generator.py")
      const resultImage = path.join(__dirname, "result.png")

      exec(`python "${pythonScript}" ${imei1} ${imei2}`, async (error, stdout, stderr) => {
        // Jika Python gagal, kirim pesan errornya langsung ke WhatsApp!
        if (error || stdout.includes("ERROR")) {
          console.error("Python Error:", stderr || stdout);
          return sock.sendMessage(from, { text: `❌ Gagal memproses gambar.\n\nDetail: ${stdout.trim() || stderr.trim()}` })
        }

        if (fs.existsSync(resultImage)) {
          const buffer = fs.readFileSync(resultImage)
          await sock.sendMessage(from, { 
            image: buffer, 
            caption: "✅ Barcode iPhone Selesai" 
          })
          // Hapus gambar setelah dikirim
          fs.unlinkSync(resultImage) 
        } else {
          // Jika gambar tidak ada tapi tidak ada error yang terdeteksi
          sock.sendMessage(from, { text: "❌ Proses selesai, tapi gambar result.png tidak ditemukan oleh sistem." })
        }
      })
    }
  })
}

// Mulai jalankan bot
startBot()