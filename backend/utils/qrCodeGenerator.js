const zlib = require("zlib");

// Pure Node.js ISO/IEC 18004 QR Code Generator (Byte Mode, Error Correction Level M)
// Generates real scannable PNG and SVG QR codes without external dependencies.

const QR_VERSIONS_EC_M = {
    1: { size: 21, dataCodewords: 16, ecPerBlock: 10, blocksGroup1: 1, dataPerBlock1: 16, blocksGroup2: 0, dataPerBlock2: 0, align: [] },
    2: { size: 25, dataCodewords: 28, ecPerBlock: 16, blocksGroup1: 1, dataPerBlock1: 28, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 18] },
    3: { size: 29, dataCodewords: 44, ecPerBlock: 26, blocksGroup1: 1, dataPerBlock1: 44, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 22] },
    4: { size: 33, dataCodewords: 64, ecPerBlock: 18, blocksGroup1: 2, dataPerBlock1: 32, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 26] },
    5: { size: 37, dataCodewords: 86, ecPerBlock: 24, blocksGroup1: 2, dataPerBlock1: 43, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 30] },
    6: { size: 41, dataCodewords: 108, ecPerBlock: 16, blocksGroup1: 4, dataPerBlock1: 27, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 34] },
    7: { size: 45, dataCodewords: 124, ecPerBlock: 18, blocksGroup1: 4, dataPerBlock1: 31, blocksGroup2: 0, dataPerBlock2: 0, align: [6, 22, 38] },
    8: { size: 49, dataCodewords: 154, ecPerBlock: 22, blocksGroup1: 2, dataPerBlock1: 38, blocksGroup2: 2, dataPerBlock2: 39, align: [6, 24, 42] },
    9: { size: 53, dataCodewords: 182, ecPerBlock: 22, blocksGroup1: 3, dataPerBlock1: 36, blocksGroup2: 2, dataPerBlock2: 37, align: [6, 26, 46] },
    10: { size: 57, dataCodewords: 216, ecPerBlock: 26, blocksGroup1: 4, dataPerBlock1: 43, blocksGroup2: 1, dataPerBlock2: 44, align: [6, 28, 50] }
};

// Version 7..10 require 18-bit version info strings
const VERSION_INFO_BITS = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3
};

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) {
            x ^= 0x11d;
        }
    }
    for (let i = 255; i < 512; i += 1) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

const gfMul = (a, b) => {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
};

const getGeneratorPoly = (degree) => {
    let poly = [1];
    for (let i = 0; i < degree; i += 1) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j += 1) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
};

const computeReedSolomon = (data, ecCount) => {
    const gen = getGeneratorPoly(ecCount);
    const work = new Array(data.length + ecCount).fill(0);
    for (let i = 0; i < data.length; i += 1) {
        work[i] = data[i];
    }
    for (let i = 0; i < data.length; i += 1) {
        const lead = work[i];
        if (lead !== 0) {
            for (let j = 0; j < gen.length; j += 1) {
                work[i + j] ^= gfMul(gen[j], lead);
            }
        }
    }
    return work.slice(data.length);
};

const selectVersion = (byteLen) => {
    for (let v = 1; v <= 10; v += 1) {
        const spec = QR_VERSIONS_EC_M[v];
        const countBits = v <= 9 ? 8 : 16;
        const maxBits = spec.dataCodewords * 8;
        const neededBits = 4 + countBits + byteLen * 8;
        if (neededBits <= maxBits) {
            return { version: v, spec };
        }
    }
    throw new Error("QR payload exceeds maximum capacity for generator (Version 10).");
};

