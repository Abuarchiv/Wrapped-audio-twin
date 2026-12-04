import type { Locale } from '../domain/locales.ts';

export const SPOTIFY_TEXT = {
  en: {
    signIn: 'Sign in with Spotify', connect: 'Connect Spotify', disconnect: 'Disconnect Spotify',
    error: 'Spotify sign-in could not be completed. Try again.', conflict: 'This Spotify account or card is already connected.',
    pending: 'Signed in with Spotify. Save a card to connect it to your account.',
    linkError: 'Your card was saved. You can connect Spotify from your card settings.',
  },
  de: {
    signIn: 'Mit Spotify anmelden', connect: 'Spotify verbinden', disconnect: 'Spotify trennen',
    error: 'Die Anmeldung mit Spotify ist fehlgeschlagen. Versuch es erneut.', conflict: 'Dieses Spotify-Konto oder diese Karte ist bereits verbunden.',
    pending: 'Du bist bei Spotify angemeldet. Speichere eine Karte, um sie mit deinem Konto zu verbinden.',
    linkError: 'Deine Karte ist gespeichert. Du kannst Spotify in den Karteneinstellungen verbinden.',
  },
  es: {
    signIn: 'Iniciar sesión con Spotify', connect: 'Conectar Spotify', disconnect: 'Desconectar Spotify',
    error: 'No se pudo iniciar sesión con Spotify. Vuelve a intentarlo.', conflict: 'Esta cuenta de Spotify o esta tarjeta ya está conectada.',
    pending: 'Has iniciado sesión en Spotify. Guarda una tarjeta para vincularla a tu cuenta.',
    linkError: 'Tu tarjeta se ha guardado. Puedes conectar Spotify desde los ajustes de tu tarjeta.',
  },
  pt: {
    signIn: 'Entrar com Spotify', connect: 'Vincular Spotify', disconnect: 'Desvincular Spotify',
    error: 'Não foi possível entrar com Spotify. Tente novamente.', conflict: 'Esta conta do Spotify ou este cartão já está vinculado.',
    pending: 'Você entrou no Spotify. Salve um cartão para vinculá-lo à sua conta.',
    linkError: 'Seu cartão foi salvo. Você pode vincular o Spotify nas configurações do cartão.',
  },
  fr: {
    signIn: 'Se connecter avec Spotify', connect: 'Associer Spotify', disconnect: 'Dissocier Spotify',
    error: 'La connexion avec Spotify a échoué. Réessayez.', conflict: 'Ce compte Spotify ou cette carte est déjà associé.',
    pending: 'Vous êtes connecté à Spotify. Enregistrez une carte pour l’associer à votre compte.',
    linkError: 'Votre carte est enregistrée. Vous pouvez associer Spotify dans les paramètres de votre carte.',
  },
} satisfies Record<Locale, Record<'signIn' | 'connect' | 'disconnect' | 'error' | 'conflict' | 'pending' | 'linkError', string>>;
