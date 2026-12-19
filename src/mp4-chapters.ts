namespace Loci {
  interface Mp4Box {
    type: string;
    start: number;
    payloadStart: number;
    end: number;
  }

  interface Mp4Track {
    id: number;
    handler: string;
    timescale: number;
    chapterTrackIds: number[];
    sampleTable: Mp4Box | undefined;
  }

  function readUint32(data: Uint8Array, offset: number): number {
    return new DataView(
      data.buffer,
      data.byteOffset,
      data.byteLength,
    ).getUint32(offset);
  }

  function readBox(data: Uint8Array, start: number, limit: number): Mp4Box {
    if (start + 8 > limit) throw new Error('Invalid MP4 box header');

    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const size32 = view.getUint32(start);
    const type = new TextDecoder().decode(data.subarray(start + 4, start + 8));
    let headerSize = 8;
    let size = size32;

    if (size32 === 1) {
      if (start + 16 > limit)
        throw new Error('Invalid extended MP4 box header');
      const extendedSize = view.getBigUint64(start + 8);
      if (extendedSize > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error('MP4 box is too large to read');
      }
      size = Number(extendedSize);
      headerSize = 16;
    } else if (size32 === 0) {
      size = limit - start;
    }

    if (size < headerSize || start + size > limit) {
      throw new Error(`Invalid ${type} MP4 box size`);
    }

    return { type, start, payloadStart: start + headerSize, end: start + size };
  }

  function childBoxes(data: Uint8Array, parent: Mp4Box): Mp4Box[] {
    const result: Mp4Box[] = [];
    let offset = parent.payloadStart;

    while (offset < parent.end) {
      const box = readBox(data, offset, parent.end);
      result.push(box);
      offset = box.end;
    }

    return result;
  }

  function findBox(
    data: Uint8Array,
    parent: Mp4Box,
    type: string,
  ): Mp4Box | undefined {
    return childBoxes(data, parent).find((box) => box.type === type);
  }

  async function readMovieBox(file: Blob): Promise<Uint8Array | null> {
    let offset = 0;

    while (offset + 8 <= file.size) {
      const header = new Uint8Array(
        await file
          .slice(offset, Math.min(offset + 16, file.size))
          .arrayBuffer(),
      );
      const view = new DataView(
        header.buffer,
        header.byteOffset,
        header.byteLength,
      );
      const size32 = view.getUint32(0);
      const type = new TextDecoder().decode(header.subarray(4, 8));
      let headerSize = 8;
      let boxSize = size32;
      if (size32 === 1) {
        if (header.length < 16)
          throw new Error('Invalid extended MP4 box header');
        const extendedSize = view.getBigUint64(8);
        if (extendedSize > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new Error('MP4 box is too large to read');
        }
        boxSize = Number(extendedSize);
        headerSize = 16;
      } else if (size32 === 0) {
        boxSize = file.size - offset;
      }

      if (boxSize < headerSize || offset + boxSize > file.size) {
        throw new Error(`Invalid ${type} MP4 box size`);
      }
      const boxEnd = offset + boxSize;
      if (type === 'moov')
        return new Uint8Array(await file.slice(offset, boxEnd).arrayBuffer());
      if (boxEnd <= offset) throw new Error('Invalid MP4 box size');
      offset = boxEnd;
    }

    return null;
  }

  function parseTrack(data: Uint8Array, trackBox: Mp4Box): Mp4Track | null {
    const children = childBoxes(data, trackBox);
    const tkhd = children.find((box) => box.type === 'tkhd');
    const mdia = children.find((box) => box.type === 'mdia');
    if (!tkhd || !mdia || tkhd.payloadStart + 4 > tkhd.end) return null;

    const tkhdVersion = data[tkhd.payloadStart];
    const idOffset = tkhd.payloadStart + (tkhdVersion === 1 ? 20 : 12);
    if (idOffset + 4 > tkhd.end) return null;
    const id = readUint32(data, idOffset);

    const mediaBoxes = childBoxes(data, mdia);
    const mdhd = mediaBoxes.find((box) => box.type === 'mdhd');
    const hdlr = mediaBoxes.find((box) => box.type === 'hdlr');
    const minf = mediaBoxes.find((box) => box.type === 'minf');
    if (!mdhd || !hdlr || !minf) return null;

    const mdhdVersion = data[mdhd.payloadStart];
    const timescaleOffset = mdhd.payloadStart + (mdhdVersion === 1 ? 20 : 12);
    const handlerOffset = hdlr.payloadStart + 8;
    if (timescaleOffset + 4 > mdhd.end || handlerOffset + 4 > hdlr.end)
      return null;

    const stbl = findBox(data, minf, 'stbl');
    const tref = children.find((box) => box.type === 'tref');
    const chapterTrackIds = tref
      ? childBoxes(data, tref)
          .filter((box) => box.type === 'chap')
          .flatMap((box) => {
            const ids: number[] = [];
            for (
              let offset = box.payloadStart;
              offset + 4 <= box.end;
              offset += 4
            ) {
              ids.push(readUint32(data, offset));
            }
            return ids;
          })
      : [];

    return {
      id,
      handler: new TextDecoder().decode(
        data.subarray(handlerOffset, handlerOffset + 4),
      ),
      timescale: readUint32(data, timescaleOffset),
      chapterTrackIds,
      sampleTable: stbl,
    };
  }

  function parseSampleSizes(data: Uint8Array, stbl: Mp4Box): number[] | null {
    const stsz = findBox(data, stbl, 'stsz');
    if (stsz) {
      if (stsz.payloadStart + 12 > stsz.end) return null;
      const defaultSize = readUint32(data, stsz.payloadStart + 4);
      const count = readUint32(data, stsz.payloadStart + 8);
      if (defaultSize > 0) return Array<number>(count).fill(defaultSize);
      if (stsz.payloadStart + 12 + count * 4 > stsz.end) return null;
      return Array.from({ length: count }, (_, index) =>
        readUint32(data, stsz.payloadStart + 12 + index * 4),
      );
    }

    const stz2 = findBox(data, stbl, 'stz2');
    if (!stz2 || stz2.payloadStart + 12 > stz2.end) return null;
    const fieldSize = data[stz2.payloadStart + 7];
    const count = readUint32(data, stz2.payloadStart + 8);
    const sizesStart = stz2.payloadStart + 12;

    if (fieldSize === 4) {
      if (sizesStart + Math.ceil(count / 2) > stz2.end) return null;
      return Array.from({ length: count }, (_, index) => {
        const packed = data[sizesStart + Math.floor(index / 2)];
        return index % 2 === 0 ? packed >> 4 : packed & 0x0f;
      });
    }
    if (fieldSize === 8) {
      if (sizesStart + count > stz2.end) return null;
      return Array.from(data.subarray(sizesStart, sizesStart + count));
    }
    if (fieldSize === 16) {
      if (sizesStart + count * 2 > stz2.end) return null;
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      return Array.from({ length: count }, (_, index) =>
        view.getUint16(sizesStart + index * 2),
      );
    }

    return null;
  }

  function parseChunkOffsets(data: Uint8Array, stbl: Mp4Box): number[] | null {
    const box = findBox(data, stbl, 'stco') ?? findBox(data, stbl, 'co64');
    if (!box || box.payloadStart + 8 > box.end) return null;
    const count = readUint32(data, box.payloadStart + 4);
    const is64Bit = box.type === 'co64';
    const entrySize = is64Bit ? 8 : 4;
    const entriesStart = box.payloadStart + 8;
    if (entriesStart + count * entrySize > box.end) return null;

    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return Array.from({ length: count }, (_, index) => {
      const entryOffset = entriesStart + index * entrySize;
      if (!is64Bit) return view.getUint32(entryOffset);
      const offset = view.getBigUint64(entryOffset);
      if (offset > BigInt(Number.MAX_SAFE_INTEGER))
        throw new Error('MP4 media offset is too large to read');
      return Number(offset);
    });
  }

  function parseSampleToChunk(
    data: Uint8Array,
    stbl: Mp4Box,
  ): Array<[number, number]> | null {
    const stsc = findBox(data, stbl, 'stsc');
    if (!stsc || stsc.payloadStart + 8 > stsc.end) return null;
    const count = readUint32(data, stsc.payloadStart + 4);
    const entriesStart = stsc.payloadStart + 8;
    if (entriesStart + count * 12 > stsc.end) return null;

    return Array.from({ length: count }, (_, index) => {
      const offset = entriesStart + index * 12;
      return [readUint32(data, offset), readUint32(data, offset + 4)];
    });
  }

  function parseSampleTimes(
    data: Uint8Array,
    stbl: Mp4Box,
    sampleCount: number,
  ): number[] | null {
    const stts = findBox(data, stbl, 'stts');
    if (!stts || stts.payloadStart + 8 > stts.end) return null;
    const entryCount = readUint32(data, stts.payloadStart + 4);
    const entriesStart = stts.payloadStart + 8;
    if (entriesStart + entryCount * 8 > stts.end) return null;

    const times: number[] = [];
    let currentTime = 0;
    for (let index = 0; index < entryCount; index++) {
      const offset = entriesStart + index * 8;
      const count = readUint32(data, offset);
      const delta = readUint32(data, offset + 4);
      if (times.length + count > sampleCount) return null;
      for (let sample = 0; sample < count; sample++) {
        times.push(currentTime);
        currentTime += delta;
      }
    }

    return times.length === sampleCount ? times : null;
  }

  function readChapterTitle(data: Uint8Array): string {
    if (data.length < 2) return '';
    const textLength = new DataView(
      data.buffer,
      data.byteOffset,
      data.byteLength,
    ).getUint16(0);
    if (textLength === 0) return '';
    if (textLength + 2 > data.length)
      throw new Error('Invalid MP4 chapter text sample');

    const textBytes = data.subarray(2, textLength + 2);
    let title: string;
    if (
      textBytes.length >= 2 &&
      textBytes[0] === 0xfe &&
      textBytes[1] === 0xff
    ) {
      title = new TextDecoder('utf-16be').decode(textBytes.subarray(2));
    } else {
      title = new TextDecoder().decode(textBytes);
    }
    return title.replace(/\0/g, '').trim();
  }

  async function parseChapterTrack(
    file: Blob,
    data: Uint8Array,
    track: Mp4Track,
  ): Promise<Chapter[]> {
    const stbl = track.sampleTable;
    if (!stbl || track.timescale <= 0) return [];

    const sizes = parseSampleSizes(data, stbl);
    const chunkOffsets = parseChunkOffsets(data, stbl);
    const sampleToChunk = parseSampleToChunk(data, stbl);
    const sampleTimes = sizes
      ? parseSampleTimes(data, stbl, sizes.length)
      : null;
    if (!sizes || !chunkOffsets || !sampleToChunk || !sampleTimes) return [];

    const sampleOffsets: number[] = [];
    let sampleIndex = 0;
    let mappingIndex = 0;
    for (let chunkIndex = 1; chunkIndex <= chunkOffsets.length; chunkIndex++) {
      while (
        mappingIndex + 1 < sampleToChunk.length &&
        sampleToChunk[mappingIndex + 1][0] <= chunkIndex
      ) {
        mappingIndex++;
      }
      const samplesInChunk = sampleToChunk[mappingIndex]?.[1] ?? 0;
      let offset = chunkOffsets[chunkIndex - 1];
      for (
        let sample = 0;
        sample < samplesInChunk && sampleIndex < sizes.length;
        sample++
      ) {
        sampleOffsets.push(offset);
        offset += sizes[sampleIndex];
        sampleIndex++;
      }
    }
    if (sampleIndex !== sizes.length) return [];

    const chapters: Chapter[] = [];
    for (let index = 0; index < sizes.length; index++) {
      const start = sampleOffsets[index];
      const end = start + sizes[index];
      if (start < 0 || end > file.size)
        throw new Error('MP4 chapter sample points outside the video file');
      const sample = new Uint8Array(await file.slice(start, end).arrayBuffer());
      const title = readChapterTitle(sample);
      if (!title) continue;

      chapters.push({
        id: `embedded-${index + 1}`,
        timestamp: sampleTimes[index] / track.timescale,
        title,
        comment: '',
        tags: [],
      });
    }

    return chapters;
  }

  export async function readMp4Chapters(file: Blob): Promise<Chapter[]> {
    const movieData = await readMovieBox(file);
    if (!movieData) return [];

    const movieBox = readBox(movieData, 0, movieData.length);
    const tracks = childBoxes(movieData, movieBox)
      .filter((box) => box.type === 'trak')
      .map((box) => parseTrack(movieData, box))
      .filter((track): track is Mp4Track => track !== null);
    const chapterTrackIds = new Set(
      tracks.flatMap((track) => track.chapterTrackIds),
    );

    const chapterTracks = tracks.filter(
      (track) =>
        chapterTrackIds.has(track.id) &&
        ['text', 'sbtl', 'subt'].includes(track.handler),
    );

    for (const track of chapterTracks) {
      const chapters = await parseChapterTrack(file, movieData, track);
      if (chapters.length > 0) return chapters;
    }

    return [];
  }
}
