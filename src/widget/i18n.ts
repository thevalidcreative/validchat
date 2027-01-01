import type { Language } from "../lib/settings";

const en = {
  close: "Close chat",
  online: "We're here now",
  away: "We'll reply as soon as we can",
  closed: "We're closed right now",
  opens: "Back {time}",
  greeting: "Hi! How can we help?",
  awayDefault: "Leave your email and a message, and we'll write back.",
  chat: "Chat",
  help: "Help",
  search: "Search help articles",
  noArticles: "Nothing matches that search.",
  back: "Back to articles",
  write: "Write a message",
  send: "Send",
  attach: "Attach a file",
  removeFile: "Remove {name}",
  name: "Your name",
  email: "Your email",
  emailWhy: "So we can reply if you leave this page.",
  optional: "optional",
  save: "Save",
  skip: "Skip",
  typing: "{name} is typing",
  typingAnon: "Typing",
  sending: "Sending",
  sent: "Sent",
  seen: "Seen",
  failed: "Not sent",
  retry: "Try again",
  discard: "Discard",
  reconnecting: "Connection lost. Trying again…",
  resolved: "This chat was closed. Write again to reopen it, or start a new one.",
  startNew: "Start a new chat",
  rate: "How did we do?",
  rateStar: "{n} out of 5",
  rateComment: "Anything to add?",
  thanks: "Thanks for the feedback.",
  consent: "Before you start: this chat is stored so the team can reply to you.",
  privacy: "Privacy policy",
  accept: "I agree",
  deleteData: "Delete my chat and details",
  deleteConfirm: "Delete this chat and your details for good?",
  deleteYes: "Delete",
  cancel: "Cancel",
  deleted: "Your chat and details were deleted.",
  older: "Show earlier messages",
  loading: "Loading chat",
  error: "The chat couldn't load.",
  badEmail: "Enter an email like name@example.com",
  newTab: "opens in a new tab",
  you: "You",
  team: "Team",
  menu: "Options",
};
export type Strings = typeof en;

