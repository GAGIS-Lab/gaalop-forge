import { verifyCircuit, verifyOperator } from "./qcaVerification.js";
import { parseVisual } from "./circuitDesign.js";
self.onmessage = ({ data: { id, json, task } }) => {
  try {
    const design = parseVisual(json);
    const result = task === "operator" ? verifyOperator(design) : verifyCircuit(design, task);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
