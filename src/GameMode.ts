const messages = {
    en: {
        choose: "Choose how to play",
        multiplayer: "Multiplayer",
        computerDescription: "Play against a computer player. No login required.",
        multiplayerDescription: "Join a game with another player. A player name is required.",
    },
    de: {
        choose: "Wähle, wie du spielen möchtest",
        multiplayer: "Mehrspieler",
        computerDescription: "Spiele gegen einen Computer-Spieler. Keine Anmeldung erforderlich.",
        multiplayerDescription: "Spiele mit einem anderen Spieler. Ein Spielername ist erforderlich.",
    },
};

export function gameModeMessage(key: keyof typeof messages.en, locale: string): string {
    return messages[locale.toLowerCase().startsWith("de") ? "de" : "en"][key];
}
