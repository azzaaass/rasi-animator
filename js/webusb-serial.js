// webusb-serial.js
// Port serial lewat WebUSB untuk board USB CDC-ACM (ESP32-C3/S3 "USB JTAG/serial debug unit", Arduino Uno asli).
// Dipakai di Chrome Android: di sana Web Serial hanya menampilkan perangkat Bluetooth, belum USB/OTG.
// Bentuknya meniru SerialPort Web Serial (open, close, readable, writable, setSignals, getInfo),
// jadi esptool-js, flasher Uno, dan SerialMonitor bisa memakainya tanpa diubah.

const CDC_CLASS = 0x02;
const CDC_DATA_CLASS = 0x0a;

const SET_LINE_CODING = 0x20;
const SET_CONTROL_LINE_STATE = 0x22;
const SEND_BREAK = 0x23;

const STOP_BITS = { 1: 0, 1.5: 1, 2: 2 };
const PARITY = { none: 0, odd: 1, even: 2 };

const ESPRESSIF_VID = 0x303a;

// Android tidak punya akses ke port serial USB lewat Web Serial (baru Bluetooth), jadi pakai WebUSB
export function shouldUseWebUsb() {
  if (!("usb" in navigator)) return false;
  const android = navigator.userAgentData?.platform === "Android" || /Android/i.test(navigator.userAgent);
  return android || !("serial" in navigator);
}

// Harus dipanggil langsung dari klik user, sama seperti navigator.serial.requestPort()
export async function requestUsbPort() {
  const device = await navigator.usb.requestDevice({
    filters: [{ classCode: CDC_CLASS }, { vendorId: ESPRESSIF_VID }],
  });
  return new UsbSerialPort(device);
}

function findCdcInterfaces(device) {
  let control = null;
  let data = null;
  for (const iface of device.configuration.interfaces) {
    const alt = iface.alternate;
    if (!control && alt.interfaceClass === CDC_CLASS) control = iface;
    if (!data && alt.interfaceClass === CDC_DATA_CLASS) {
      const ins = alt.endpoints.find((e) => e.type === "bulk" && e.direction === "in");
      const out = alt.endpoints.find((e) => e.type === "bulk" && e.direction === "out");
      if (ins && out) data = { iface, in: ins, out };
    }
  }
  if (!data) throw new Error("Board ini tidak punya port serial USB (CDC). Pastikan kabel tersambung ke port USB native board.");
  return { control, data };
}

export class UsbSerialPort {
  constructor(device) {
    this.device = device;
    this.isOpen = false;
    this.session = 0;          // Naik setiap open/close, supaya pump lama berhenti
    this.signals = { dataTerminalReady: false, requestToSend: false };
    this.options = null;
    this.readController = null;
    this.readStream = null;
    this.writeStream = null;
    this.pending = [];         // Data masuk saat belum ada stream yang membaca
  }

  getInfo() {
    return { usbVendorId: this.device.vendorId, usbProductId: this.device.productId };
  }

  async open({ baudRate, dataBits = 8, stopBits = 1, parity = "none" } = {}) {
    if (this.isOpen) throw new DOMException("Port sudah terbuka.", "InvalidStateError");

    const device = this.device;
    try {
      await device.open();
      if (!device.configuration) await device.selectConfiguration(1);
      const { control, data } = findCdcInterfaces(device);
      if (control) await device.claimInterface(control.interfaceNumber);
      await device.claimInterface(data.iface.interfaceNumber);
      this.controlIndex = (control ?? data.iface).interfaceNumber;
      this.dataInterface = data.iface.interfaceNumber;
      this.claimed = control ? [control.interfaceNumber, data.iface.interfaceNumber] : [data.iface.interfaceNumber];
      this.epIn = data.in;
      this.epOut = data.out;
    } catch (err) {
      await device.close().catch(() => {});
      throw new DOMException(`Failed to open USB port: ${err.message}`, "NetworkError");
    }

    this.options = { baudRate, dataBits, stopBits, parity };
    // Board CDC tanpa UART asli (ESP32 USB JTAG) boleh menolak request ini
    await this.sendLineCoding().catch(() => {});

    this.isOpen = true;
    this.pending = [];
    this.readStream = null;
    this.writeStream = null;
    this.pump(++this.session);
  }

