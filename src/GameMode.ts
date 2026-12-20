const messages = {
    en: {
        choose: "Choose how to play",
        multiplayer: "Multiplayer",
        computerDescription: "Play against a computer player. No login required.",
        multiplayerDescription: "Join a game with another player. A player name is required.",
        zoomBoard: "Zoom board",
        zoomHint: "Swipe to pan the board; tap to move.",
    },
    de: {
        choose: "Wähle, wie du spielen möchtest",
        multiplayer: "Mehrspieler",
        computerDescription: "Spiele gegen einen Computer-Spieler. Keine Anmeldung erforderlich.",
        multiplayerDescription: "Spiele mit einem anderen Spieler. Ein Spielername ist erforderlich.",
        zoomBoard: "Spielbrett vergrößern",
        zoomHint: "Zum Verschieben wischen; zum Ziehen tippen.",
    },
};

export function gameModeMessage(key: keyof typeof messages.en, locale: string): string {
    return messages[locale.toLowerCase().startsWith("de") ? "de" : "en"][key];
}
