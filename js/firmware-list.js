// firmware-list.js
// Daftar file .bin yang bisa dipilih di pages/uploader.html. File-nya disimpan di assets/code/.
// Hosting statis tidak bisa membaca isi folder, jadi setiap file baru harus didaftarkan di sini.
//
// Field:
//   name    : nama yang tampil di pilihan code
//   board   : "esp32", "esp8266" atau "uno" (harus ada di <option> boardSelect)
//   file    : nama file di dalam assets/code/
//   chip    : (khusus ESP32/ESP8266, opsional) "ESP32", "ESP32-S3", "ESP32-C3", "ESP8266", ...
//             upload dibatalkan kalau chip yang tersambung berbeda
//   address : (khusus ESP32/ESP8266, default 0x0) alamat flash:
//             0x0     untuk *.merged.bin, sudah termasuk bootloader & tabel partisi (disarankan)
//             0x10000 untuk *.ino.bin, hanya program, board harus sudah punya bootloader Arduino
//             ESP8266: *.ino.bin langsung di 0x0 (bootloader sudah ikut di dalamnya)
//
// Untuk UNO pakai *.with_bootloader.bin hasil Export Compiled Binary, bagian bootloader-nya otomatis dilewati.
//
// Contoh:
//   { name: "Animasi Rasi", board: "esp32", chip: "ESP32", file: "animasi_rasi.ino.merged.bin", address: 0x0 },
//   { name: "Blink", board: "uno", file: "blink.ino.with_bootloader.bin" },

export const FIRMWARE_LIST = [
    {
        name: "RelayFy", 
        board: "uno", 
        file: "relayfy_arduino.ino.with_bootloader.bin"
    },
    {
        name: "Polar V1.2",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "polar_v1.2.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Polar V1.4",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "polar_v1.4.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Rasi RGB V1.7 1.3 Inch",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "rasi_v1.7_rgb_1.3.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Rasi V1.8",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "rasi_v1.8.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Rasi V1.8 1.3 Inch",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "rasi_v1.8_1.3_inch.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Rasi RGB V1.8 Rounded",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "rasi_v1.8_rgb_rounded.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Rasi RGB V1.8 1.8 Inch",
        board: "esp32", 
        chip: "ESP32-C3",
        file: "rasi_v1.8_rgb_1.8_inch.ino.merged.bin",
        address: 0x0
    },
    {
        name: "Music Box V5.1",
        board: "esp8266", 
        chip: "ESP8266",
        file: "music_box_v5.1.ino.bin",
        address: 0x0
    }

];
