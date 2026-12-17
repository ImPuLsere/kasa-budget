// Конфиг из Firebase Console → Project settings → Your apps → Web app (см. README.md).
// Эти значения не секретные: доступ к данным закрывают правила Firestore.
// Пока apiKey пустой, приложение работает только на этом устройстве.
export const cfg = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};

// Адрес своего посредника к банкам (Cloudflare Worker из папки worker/, см. README.md).
// Пусто — раздел «Банки» показывает, как его подключить.
export const bankProxy = '';
