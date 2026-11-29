(function () {
  const PREFIX = 'rec:';
  const SETTING_PREFIX = 'ui:'; // per-page on/off, kept apart from records so it never appears in the library

  function createStore(area) {
    const key = url => PREFIX + globalThis.PN.normalizeUrl(url);
    const settingKey = url => SETTING_PREFIX + globalThis.PN.normalizeUrl(url);
    return {
      async get(url) {
        const k = key(url);
        const out = await area.get(k);
        return out[k] ? globalThis.PN.migrateRecord(out[k]) : null;
      },
      async put(record) {
        await area.set({ [key(record.url)]: record });
      },
      async remove(url) {
        await area.remove([key(url), settingKey(url)]);
      },
      async getSetting(url) {
        const k = settingKey(url);
        const out = await area.get(k);
        return out[k] || null;
      },
      async setSetting(url, value) {
        await area.set({ [settingKey(url)]: value });
      },
      async list() {
        const all = await area.get(null);
        return Object.keys(all).filter(k => k.startsWith(PREFIX)).map(k => globalThis.PN.migrateRecord(all[k]));
      },
    };
  }

  const PN = (globalThis.PN = globalThis.PN || {});
  Object.assign(PN, { createStore });
  if (typeof module !== 'undefined') module.exports = PN;
})();
