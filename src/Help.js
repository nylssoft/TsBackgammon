const help = {
    de: `<h2>Hilfe für Backgammon</h2>
<h3>Regeln</h3>
<p>Eine ausführliche Anleitung findest du im <a href="https://www.bkgm.com/rules/German/rules.html" class="external" target="_blank" rel="noopener noreferrer">Backgammon-Regelwerk</a>.
Mehr über die Geschichte des Spiels erfährst du auf <a href="https://de.wikipedia.org/wiki/Backgammon" class="external" target="_blank" rel="noopener noreferrer">Wikipedia</a>.</p>
<p>Zu Beginn würfeln beide Spieler jeweils mit einem Würfel. Wer die höhere Zahl würfelt, beginnt und verwendet beide Zahlen für den ersten Zug. Bei Gleichstand wird erneut gewürfelt. Danach wird abwechselnd mit zwei Würfeln gewürfelt.</p>
<p>Die beiden Augenzahlen werden nach Möglichkeit beide gezogen. Bei einem Pasch wird die gewürfelte Zahl viermal verwendet. Ein einzelner gegnerischer Stein kann geschlagen werden und kommt auf die Bar in der Brettmitte. Eigene Steine auf der Bar müssen zuerst wieder ins Spiel gebracht werden.</p>
<p>Du ziehst deine Steine über das Brett in dein Heimfeld unten rechts. Sind alle eigenen Steine dort, kannst du sie abtragen. Wer zuerst alle eigenen Steine abgetragen hat, gewinnt.</p>
<h3>Bedienung</h3>
<p>Wähle ein Computerspiel oder ein Mehrspielerspiel. Zum Würfeln drücke „Würfeln“ oder klicke auf das Würfelbild in der Brettmitte.</p>
<p>Wähle einen beweglichen Stein und anschließend eines der markierten Zielfelder. Erneutes Antippen des ausgewählten Steins hebt die Auswahl auf; ein anderer beweglicher Stein kann ebenfalls ausgewählt werden. Ist dessen Feld zugleich ein gültiges Ziel, wird stattdessen der Zug ausgeführt. Alternativ kannst du einen Stein mit der Maus oder per Berührung zum Ziel ziehen.</p>
<p>Zum Abtragen wähle einen Stein und tippe oder klicke rechts neben das Brett. Mit der Maus kannst du den Stein auch doppelklicken. Wenn kein Zug möglich ist, drücke „Weiter“.</p>
<p>Auf kleinen Bildschirmen kannst du mit „Spielbrett vergrößern“ die Felder vergrößern. Wische dann, um das Brett zu verschieben, und tippe, um zu ziehen.</p>`,
    en: `<h2>Backgammon help</h2>
<h3>Rules</h3>
<p>For detailed instructions, see the <a href="https://bkgm.com/rules.html" class="external" target="_blank" rel="noopener noreferrer">backgammon rules</a>.
Read more about the game's history on <a href="https://en.wikipedia.org/wiki/Backgammon" class="external" target="_blank" rel="noopener noreferrer">Wikipedia</a>.</p>
<p>At the start, each player rolls one die. The player with the higher number goes first, using both numbers for the opening move. If the numbers are equal, both players roll again. After that, players take turns rolling two dice.</p>
<p>Both dice must be played if possible. When you roll doubles, play the number four times. A single opposing checker can be hit and placed on the bar in the middle of the board. Your checkers on the bar must re-enter the board before any other move.</p>
<p>Move your checkers around the board towards your home board at the bottom right. Once all your checkers are there, you can bear them off. The first player to bear off all their checkers wins.</p>
<h3>Controls</h3>
<p>Choose a computer game or multiplayer. To roll, press “Roll dice” or click the dice image in the middle of the board.</p>
<p>Select a movable checker, then select a highlighted destination. Select the same checker again to cancel, or select another movable checker to change your selection. If that point is also a legal destination, the move is made instead. You can also drag a checker to its destination with a mouse or touch.</p>
<p>To bear off, select a checker and tap or click to the right of the board. You can also double-click the checker with a mouse. If no move is possible, press “Continue”.</p>
<p>On a small screen, use “Zoom board” to enlarge the points. Swipe to pan the board and tap to move.</p>`,
};

export const getHelpText = (locale) => locale.toLowerCase().startsWith("de") ? help.de : help.en;