const encodeCodewords = (bytes, version, spec) => {
    const bits = [];
    const pushBits = (val, width) => {
        for (let i = width - 1; i >= 0; i -= 1) {
            bits.push((val >> i) & 1);
        }
    };

    // Byte mode indicator: 0100
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) {
        pushBits(b, 8);
    }

    const totalDataBits = spec.dataCodewords * 8;
    const terminator = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < terminator; i += 1) {
        bits.push(0);
    }
    while (bits.length % 8 !== 0) {
        bits.push(0);
    }

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < totalDataBits) {
        pushBits(padBytes[padIdx % 2], 8);
        padIdx += 1;
    }

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
        let byteVal = 0;
        for (let j = 0; j < 8; j += 1) {
            byteVal = (byteVal << 1) | bits[i + j];
        }
        dataCodewords.push(byteVal);
    }

    // Split blocks & compute RS EC codewords
    const blocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let b = 0; b < spec.blocksGroup1; b += 1) {
        const block = dataCodewords.slice(offset, offset + spec.dataPerBlock1);
        offset += spec.dataPerBlock1;
        blocks.push(block);
        ecBlocks.push(computeReedSolomon(block, spec.ecPerBlock));
    }
    for (let b = 0; b < spec.blocksGroup2; b += 1) {
        const block = dataCodewords.slice(offset, offset + spec.dataPerBlock2);
        offset += spec.dataPerBlock2;
        blocks.push(block);
        ecBlocks.push(computeReedSolomon(block, spec.ecPerBlock));
    }

    const interleaved = [];
    const maxDataLen = Math.max(spec.dataPerBlock1, spec.dataPerBlock2);
    for (let i = 0; i < maxDataLen; i += 1) {
        for (const block of blocks) {
            if (i < block.length) interleaved.push(block[i]);
        }
    }
    for (let i = 0; i < spec.ecPerBlock; i += 1) {
        for (const ec of ecBlocks) {
            interleaved.push(ec[i]);
        }
    }

    return interleaved;
};

const createBaseMatrix = (version, spec) => {
    const n = spec.size;
    const modules = Array.from({ length: n }, () => new Array(n).fill(null));
    const isFunction = Array.from({ length: n }, () => new Array(n).fill(false));

    const setFunc = (r, c, dark) => {
        modules[r][c] = dark;
        isFunction[r][c] = true;
    };

    const drawFinder = (r0, c0) => {
        for (let dr = -1; dr <= 7; dr += 1) {
            for (let dc = -1; dc <= 7; dc += 1) {
                const r = r0 + dr;
                const c = c0 + dc;
                if (r < 0 || r >= n || c < 0 || c >= n) continue;
                const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
                const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
                setFunc(r, c, inOuter && (onBorder || inCenter));
            }
        }
    };

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // Alignment patterns
    const coords = spec.align;
    for (const r0 of coords) {
        for (const c0 of coords) {
            if (
                (r0 === 6 && c0 === 6) ||
                (r0 === 6 && c0 === n - 7) ||
                (r0 === n - 7 && c0 === 6)
            ) {
                continue;
            }
            for (let dr = -2; dr <= 2; dr += 1) {
                for (let dc = -2; dc <= 2; dc += 1) {
                    const dark =
                        Math.abs(dr) === 2 ||
                        Math.abs(dc) === 2 ||
                        (dr === 0 && dc === 0);
                    setFunc(r0 + dr, c0 + dc, dark);
                }
            }
        }
    }

    // Timing patterns
    for (let i = 8; i < n - 8; i += 1) {
        if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0);
        if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0);
    }

    // Dark module
    setFunc(n - 8, 8, true);

    // Reserve format info cells
    for (let i = 0; i < 9; i += 1) {
        if (!isFunction[8][i]) setFunc(8, i, false);
        if (!isFunction[i][8]) setFunc(i, 8, false);
    }
    for (let i = n - 8; i < n; i += 1) {
        if (!isFunction[8][i]) setFunc(8, i, false);
        if (!isFunction[i][8]) setFunc(i, 8, false);
    }

    // Version info for >= 7
    if (version >= 7 && VERSION_INFO_BITS[version]) {
        const vBits = VERSION_INFO_BITS[version];
        for (let i = 0; i < 18; i += 1) {
            const bit = ((vBits >> i) & 1) === 1;
            const a = Math.floor(i / 3);
            const b = n - 11 + (i % 3);
            setFunc(a, b, bit);
            setFunc(b, a, bit);
        }
    }

    return { modules, isFunction };
};

