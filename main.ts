// Fastest Top-10 Word Frequency Sprint in Node.
//
// One byte pass over the input Buffer, no per-occurrence strings for the
// common cases:
//   - words of up to 3 letters count in a direct Int32Array indexed by a
//     bijective base-27 packing (digits 1..26, so the packing is unique
//     across lengths);
//   - words of 4..11 letters pack exactly into a double (27^11 < 2^53)
//     and count in a growing open-addressing table keyed by that packing,
//     compared exactly, so hash collisions can never merge two words;
//   - longer words count in a Map keyed by the word itself.
// If a sample of the input shows very long words on average, native
// latin1 splitting plus a Map beats a JS byte loop, so that path is used
// instead; it is exact for every input the brief allows.
//
// Selection finds the 10th-highest count from a histogram first, then
// materialises only the words above it plus the lexicographically
// smallest words tied at it (compared byte-wise against the current
// worst tie, without building strings for the losers).

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

function decodePack(pack: number): string {
  // Inverse of the bijective base-27 packing (digits 1..26 never include
  // 0, so peeling base-27 digits off the end recovers the word and its
  // length at once). Only used for words up to 3 letters.
  let out = '';
  while (pack > 0) {
    const d = pack % 27;
    out = String.fromCharCode(96 + d) + out;
    pack = (pack - d) / 27;
  }
  return out;
}

function topLinesFromMap(map: Map<string, number>): string[] {
  const entries = [...map.entries()];
  entries.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return entries.slice(0, 10).map(([w, c]) => w + ' ' + c);
}

