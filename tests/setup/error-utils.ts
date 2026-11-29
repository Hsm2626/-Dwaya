// React Native's global ErrorUtils, as a fake: records what the previous handler received.
const calls: unknown[] = [];
let handler: (e: unknown, fatal?: boolean) => void = (e) => calls.push(e);
(globalThis as unknown as { ErrorUtils: unknown }).ErrorUtils = {
  getGlobalHandler: () => handler,
  setGlobalHandler: (h: typeof handler) => {
    handler = h;
  },
};
(globalThis as unknown as { __ERROR_CALLS: unknown[] }).__ERROR_CALLS = calls;
export {};
