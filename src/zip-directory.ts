import { strFromU8 } from "fflate";

/** Collect small fragments without retaining a reference to every source chunk. */
export class ZipBuffer {
  private data = new Uint8Array();
  private length = 0;
  append(bytes: Uint8Array): void {
    const next = this.length + bytes.length;
    if (next > this.data.length) {
      const grown = new Uint8Array(Math.max(256, next, this.data.length * 2));
      grown.set(this.data);
      this.data = grown;
    }
    this.data.set(bytes, this.length);
    this.length = next;
  }
  view(): Uint8Array {
    return this.data.subarray(0, this.length);
  }
}

/** Local file metadata checked against the central directory. */
export type EntryInfo = {
  readonly crc: number;
  readonly size: number;
  readonly method: number;
  readonly compressed: number | undefined;
};

/**
 * fflate's streaming reader consumes local file headers. Check the single-disk ZIP
 * directory at EOF too, so truncated archives cannot be mistaken for complete input.
 */
export function validZipDirectory(
  tail: Uint8Array,
  total: number,
  entries: ReadonlyMap<string, EntryInfo>,
): boolean {
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  // End of central directory: 22 fixed bytes followed by a 16-bit comment length.
  for (let end = tail.length - 22; end >= Math.max(0, tail.length - 22 - 65535); end--) {
    if (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== tail.length) continue;
    if (u32(end + 4) !== 0 || u16(end + 8) !== entries.size || u16(end + 10) !== entries.size)
      continue;
    let pos = end - u32(end + 12);
    const offset = u32(end + 16);
    if (pos < 0 || offset !== total - tail.length + pos) continue;
    const seen = new Set<string>();
    while (pos + 46 <= end && u32(pos) === 0x02014b50) {
      const flags = u16(pos + 8);
      const nameEnd = pos + 46 + u16(pos + 28);
      if (nameEnd > end || (flags & 1) !== 0 || u16(pos + 34) !== 0 || u32(pos + 42) >= offset)
        return false;
      const path = strFromU8(tail.subarray(pos + 46, nameEnd), (flags & 2048) === 0);
      const entry = entries.get(path);
      if (
        !entry ||
        seen.has(path) ||
        entry.method !== u16(pos + 10) ||
        entry.crc !== u32(pos + 16) ||
        entry.size !== u32(pos + 24) ||
        (entry.compressed !== undefined && entry.compressed !== u32(pos + 20))
      )
        return false;
      seen.add(path);
      pos = nameEnd + u16(pos + 30) + u16(pos + 32);
    }
    return pos === end && seen.size === entries.size && (entries.size !== 0 || offset === 0);
  }
  return false;
}
