import "@testing-library/jest-dom";

// jsdom doesn't measure layout, but Mantine still needs these browser methods to exist.
class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

global.ResizeObserver = ResizeObserver;
if (typeof Element !== "undefined") Element.prototype.scrollIntoView = () => {};
