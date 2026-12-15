import { onBeforeUnmount, shallowRef, ref, watch } from "vue";

// Invalidate out-of-date replies immediately, and coalesce slider events.
// The state check covers every step. Moving the cursor does not rerun it.
export function useVerification(getDesign, getTask = () => "normal") {
  const result = shallowRef(null),
    error = ref("");
  let worker,
    serial = 0,
    timer;
  function dispose() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }
  function fail(reason) {
    dispose();
    error.value = reason || "Browser verification unavailable.";
  }
  watch(
    [
      () => JSON.stringify({ ...getDesign(), ...(getTask() === "operator" ? {} : { step: 0, observe: [] }) }),
      getTask,
    ],
    ([json, task]) => {
      clearTimeout(timer);
      const id = ++serial;
      error.value = "";
      result.value = null;
      if (!task) return;
      timer = setTimeout(() => {
        try {
          if (!worker) {
            worker = new Worker(new URL("./verification.worker.js", import.meta.url), { type: "module" });
            worker.onmessage = ({ data }) => {
              if (data.id !== serial) return;
              if (data.error) fail(data.error);
              else result.value = data.result;
            };
            worker.onerror = (event) => fail(event.message);
          }
          worker.postMessage({ id, json, task });
        } catch (e) {
          fail(e.message);
        }
      }, 60);
    },
    { immediate: true }
  );
  onBeforeUnmount(dispose);
  return { result, error };
}
