export function createCounter(start = 0) {
  let value = start;
  return {
    value() {
      return value;
    },
    add(amount: number) {
      value += amount;
      return value;
    },
  };
}
