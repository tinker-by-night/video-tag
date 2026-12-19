import assert from 'node:assert/strict';
import { open, stat } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(
  new URL('../src/mp4-chapters.ts', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.None,
  },
}).outputText;
const context = { TextDecoder, Uint8Array, DataView, BigInt };
vm.runInNewContext(compiled, context);
const readMp4Chapters = context.Loci.readMp4Chapters;

function box(type, payload) {
  const result = Buffer.alloc(8 + payload.length);
  result.writeUInt32BE(result.length, 0);
  result.write(type, 4, 4, 'ascii');
  payload.copy(result, 8);
  return result;
}

function fullBox(type, payload) {
  return box(type, Buffer.concat([Buffer.alloc(4), payload]));
}

function makeChapterTrack(chapterCount) {
  const chapterSamples = Array.from({ length: chapterCount }, (_, index) => {
    const title = Buffer.from(`Chapter ${index + 1}`);
    const length = Buffer.alloc(2);
    length.writeUInt16BE(title.length);
    return Buffer.concat([length, title]);
  });
  const sampleData = Buffer.concat(chapterSamples);

  const tkhdPayload = Buffer.alloc(16);
  tkhdPayload.writeUInt32BE(3, 8);
  const tkhd = fullBox('tkhd', tkhdPayload);

  const mdhdPayload = Buffer.alloc(16);
  mdhdPayload.writeUInt32BE(1000, 8);
  const mdhd = fullBox('mdhd', mdhdPayload);

  const hdlrPayload = Buffer.alloc(12);
  hdlrPayload.write('text', 4, 4, 'ascii');
  const hdlr = fullBox('hdlr', hdlrPayload);

  const textEntry = box('text', Buffer.alloc(0));
  const stsd = fullBox(
    'stsd',
    Buffer.concat([Buffer.from([0, 0, 0, 1]), textEntry]),
  );

  const sttsEntries = Buffer.alloc(chapterCount * 8);
  for (let index = 0; index < chapterCount; index++) {
    sttsEntries.writeUInt32BE(1, index * 8);
    sttsEntries.writeUInt32BE(1000, index * 8 + 4);
  }
  const stts = fullBox(
    'stts',
    Buffer.concat([uint32(chapterCount), sttsEntries]),
  );

  const stsc = fullBox(
    'stsc',
    Buffer.concat([uint32(1), uint32(1), uint32(chapterCount), uint32(1)]),
  );

  const stszEntries = Buffer.concat(
    chapterSamples.map((sample) => uint32(sample.length)),
  );
  const stsz = fullBox(
    'stsz',
    Buffer.concat([uint32(0), uint32(chapterCount), stszEntries]),
  );

  const makeStco = (offset) =>
    fullBox('stco', Buffer.concat([uint32(1), uint32(offset)]));
  const stblBox = (stco) =>
    box('stbl', Buffer.concat([stsd, stts, stsc, stsz, stco]));
  const minfBox = (stco) => box('minf', stblBox(stco));
  const mdiaBox = (stco) =>
    box('mdia', Buffer.concat([mdhd, hdlr, minfBox(stco)]));
  const trackBox = (stco) => box('trak', Buffer.concat([tkhd, mdiaBox(stco)]));

  const ref = box('chap', uint32(3));
  const videoTkhdPayload = Buffer.alloc(16);
  videoTkhdPayload.writeUInt32BE(1, 8);
  const videoMdhdPayload = Buffer.alloc(16);
  videoMdhdPayload.writeUInt32BE(1000, 8);
  const videoHdlrPayload = Buffer.alloc(12);
  videoHdlrPayload.write('vide', 4, 4, 'ascii');
  const videoTrack = box(
    'trak',
    Buffer.concat([
      fullBox('tkhd', videoTkhdPayload),
      box('tref', ref),
      box(
        'mdia',
        Buffer.concat([
          fullBox('mdhd', videoMdhdPayload),
          fullBox('hdlr', videoHdlrPayload),
          box('minf', box('stbl', Buffer.alloc(0))),
        ]),
      ),
    ]),
  );
  const makeMoov = (offset) =>
    box('moov', Buffer.concat([videoTrack, trackBox(makeStco(offset))]));

  const ftyp = box('ftyp', Buffer.alloc(0));
  const firstMoov = makeMoov(0);
  const dataOffset = ftyp.length + firstMoov.length + 8;
  const moov = makeMoov(dataOffset);
  return Buffer.concat([ftyp, moov, box('mdat', sampleData)]);
}

function uint32(value) {
  const result = Buffer.alloc(4);
  result.writeUInt32BE(value);
  return result;
}

class FileRangeBlob {
  constructor(handle, size) {
    this.handle = handle;
    this.size = size;
  }

  slice(start, end) {
    return {
      arrayBuffer: async () => {
        const buffer = Buffer.alloc(end - start);
        const { bytesRead } = await this.handle.read(
          buffer,
          0,
          buffer.length,
          start,
        );
        return buffer.buffer.slice(
          buffer.byteOffset,
          buffer.byteOffset + bytesRead,
        );
      },
    };
  }
}

test('reads chapters from a QuickTime chapter text track', async () => {
  const chapters = await readMp4Chapters(new Blob([makeChapterTrack(65)]));

  assert.equal(chapters.length, 65);
  assert.deepEqual(
    Array.from(chapters, ({ title }) => title),
    Array.from({ length: 65 }, (_, index) => `Chapter ${index + 1}`),
  );
  assert.equal(chapters[0].timestamp, 0);
  assert.equal(chapters[64].timestamp, 64);
});

test('reads the first five chapters extracted from the supplied video', async () => {
  const fixturePath = new URL(
    './fixtures/game-2-first-five.mp4',
    import.meta.url,
  );
  const handle = await open(fixturePath, 'r');
  try {
    const file = new FileRangeBlob(handle, (await stat(fixturePath)).size);
    const chapters = await readMp4Chapters(file);
    assert.equal(chapters.length, 5);
    assert.deepEqual(
      Array.from(chapters, ({ title }) => title),
      ['Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4', 'Chapter 5'],
    );
    assert.deepEqual(
      Array.from(chapters, ({ timestamp }) => timestamp),
      [0, 12.274, 27.609, 41.385, 61.095],
    );
  } finally {
    await handle.close();
  }
});