const computeFormatBits = (maskIndex) => {
    // Error correction M = 00
    const formatData = (0b00 << 3) | (maskIndex & 0b111);
    let rem = formatData << 10;
    const poly = 0b10100110111;
    for (let i = 14; i >= 10; i -= 1) {
        if ((rem >> i) & 1) {
            rem ^= poly << (i - 10);
        }
    }
    return ((formatData << 10) | rem) ^ 0b101010000010010;
};

const applyFormatBits = (modules, maskIndex) => {
    const n = modules.length;
    const fmt = computeFormatBits(maskIndex);

    for (let i = 0; i <= 5; i += 1) {
        const dark = ((fmt >> i) & 1) === 1;
        modules[8][i] = dark;
    }
    modules[8][7] = ((fmt >> 6) & 1) === 1;
    modules[8][8] = ((fmt >> 7) & 1) === 1;
    modules[7][8] = ((fmt >> 8) & 1) === 1;
    for (let i = 9; i < 15; i += 1) {
        modules[14 - i][8] = ((fmt >> i) & 1) === 1;
    }

    for (let i = 0; i < 8; i += 1) {
        modules[8][n - 1 - i] = ((fmt >> i) & 1) === 1;
    }
    for (let i = 8; i < 15; i += 1) {
        modules[n - 15 + i][8] = ((fmt >> i) & 1) === 1;
    }
};

const maskCondition = (maskIndex, r, c) => {
    switch (maskIndex) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return false;
    }
};

const scorePenalty = (modules) => {
    const n = modules.length;
    let penalty = 0;

    // Rule 1: 5+ consecutive same-color modules
    for (let r = 0; r < n; r += 1) {
        let runColor = modules[r][0];
        let runLen = 1;
        for (let c = 1; c < n; c += 1) {
            if (modules[r][c] === runColor) {
                runLen += 1;
            } else {
                if (runLen >= 5) penalty += 3 + (runLen - 5);
                runColor = modules[r][c];
                runLen = 1;
            }
        }
        if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    for (let c = 0; c < n; c += 1) {
        let runColor = modules[0][c];
        let runLen = 1;
        for (let r = 1; r < n; r += 1) {
            if (modules[r][c] === runColor) {
                runLen += 1;
            } else {
                if (runLen >= 5) penalty += 3 + (runLen - 5);
                runColor = modules[r][c];
                runLen = 1;
            }
        }
        if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r += 1) {
        for (let c = 0; c < n - 1; c += 1) {
            const color = modules[r][c];
            if (
                modules[r][c + 1] === color &&
                modules[r + 1][c] === color &&
                modules[r + 1][c + 1] === color
            ) {
                penalty += 3;
            }
        }
    }

    // Rule 3: finder-like patterns
    const matchFinderPattern = (line) => {
        let count = 0;
        for (let i = 0; i <= line.length - 11; i += 1) {
            const a =
                line[i] && !line[i + 1] && line[i + 2] && line[i + 3] && line[i + 4] &&
                !line[i + 5] && line[i + 6] && !line[i + 7] && !line[i + 8] && !line[i + 9] && !line[i + 10];
            const b =
                !line[i] && !line[i + 1] && !line[i + 2] && !line[i + 3] && line[i + 4] &&
                !line[i + 5] && line[i + 6] && line[i + 7] && line[i + 8] && !line[i + 9] && line[i + 10];
            if (a || b) count += 1;
        }
        return count * 40;
    };

    for (let r = 0; r < n; r += 1) {
        penalty += matchFinderPattern(modules[r]);
    }
    for (let c = 0; c < n; c += 1) {
        const col = [];
        for (let r = 0; r < n; r += 1) col.push(modules[r][c]);
        penalty += matchFinderPattern(col);
    }

    // Rule 4: dark ratio
    let darkCount = 0;
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            if (modules[r][c]) darkCount += 1;
        }
    }
    const percent = (darkCount * 100) / (n * n);
    const prev5 = Math.floor(Math.abs(percent - 50) / 5);
    penalty += prev5 * 10;

    return penalty;
};

