// Takes memory the way a slicer does, piece by piece, until the phone says no. Every piece is filled with noise, because a
// phone squeezes memory that is empty or all the same, and that would not count.

const PIECE = 1024; // pages of 64 KB, together 64 MB
let memory;

self.onmessage = ({ data }) => self.postMessage(data === 'open' ? open() : fill());

/** A slicer says at the start how far its memory may ever grow, in GB. Not every phone accepts a high number. */
function open() {
  const shared = !!self.crossOriginIsolated;
  for (const most of [4, 3, 2.5, 2, 1.5, 1, 0.5]) {
    try {
      memory = new WebAssembly.Memory({ initial: 1, maximum: most * 16384, shared });
      return { shared, most };
    } catch {
      // The next one is smaller.
    }
  }
  return { shared, most: 0 };
}

function fill() {
  const from = memory.buffer.byteLength;
  try {
    memory.grow(PIECE);
  } catch {
    return false;
  }
  const words = new Uint32Array(memory.buffer, from);
  let x = from | 1;
  for (let i = 0; i < words.length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    words[i] = x;
  }
  return true;
}
