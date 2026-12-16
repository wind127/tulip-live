import { makeScore } from './score.js';
self.onmessage = ({ data }) => {
  const samples = makeScore(data.id);
  self.postMessage({ id: data.id, samples }, [samples.buffer]);
};