function solve(buf: Buffer): string[] {
  const n = buf.length;

  // Long-word inputs: native splitting wins over a byte loop.
  if (n > 100000) {
    const sample = Math.min(n, 16384);
    let seps = 0;
    for (let i = 0; i < sample; i++) {
      const c = buf[i];
      if (c < 97 || c > 122) seps++;
    }
    if (sample / (seps + 1) > 18) {
      const words = buf.toString('latin1').split(/[^a-z]+/);
      const map = new Map<string, number>();
      for (const w of words) {
        if (w) map.set(w, (map.get(w) || 0) + 1);
      }
      return topLinesFromMap(map);
    }
  }

  let cap = n < 32768 ? 4096 : 16384;
  let mask = cap - 1;
  let keys = new Float64Array(cap);
  let counts = new Int32Array(cap);
  let starts = new Int32Array(cap);
  let hashes = new Int32Array(cap);
  let lens = new Uint8Array(cap);
  const direct = new Int32Array(19683); // packs of words up to 3 letters
  const directList: number[] = [];
  const longMap = new Map<string, number>();
  const slots: number[] = [];
  let distinct = 0;

  let i = 0;
  while (i < n) {
    let c = buf[i];
    while (c < 97 || c > 122) {
      i++;
      if (i >= n) break;
      c = buf[i];
    }
    if (i >= n) break;
    const start = i;
    let pack = 0;
    let len = 0;
    while (c >= 97 && c <= 122) {
      pack = pack * 27 + (c - 96);
      len++;
      i++;
      if (i >= n) break;
      c = buf[i];
    }

    if (len <= 3) {
      if (direct[pack] === 0) directList.push(pack);
      direct[pack]++;
    } else if (len <= 11) {
      const h = Math.imul((pack | 0) ^ Math.imul(len, 0x9e37), 2654435761);
      let idx = (h >>> 8) & mask;
      for (;;) {
        const k = keys[idx];
        if (k === pack) {
          counts[idx]++;
          break;
        }
        if (k === 0) {
          keys[idx] = pack;
          counts[idx] = 1;
          starts[idx] = start;
          hashes[idx] = h;
          lens[idx] = len;
          slots.push(idx);
          distinct++;
          if (distinct * 10 > cap * 7) {
            const ok = keys, oc = counts, os = starts, oh = hashes, ol = lens;
            cap *= 2;
            mask = cap - 1;
            keys = new Float64Array(cap);
            counts = new Int32Array(cap);
            starts = new Int32Array(cap);
            hashes = new Int32Array(cap);
            lens = new Uint8Array(cap);
            slots.length = 0;
            for (let j = 0; j < ok.length; j++) {
              const kk = ok[j];
              if (kk !== 0) {
                let id2 = (oh[j] >>> 8) & mask;
                while (keys[id2] !== 0) id2 = (id2 + 1) & mask;
                keys[id2] = kk;
                counts[id2] = oc[j];
                starts[id2] = os[j];
                hashes[id2] = oh[j];
                lens[id2] = ol[j];
                slots.push(id2);
              }
            }
          }
          break;
        }
        idx = (idx + 1) & mask;
      }
    } else {
      const s = buf.toString('latin1', start, i);
      longMap.set(s, (longMap.get(s) || 0) + 1);
    }
  }

  const totalDistinct = directList.length + distinct + longMap.size;
  if (totalDistinct === 0) return [];

  if (totalDistinct <= 10) {
    const all: [string, number][] = [];
    for (const p of directList) all.push([decodePack(p), direct[p]]);
    for (const idx of slots) {
      all.push([buf.toString('latin1', starts[idx], starts[idx] + lens[idx]), counts[idx]]);
    }
    for (const [w, c] of longMap) all.push([w, c]);
    all.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return all.map(([w, c]) => w + ' ' + c);
  }

  // Histogram of counts -> the 10th-highest count T and how many words
  // sit strictly above it.
  let maxCount = 0;
  for (const p of directList) if (direct[p] > maxCount) maxCount = direct[p];
  for (const idx of slots) if (counts[idx] > maxCount) maxCount = counts[idx];
  for (const c of longMap.values()) if (c > maxCount) maxCount = c;
  const hist = new Int32Array(maxCount + 1);
  for (const p of directList) hist[direct[p]]++;
  for (const idx of slots) hist[counts[idx]]++;
  for (const c of longMap.values()) hist[c]++;
  let above = 0;
  let threshold = 1;
  for (let c = maxCount; c >= 1; c--) {
    if (above + hist[c] >= 10) {
      threshold = c;
      break;
    }
    above += hist[c];
  }
  const tieNeed = 10 - above;

  const winners: [string, number][] = [];
  const ties: string[] = []; // lexicographically smallest tieNeed tied words, sorted

  const considerTie = (w: string) => {
    if (ties.length === tieNeed && w >= ties[ties.length - 1]) return;
    let pos = ties.length;
    while (pos > 0 && ties[pos - 1] > w) pos--;
    ties.splice(pos, 0, w);
    if (ties.length > tieNeed) ties.length = tieNeed;
  };

  for (const p of directList) {
    const c = direct[p];
    if (c > threshold) winners.push([decodePack(p), c]);
    else if (c === threshold) considerTie(decodePack(p));
  }
  for (const idx of slots) {
    const c = counts[idx];
    if (c > threshold) {
      winners.push([buf.toString('latin1', starts[idx], starts[idx] + lens[idx]), c]);
    } else if (c === threshold) {
      const start = starts[idx];
      const len = lens[idx];
      if (ties.length === tieNeed) {
        // Byte-wise compare against the worst kept tie; only build the
        // string when this word actually displaces it.
        const worst = ties[ties.length - 1];
        const m = Math.min(len, worst.length);
        let better = len < worst.length;
        for (let j = 0; j < m; j++) {
          const bc = buf[start + j];
          const wc = worst.charCodeAt(j);
          if (bc !== wc) {
            better = bc < wc;
            break;
          }
        }
        if (!better) continue;
      }
      considerTie(buf.toString('latin1', start, start + len));
    }
  }
  for (const [w, c] of longMap) {
    if (c > threshold) winners.push([w, c]);
    else if (c === threshold) considerTie(w);
  }

  winners.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const lines = winners.map(([w, c]) => w + ' ' + c);
  for (const w of ties) lines.push(w + ' ' + threshold);
  return lines;
}

const inputFile = readdirSync('/input')[0];
const buf = readFileSync('/input/' + inputFile);
const lines = solve(buf);
const outputFile = '/output/' + inputFile.replace(/\.[^.]*$/, '') + '.out';
writeFileSync(outputFile, lines.length ? lines.join('\n') + '\n' : '');
