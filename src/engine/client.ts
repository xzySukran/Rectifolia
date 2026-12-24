import type { EngineApi } from './worker';
import EngineWorker from './worker?worker&inline';

const worker = new EngineWorker();
const waiting = new Map<number, PromiseWithResolvers<unknown>>();
let sequence = 0;

worker.onmessage = ({ data: { id, result, problem } }) => {
  const job = waiting.get(id);
  waiting.delete(id);
  if (problem) job?.reject(new Error(`${problem.title}: ${problem.detail}`, { cause: problem }));
  else job?.resolve(result);
};

/** Panggil mesin di worker seperti fungsi async biasa: `await engine.render(page, 1300)`. */
export const engine = new Proxy({} as EngineApi, {
  get:
    (_, method) =>
    (...args: unknown[]) => {
      const job = Promise.withResolvers<unknown>();
      waiting.set(++sequence, job);
      worker.postMessage(
        { id: sequence, method, args },
        args.filter((a) => a instanceof ImageBitmap),
      );
      return job.promise;
    },
});
