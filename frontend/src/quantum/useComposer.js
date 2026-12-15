import { computed, reactive, ref, watch } from "vue";
import { example, generate, parseVisual, zero } from "./circuitDesign.js";
import { quantumLanguages } from "./languages.js";

const key = "quantum-gaalop-visual-v2";
export function useComposer() {
  const design = ref(example());
  const settings = reactive({
    functionName: "qca_state",
    codegenPlugins: "JAVA",
    outputMode: "CODE_AND_VISUALIZATION",
  });
  const history = ref([]);
  const version = ref(0);
  const warning = ref("");
  const generated = computed(() => generate(design.value));
  const form = computed(() => ({ ...settings, algebraDimension: design.value.qubits, ...generated.value.script }));
  // Inspecting another step is not a circuit edit. Returned states remain usable by name.
  const identity = computed(() =>
    JSON.stringify([
      settings,
      design.value.qubits,
      generated.value.script.optimizeCode,
      generated.value.script.variableAssignments,
      design.value.observe,
    ])
  );
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      design.value = parseVisual(JSON.stringify(saved.design));
      if (quantumLanguages.some((x) => x.value === saved.settings?.codegenPlugins))
        settings.codegenPlugins = saved.settings.codegenPlugins;
      if (["CODE_AND_VISUALIZATION", "CODE_ONLY", "VISUALIZATION_ONLY"].includes(saved.settings?.outputMode))
        settings.outputMode = saved.settings.outputMode;
      if (typeof saved.settings?.functionName === "string") settings.functionName = saved.settings.functionName;
    }
  } catch {
    warning.value = "Could not restore visual draft. Use Import design to load a copy.";
  }
  watch(
    [settings, design],
    () => {
      try {
        localStorage.setItem(key, JSON.stringify({ settings, design: design.value }));
      } catch {
        warning.value = "Local storage unavailable. Export the design before leaving.";
      }
    },
    { deep: true }
  );
  let last = "",
    time = 0;
  function edit(change, group = "", replacing = false) {
    const now = Date.now();
    if (!group || group !== last || now - time > 450) {
      history.value.push(JSON.stringify(design.value));
      if (history.value.length > 60) history.value.shift();
    }
    time = now;
    last = group;
    change(design.value);
    if (!replacing && !design.value.gameAngles) design.value.name = "custom";
  }
  function replace(next) {
    edit(
      () => {
        design.value = next;
      },
      "",
      true
    );
    version.value++;
  }
  function undo() {
    if (history.value.length) {
      design.value = JSON.parse(history.value.pop());
      last = "";
      version.value++;
    }
  }
  function resize(n) {
    const d = design.value;
    if (n === d.qubits || d.gameAngles) return;
    const dropped = d.gates.filter(([, t, c]) => t > n || c > n).length;
    if (
      n < d.qubits &&
      !window.confirm(
        "Remove " +
          (d.qubits - n) +
          " input wire(s) and " +
          dropped +
          " gate(s)? Undo restores the previous design."
      )
    )
      return;
    edit((d) => {
      const pinned = d.observe.map((step) => d.gates[step - 1]);
      d.initial = Array.from({ length: n }, (_, i) => d.initial[i] || zero());
      d.qubits = n;
      d.gates = d.gates.filter(([, t, c]) => t <= n && (!c || c <= n));
      if (dropped) {
        d.observe = pinned.filter((gate) => !gate || d.gates.includes(gate))
          .map((gate) => gate ? d.gates.indexOf(gate) + 1 : 0);
      }
      d.step = d.gates.length;
    });
    version.value++;
  }
  return reactive({
    design,
    settings,
    history,
    version,
    warning,
    generated,
    form,
    identity,
    edit,
    replace,
    undo,
    resize,
  });
}