const encodeQrMatrix = (text) => {
    const bytes = Array.from(Buffer.from(String(text || ""), "utf8"));
    const { version, spec } = selectVersion(bytes.length);
    const codewords = encodeCodewords(bytes, version, spec);
    const { modules, isFunction } = createBaseMatrix(version, spec);
    const n = spec.size;

    // Place data bits in zig-zag order
    const allBits = [];
    for (const cw of codewords) {
        for (let i = 7; i >= 0; i -= 1) {
            allBits.push(((cw >> i) & 1) === 1);
        }
    }

    let bitIdx = 0;
    let upward = true;
    for (let rightCol = n - 1; rightCol >= 1; rightCol -= 2) {
        if (rightCol === 6) rightCol -= 1;
        for (let step = 0; step < n; step += 1) {
            const r = upward ? n - 1 - step : step;
            for (const c of [rightCol, rightCol - 1]) {
                if (!isFunction[r][c]) {
                    modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : false;
                    bitIdx += 1;
                }
            }
        }
        upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestModules = null;

    for (let mask = 0; mask < 8; mask += 1) {
        const clone = modules.map((row, r) =>
            row.map((val, c) => (isFunction[r][c] ? val : Boolean(val) !== maskCondition(mask, r, c)))
        );
        applyFormatBits(clone, mask);
        const s = scorePenalty(clone);
        if (s < bestScore) {
            bestScore = s;
            bestMask = mask;
            bestModules = clone;
        }
    }

    applyFormatBits(bestModules, bestMask);
    return bestModules;
};

// PNG CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[n] = c >>> 0;
}

const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
};

const generateQrPngBuffer = (text, { scale = 8, margin = 4 } = {}) => {
    const matrix = encodeQrMatrix(text);
    const mSize = matrix.length;
    const totalModules = mSize + margin * 2;
    const width = totalModules * scale;
    const height = width;

    // 8-bit grayscale PNG (color type 0) -> crisp 1 byte/pixel
    const rowStride = width + 1;
    const raw = Buffer.alloc(rowStride * height, 255);

    for (let y = 0; y < height; y += 1) {
        const rowStart = y * rowStride;
        raw[rowStart] = 0; // filter type 0 (None)
        const mr = Math.floor(y / scale) - margin;
        if (mr >= 0 && mr < mSize) {
            for (let x = 0; x < width; x += 1) {
                const mc = Math.floor(x / scale) - margin;
                if (mc >= 0 && mc < mSize && matrix[mr][mc]) {
                    raw[rowStart + 1 + x] = 15; // Deep navy-black (#0f0f0f) for sharp scanning
                }
            }
        }
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 0; // color type: grayscale
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw, { level: 6 });

    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk("IHDR", ihdr),
        pngChunk("IDAT", idat),
        pngChunk("IEND", Buffer.alloc(0))
    ]);
};

const generateQrSvgString = (text, { size = 240, margin = 4 } = {}) => {
    const matrix = encodeQrMatrix(text);
    const mSize = matrix.length;
    const total = mSize + margin * 2;
    const rects = [];
    for (let r = 0; r < mSize; r += 1) {
        for (let c = 0; c < mSize; c += 1) {
            if (matrix[r][c]) {
                rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1" fill="#0f172a"/>`);
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join("")}</svg>`;
};

module.exports = {
    encodeQrMatrix,
    generateQrPngBuffer,
    generateQrSvgString
};
