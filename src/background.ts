// background.ts — MV3 event page. M0 only announces itself; menus, the
// auto-scan and badges arrive in M1–M3. Keep no state in globals here: the
// event page may be unloaded at any time.

messenger.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  const { version } = messenger.runtime.getManifest();
  console.info(`[steganograph] ${reason} → ${version}${previousVersion ? ` (from ${previousVersion})` : ""}`);
});

export {};
