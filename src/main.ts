import { backgammon } from "./Game.js";
import { utils } from "./Platform";

async function start(): Promise<void> {
    try {
        await utils.set_locale();
        backgammon.renderInit();
        void backgammon.pollState();
        window.addEventListener("resize", backgammon.onResize);
    } catch (error) {
        console.error("Backgammon initialization failed:", error);
        const message = document.createElement("p");
        message.className = "alert alert-danger m-3";
        message.setAttribute("role", "alert");
        message.textContent = `Backgammon could not start: ${String(error)}`;
        document.body.appendChild(message);
    }
}

void start();
