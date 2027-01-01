/** Kept apart from the chat's translations so widget.js stays small. */
const text: Record<string, [open: string, close: string, frame: string]> = {
  en: ["Chat with us", "Close chat", "Chat window"],
  es: ["Chatea con nosotros", "Cerrar chat", "Ventana de chat"],
  fr: ["Discuter avec nous", "Fermer le chat", "Fenêtre de chat"],
  de: ["Chatten Sie mit uns", "Chat schließen", "Chatfenster"],
  pt: ["Fale conosco", "Fechar chat", "Janela de chat"],
};

export function launcherText(setting: string, browser: readonly string[]) {
  const code = [setting, ...browser.map((l) => l.slice(0, 2).toLowerCase())].find((l) => l in text) ?? "en";
  const [open, close, frame] = text[code];
  return { open, close, frame };
}