  // Dipakai esptool-js untuk ganti baudrate tanpa menutup port
  async setBaudRate(baudRate) {
    this.options.baudRate = baudRate;
    await this.sendLineCoding().catch(() => {});
  }

  sendLineCoding() {
    const { baudRate, dataBits, stopBits, parity } = this.options;
    const buf = new DataView(new ArrayBuffer(7));
    buf.setUint32(0, baudRate, true);
    buf.setUint8(4, STOP_BITS[stopBits] ?? 0);
    buf.setUint8(5, PARITY[parity] ?? 0);
    buf.setUint8(6, dataBits);
    return this.control(SET_LINE_CODING, 0, buf.buffer);
  }

  control(request, value, data) {
    const setup = { requestType: "class", recipient: "interface", request, value, index: this.controlIndex };
    return data ? this.device.controlTransferOut(setup, data) : this.device.controlTransferOut(setup);
  }

  // Nilai undefined artinya sinyal itu tidak diubah (esptool-js sering mengirim satu sinyal saja)
  async setSignals({ dataTerminalReady, requestToSend, break: brk } = {}) {
    if (!this.isOpen) throw new DOMException("Port belum terbuka.", "InvalidStateError");
    if (dataTerminalReady !== undefined) this.signals.dataTerminalReady = dataTerminalReady;
    if (requestToSend !== undefined) this.signals.requestToSend = requestToSend;
    const value = (this.signals.dataTerminalReady ? 1 : 0) | (this.signals.requestToSend ? 2 : 0);
    await this.control(SET_CONTROL_LINE_STATE, value);
    if (brk !== undefined) await this.control(SEND_BREAK, brk ? 0xffff : 0).catch(() => {});
  }

  // Baca USB terus selama port terbuka. Data disalurkan ke stream readable yang sedang aktif.
  async pump(session) {
    const size = this.epIn.packetSize;
    while (this.isOpen && this.session === session) {
      let result;
      try {
        result = await this.device.transferIn(this.epIn.endpointNumber, size);
      } catch (err) {
        if (this.session === session && this.isOpen) this.lost(err);
        return;
      }
      if (this.session !== session) return;
      if (result.status === "stall") {
        await this.device.clearHalt("in", this.epIn.endpointNumber).catch(() => {});
        continue;
      }
      if (result.data?.byteLength) {
        const chunk = new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength).slice();
        if (this.readController) this.readController.enqueue(chunk);
        else this.pending.push(chunk);
      }
    }
  }

  // USB dicabut: readable jadi null, reader yang sedang menunggu dapat NetworkError
  lost(err) {
    this.isOpen = false;
    this.session++;
    const error = new DOMException(`The device has been lost. ${err?.message ?? ""}`.trim(), "NetworkError");
    this.readController?.error(error);
    this.readController = null;
    this.readStream = null;
    this.writeStream = null;
    this.device.close().catch(() => {});
  }

  // Sama seperti Web Serial: setelah reader di-cancel, port.readable memberi stream baru
  get readable() {
    if (!this.isOpen) return null;
    if (!this.readStream) {
      this.readStream = new ReadableStream({
        start: (controller) => {
          this.readController = controller;
          for (const chunk of this.pending) controller.enqueue(chunk);
          this.pending = [];
        },
        cancel: () => {
          this.readController = null;
          this.readStream = null;
        },
      });
    }
    return this.readStream;
  }

  get writable() {
    if (!this.isOpen) return null;
    if (!this.writeStream) {
      this.writeStream = new WritableStream({
        write: async (chunk) => {
          const result = await this.device.transferOut(this.epOut.endpointNumber, chunk);
          if (result.status === "stall") {
            await this.device.clearHalt("out", this.epOut.endpointNumber).catch(() => {});
            throw new DOMException("Transfer ditolak board.", "NetworkError");
          }
        },
        close: () => { this.writeStream = null; },
        abort: () => { this.writeStream = null; },
      });
    }
    return this.writeStream;
  }

  async close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.session++;
    try { this.readController?.close(); } catch { /* stream sudah selesai */ }
    this.readController = null;
    this.readStream = null;
    this.writeStream = null;
    this.pending = [];
    // Melepas interface juga membatalkan transferIn yang masih menunggu
    for (const n of this.claimed) await this.device.releaseInterface(n).catch(() => {});
    await this.device.close().catch(() => {});
  }
}
