// ZoxyCodeMax runs natively in the Android app; this is the bridge to it
let pending;
window.zoxyMax = (type, value) => {
  if (type === "progress") pending?.progress(Number(value) / 100);
  else if (type === "text") pending?.text(value);
  else if (type === "error") pending?.reject(new Error(value));
  else pending?.resolve(value);
};
function call(start, handlers) {
  if (!window.ZoxyAndroid) return Promise.reject(new Error("ZoxyCodeMax works only in the Android app"));
  return new Promise((resolve, reject) => {
    pending = { resolve, reject, ...handlers };
    start(window.ZoxyAndroid, window.ZOXY_KEY);
  });
}
export const loadMax = (progress) => call((app, key) => app.maxLoad(key), { progress });
export const askMax = (messages, text) => call((app, key) => app.maxAsk(key, JSON.stringify(messages)), { text });
export const stopMax = () => window.ZoxyAndroid?.maxStop(window.ZOXY_KEY);
