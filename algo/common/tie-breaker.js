export function createRotatingTieBreaker() {
  let cursor = 0;
  return {
    choose(items) {
      if (!items.length) return undefined;
      const choice = items[cursor % items.length];
      cursor = (cursor + 1) % Number.MAX_SAFE_INTEGER;
      return choice;
    },
    reset() {
      cursor = 0;
    },
  };
}

