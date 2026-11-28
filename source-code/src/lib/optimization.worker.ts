import { optimizeScenarios } from "../domain/optimization";
self.onmessage = (event) => {
  try {
    self.postMessage({
      result: optimizeScenarios(event.data.config, event.data.options),
    });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
};