const es: Strings = {
  close: "Cerrar chat", online: "Estamos disponibles", away: "Responderemos lo antes posible",
  closed: "Ahora estamos cerrados", opens: "Volvemos {time}", greeting: "¡Hola! ¿En qué podemos ayudarte?", awayDefault: "Déjanos tu correo y un mensaje, y te responderemos.",
  chat: "Chat", help: "Ayuda", search: "Buscar en la ayuda", noArticles: "No hay resultados para esa búsqueda.", back: "Volver a los artículos",
  write: "Escribe un mensaje", send: "Enviar", attach: "Adjuntar un archivo", removeFile: "Quitar {name}", name: "Tu nombre", email: "Tu correo",
  emailWhy: "Para poder responderte si sales de esta página.", optional: "opcional", save: "Guardar", skip: "Omitir", typing: "{name} está escribiendo", typingAnon: "Escribiendo",
  sending: "Enviando", sent: "Enviado", seen: "Visto", failed: "No enviado", retry: "Reintentar", discard: "Descartar", reconnecting: "Sin conexión. Reintentando…",
  resolved: "Este chat se cerró. Escribe para reabrirlo o empieza uno nuevo.", startNew: "Empezar un chat nuevo", rate: "¿Qué tal lo hicimos?", rateStar: "{n} de 5",
  rateComment: "¿Quieres añadir algo?", thanks: "Gracias por tu opinión.", consent: "Antes de empezar: guardamos este chat para que el equipo pueda responderte.",
  privacy: "Política de privacidad", accept: "Acepto", deleteData: "Eliminar mi chat y mis datos", deleteConfirm: "¿Eliminar este chat y tus datos para siempre?",
  deleteYes: "Eliminar", cancel: "Cancelar", deleted: "Tu chat y tus datos se han eliminado.", older: "Ver mensajes anteriores", loading: "Cargando chat",
  error: "No se pudo cargar el chat.", badEmail: "Escribe un correo como nombre@ejemplo.com", newTab: "se abre en una pestaña nueva", you: "Tú", team: "Equipo", menu: "Opciones",
};
const fr: Strings = {
  close: "Fermer le chat", online: "Nous sommes disponibles", away: "Nous répondrons dès que possible",
  closed: "Nous sommes fermés", opens: "De retour {time}", greeting: "Bonjour ! Comment pouvons-nous vous aider ?", awayDefault: "Laissez votre e-mail et un message, nous vous répondrons.",
  chat: "Chat", help: "Aide", search: "Rechercher dans l'aide", noArticles: "Aucun résultat pour cette recherche.", back: "Retour aux articles",
  write: "Écrivez un message", send: "Envoyer", attach: "Joindre un fichier", removeFile: "Retirer {name}", name: "Votre nom", email: "Votre e-mail",
  emailWhy: "Pour vous répondre si vous quittez cette page.", optional: "facultatif", save: "Enregistrer", skip: "Passer", typing: "{name} écrit", typingAnon: "Écrit",
  sending: "Envoi", sent: "Envoyé", seen: "Vu", failed: "Non envoyé", retry: "Réessayer", discard: "Supprimer", reconnecting: "Connexion perdue. Nouvel essai…",
  resolved: "Ce chat est terminé. Écrivez pour le rouvrir ou commencez-en un nouveau.", startNew: "Nouveau chat", rate: "Comment était notre aide ?", rateStar: "{n} sur 5",
  rateComment: "Quelque chose à ajouter ?", thanks: "Merci pour votre avis.", consent: "Avant de commencer : ce chat est conservé pour que l'équipe puisse vous répondre.",
  privacy: "Politique de confidentialité", accept: "J'accepte", deleteData: "Supprimer mon chat et mes données", deleteConfirm: "Supprimer définitivement ce chat et vos données ?",
  deleteYes: "Supprimer", cancel: "Annuler", deleted: "Votre chat et vos données ont été supprimés.", older: "Voir les messages précédents", loading: "Chargement du chat",
  error: "Le chat n'a pas pu se charger.", badEmail: "Saisissez un e-mail comme nom@exemple.com", newTab: "s'ouvre dans un nouvel onglet", you: "Vous", team: "Équipe", menu: "Options",
};
const de: Strings = {
  close: "Chat schließen", online: "Wir sind jetzt da", away: "Wir antworten so bald wie möglich",
  closed: "Wir haben gerade geschlossen", opens: "Wieder da {time}", greeting: "Hallo! Wie können wir helfen?", awayDefault: "Hinterlassen Sie Ihre E-Mail und eine Nachricht, wir melden uns.",
  chat: "Chat", help: "Hilfe", search: "Hilfeartikel durchsuchen", noArticles: "Keine Treffer für diese Suche.", back: "Zurück zu den Artikeln",
  write: "Nachricht schreiben", send: "Senden", attach: "Datei anhängen", removeFile: "{name} entfernen", name: "Ihr Name", email: "Ihre E-Mail",
  emailWhy: "Damit wir antworten können, wenn Sie die Seite verlassen.", optional: "optional", save: "Speichern", skip: "Überspringen", typing: "{name} schreibt", typingAnon: "Schreibt",
  sending: "Wird gesendet", sent: "Gesendet", seen: "Gelesen", failed: "Nicht gesendet", retry: "Erneut versuchen", discard: "Verwerfen", reconnecting: "Verbindung verloren. Neuer Versuch…",
  resolved: "Dieser Chat wurde beendet. Schreiben Sie erneut oder starten Sie einen neuen.", startNew: "Neuen Chat starten", rate: "Wie war unsere Hilfe?", rateStar: "{n} von 5",
  rateComment: "Möchten Sie etwas ergänzen?", thanks: "Danke für Ihre Rückmeldung.", consent: "Vorab: Dieser Chat wird gespeichert, damit das Team Ihnen antworten kann.",
  privacy: "Datenschutzerklärung", accept: "Ich stimme zu", deleteData: "Meinen Chat und meine Daten löschen", deleteConfirm: "Diesen Chat und Ihre Daten endgültig löschen?",
  deleteYes: "Löschen", cancel: "Abbrechen", deleted: "Ihr Chat und Ihre Daten wurden gelöscht.", older: "Frühere Nachrichten zeigen", loading: "Chat wird geladen",
  error: "Der Chat konnte nicht geladen werden.", badEmail: "Geben Sie eine E-Mail wie name@beispiel.de ein", newTab: "öffnet in neuem Tab", you: "Sie", team: "Team", menu: "Optionen",
};
const pt: Strings = {
  close: "Fechar chat", online: "Estamos disponíveis", away: "Responderemos assim que possível",
  closed: "Estamos fechados agora", opens: "Voltamos {time}", greeting: "Olá! Como podemos ajudar?", awayDefault: "Deixe seu e-mail e uma mensagem, e responderemos.",
  chat: "Chat", help: "Ajuda", search: "Buscar artigos de ajuda", noArticles: "Nada corresponde a essa busca.", back: "Voltar aos artigos",
  write: "Escreva uma mensagem", send: "Enviar", attach: "Anexar um arquivo", removeFile: "Remover {name}", name: "Seu nome", email: "Seu e-mail",
  emailWhy: "Para respondermos se você sair desta página.", optional: "opcional", save: "Salvar", skip: "Pular", typing: "{name} está digitando", typingAnon: "Digitando",
  sending: "Enviando", sent: "Enviado", seen: "Visto", failed: "Não enviado", retry: "Tentar de novo", discard: "Descartar", reconnecting: "Conexão perdida. Tentando de novo…",
  resolved: "Este chat foi encerrado. Escreva para reabrir ou comece outro.", startNew: "Começar um novo chat", rate: "Como foi nosso atendimento?", rateStar: "{n} de 5",
  rateComment: "Quer acrescentar algo?", thanks: "Obrigado pela avaliação.", consent: "Antes de começar: este chat é guardado para que a equipe possa responder.",
  privacy: "Política de privacidade", accept: "Concordo", deleteData: "Excluir meu chat e meus dados", deleteConfirm: "Excluir este chat e seus dados para sempre?",
  deleteYes: "Excluir", cancel: "Cancelar", deleted: "Seu chat e seus dados foram excluídos.", older: "Ver mensagens anteriores", loading: "Carregando chat",
  error: "Não foi possível carregar o chat.", badEmail: "Digite um e-mail como nome@exemplo.com", newTab: "abre em nova aba", you: "Você", team: "Equipe", menu: "Opções",
};

const all: Record<Language, Strings> = { en, es, fr, de, pt };

export function pickLanguage(setting: string, browser: readonly string[]): Language {
  if (setting in all) return setting as Language;
  for (const tag of browser) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code in all) return code as Language;
  }
  return "en";
}

export const strings = (language: Language) => all[language];
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ""));
