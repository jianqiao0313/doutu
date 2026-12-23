(function (global) {
  "use strict";

  const MAX_COLORS = 256;
  const TRANSPARENT_INDEX = 0;

  class ByteBuffer {
    constructor() {
      this.bytes = [];
    }

    byte(value) {
      this.bytes.push(value & 255);
    }

    word(value) {
      this.byte(value);
      this.byte(value >> 8);
    }

    text(value) {
      for (let i = 0; i < value.length; i += 1) this.byte(value.charCodeAt(i));
    }

    append(values) {
      for (let i = 0; i < values.length; i += 1) this.byte(values[i]);
    }

    blocks(values) {
      for (let offset = 0; offset < values.length; offset += 255) {
        const size = Math.min(255, values.length - offset);
        this.byte(size);
        for (let i = 0; i < size; i += 1) this.byte(values[offset + i]);
      }
      this.byte(0);
    }
  }

  function colorKey(red, green, blue) {
    return ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3);
  }

  function channelFromKey(key, shift) {
    return (key >> shift) & 31;
  }

  function expandChannel(value) {
    return (value << 3) | (value >> 2);
  }

  function buildPalette(frames, hasTransparency) {
    const histogram = new Uint32Array(32768);
    for (const frame of frames) {
      const rgba = frame.data.data;
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i + 3] < 128) continue;
        histogram[colorKey(rgba[i], rgba[i + 1], rgba[i + 2])] += 1;
      }
    }

    const occupied = [];
    for (let key = 0; key < histogram.length; key += 1) {
      if (histogram[key]) occupied.push(key);
    }

    const usableColors = MAX_COLORS - (hasTransparency ? 1 : 0);
    if (occupied.length === 0) occupied.push(0);
    const boxes = [{ colors: occupied }];

    while (boxes.length < usableColors) {
      let bestIndex = -1;
      let bestScore = -1;
      let bestAxis = 0;

      for (let i = 0; i < boxes.length; i += 1) {
        const colors = boxes[i].colors;
        if (colors.length < 2) continue;
        let minR = 31;
        let minG = 31;
        let minB = 31;
        let maxR = 0;
        let maxG = 0;
        let maxB = 0;
        let weight = 0;
        for (const key of colors) {
          const r = channelFromKey(key, 10);
          const g = channelFromKey(key, 5);
          const b = channelFromKey(key, 0);
          minR = Math.min(minR, r);
          minG = Math.min(minG, g);
          minB = Math.min(minB, b);
          maxR = Math.max(maxR, r);
          maxG = Math.max(maxG, g);
          maxB = Math.max(maxB, b);
          weight += histogram[key];
        }
        const ranges = [maxR - minR, maxG - minG, maxB - minB];
        const axis = ranges[1] >= ranges[0] && ranges[1] >= ranges[2] ? 1 : ranges[2] >= ranges[0] ? 2 : 0;
        const score = ranges[axis] * Math.sqrt(weight);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = i;
          bestAxis = axis;
        }
      }

      if (bestIndex < 0) break;
      const colors = boxes[bestIndex].colors;
      const shift = bestAxis === 0 ? 10 : bestAxis === 1 ? 5 : 0;
      colors.sort((a, b) => channelFromKey(a, shift) - channelFromKey(b, shift));
      let total = 0;
      for (const key of colors) total += histogram[key];
      let cumulative = 0;
      let split = 1;
      // Keep the last color separate even when it accounts for most pixels.
      for (; split < colors.length - 1; split += 1) {
        cumulative += histogram[colors[split - 1]];
        if (cumulative >= total / 2) break;
      }
      boxes.splice(bestIndex, 1, { colors: colors.slice(0, split) }, { colors: colors.slice(split) });
    }

    const palette = [];
    if (hasTransparency) palette.push([0, 0, 0]);
    for (const box of boxes) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let total = 0;
      for (const key of box.colors) {
        const count = histogram[key];
        red += expandChannel(channelFromKey(key, 10)) * count;
        green += expandChannel(channelFromKey(key, 5)) * count;
        blue += expandChannel(channelFromKey(key, 0)) * count;
        total += count;
      }
      palette.push([
        Math.min(255, Math.round(red / total)),
        Math.min(255, Math.round(green / total)),
        Math.min(255, Math.round(blue / total)),
      ]);
    }
    while (palette.length < MAX_COLORS) palette.push(palette[palette.length - 1]);
    return palette;
  }

  function buildColorLookup(palette, hasTransparency) {
    const lookup = new Uint8Array(32768);
    const first = hasTransparency ? 1 : 0;
    for (let key = 0; key < lookup.length; key += 1) {
      const red = expandChannel(channelFromKey(key, 10));
      const green = expandChannel(channelFromKey(key, 5));
      const blue = expandChannel(channelFromKey(key, 0));
      let best = first;
      let bestDistance = Infinity;
      for (let i = first; i < palette.length; i += 1) {
        const color = palette[i];
        const dr = red - color[0];
        const dg = green - color[1];
        const db = blue - color[2];
        const distance = 2 * dr * dr + 4 * dg * dg + db * db;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      }
      lookup[key] = best;
    }
    return lookup;
  }

  function indexFrame(imageData, lookup, hasTransparency) {
    const rgba = imageData.data;
    const indexed = new Uint8Array(rgba.length / 4);
    for (let source = 0, target = 0; source < rgba.length; source += 4, target += 1) {
      indexed[target] = hasTransparency && rgba[source + 3] < 128
        ? TRANSPARENT_INDEX
        : lookup[colorKey(rgba[source], rgba[source + 1], rgba[source + 2])];
    }
    return indexed;
  }

  function lzwEncode(indices) {
    const clearCode = 256;
    const endCode = 257;
    let codeSize = 9;
    let nextCode = 258;
    let dictionary = new Map();
    const output = [];
    let bitBuffer = 0;
    let bitCount = 0;

    const writeCode = (code) => {
      bitBuffer |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        output.push(bitBuffer & 255);
        bitBuffer >>>= 8;
        bitCount -= 8;
      }
    };

    const reset = () => {
      dictionary = new Map();
      codeSize = 9;
      nextCode = 258;
    };

    writeCode(clearCode);
    if (indices.length) {
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i += 1) {
        const suffix = indices[i];
        const key = (prefix << 8) | suffix;
        const known = dictionary.get(key);
        if (known !== undefined) {
          prefix = known;
          continue;
        }
        writeCode(prefix);
        if (nextCode < 4096) {
          dictionary.set(key, nextCode);
          nextCode += 1;
          // A GIF decoder creates each dictionary entry one code later than the
          // encoder. Keep the current width for that extra emitted code.
          if (nextCode === (1 << codeSize) + 1 && codeSize < 12) codeSize += 1;
        } else {
          writeCode(clearCode);
          reset();
        }
        prefix = suffix;
      }
      writeCode(prefix);
    }
    writeCode(endCode);
    if (bitCount > 0) output.push(bitBuffer & 255);
    return output;
  }

  class GifWriter {
    constructor(width, height) {
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 65535 || height > 65535) {
        throw new TypeError("GifWriter dimensions must be positive integers up to 65535");
      }
      this.width = width;
      this.height = height;
      this.frames = [];
    }

    addFrame(imageData, delayMs) {
      if (!imageData || imageData.width !== this.width || imageData.height !== this.height || !imageData.data || imageData.data.length !== this.width * this.height * 4) {
        throw new TypeError("Frame must be ImageData matching the GIF dimensions");
      }
      const delay = Number.isFinite(delayMs) ? Math.max(20, Math.round(delayMs)) : 100;
      this.frames.push({ data: imageData, delay });
      return this;
    }

    finish() {
      if (this.frames.length === 0) throw new Error("Add at least one frame before finishing the GIF");
      let hasTransparency = false;
      for (const frame of this.frames) {
        const rgba = frame.data.data;
        for (let i = 3; i < rgba.length; i += 4) {
          if (rgba[i] < 128) {
            hasTransparency = true;
            break;
          }
        }
        if (hasTransparency) break;
      }

      const palette = buildPalette(this.frames, hasTransparency);
      const lookup = buildColorLookup(palette, hasTransparency);
      const gif = new ByteBuffer();
      gif.text("GIF89a");
      gif.word(this.width);
      gif.word(this.height);
      gif.byte(0xf7);
      gif.byte(0);
      gif.byte(0);
      for (const color of palette) gif.append(color);

      gif.byte(0x21);
      gif.byte(0xff);
      gif.byte(11);
      gif.text("NETSCAPE2.0");
      gif.byte(3);
      gif.byte(1);
      gif.word(0);
      gif.byte(0);

      for (const frame of this.frames) {
        gif.byte(0x21);
        gif.byte(0xf9);
        gif.byte(4);
        gif.byte(hasTransparency ? 9 : 0);
        gif.word(Math.max(2, Math.round(frame.delay / 10)));
        gif.byte(TRANSPARENT_INDEX);
        gif.byte(0);

        gif.byte(0x2c);
        gif.word(0);
        gif.word(0);
        gif.word(this.width);
        gif.word(this.height);
        gif.byte(0);
        gif.byte(8);
        gif.blocks(lzwEncode(indexFrame(frame.data, lookup, hasTransparency)));
      }

      gif.byte(0x3b);
      const blob = new Blob([Uint8Array.from(gif.bytes)], { type: "image/gif" });
      this.frames.length = 0;
      return blob;
    }
  }

  global.GifWriter = GifWriter;
})(typeof window === "undefined" ? globalThis : window);
