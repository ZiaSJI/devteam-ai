import { createCounter } from "./counter.ts";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

const counter = createCounter();
assert(counter.value() === 0, "starts at 0");
counter.add(2);
assert(counter.value() === 2, "adds");
console.log("ok");
