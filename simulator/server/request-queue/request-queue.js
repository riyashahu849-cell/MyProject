export function createRequestQueue() {
  const items = [];
  return {
    push(item) {
      items.push(item);
    },
    shift() {
      return items.shift();
    },
    drain() {
      return items.splice(0, items.length);
    },
    get length() {
      return items.length;
    },
    toArray() {
      return [...items];
    },
  };
}

