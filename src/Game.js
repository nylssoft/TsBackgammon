import { controls } from "./Controls";
import { utils, _T } from "./Platform";
import { portalLoginMessage } from "./PortalLogin";
import { gameModeMessage } from "./GameMode";
import { resolveBoardGesture } from "./BoardInteraction";
import { preserveBoardViewport } from "./BoardViewport";
import "bootstrap/dist/css/bootstrap.min.css";
import "./Game.css";

class Sprite {
    constructor(img, w, h) {
        this.image = img;
        this.w = w;
        this.h = h;
        this.x = 0;
        this.y = 0;
        this.rotate = 0;
        this.dx = 1;
        this.dy = 1;
        this.drotate = 1;
        this.lastX = undefined;
        this.lastY = undefined;
        this.lastRotate = undefined;
        this.scale = 1;
    }

    draw(ctx) {
        this.lastX = this.x;
        this.lastY = this.y;
        this.lastRotate = this.rotate;
        ctx.setTransform(this.scale, 0, 0, this.scale, this.x, this.y);
        ctx.rotate(this.rotate * Math.PI / 180);
        ctx.drawImage(this.image, -this.w / 2, -this.h / 2, this.w, this.h);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
}

var backgammon = (() => {

    "use strict";

    // state

    let embedded;

    let ticket;
    let model;
    let pollStateEnabled = false;

    let currentUser;
    let loginError;
    let suppressSavedTicket = false;
    let photos = {};
    let guestMode = false;
    let multiplayerSelected = false;

    let helpDiv;

    let endGameClicked = false;
    let giveUpClicked = false;

    let dirty;

    const colorCheckerWhite = "white";
    const colorCheckerBlack = "darkred";
    const colorCheckerWhiteHighlightItem = "#e0e0e0";
    const colorCheckerBlackHighlightItem = "#e67b7b";
    const colorCheckerWhiteMoveItem = "#a0a0a0";
    const colorCheckerBlackMoveItem = "#dc0707";
    const colorPointLight = "palegreen";
    const colorPointDark = "darkseagreen";
    const colorLightBrown = "navajowhite";
    const colorDarkBrown = "peru";
    const colorShadowLight = "white";
    const colorShadowDark = "black";

    let checkerRadius;
    let pointWidth;
    let pointHeight;
    let borderWidth;
    let borderHeight;
    let checkerOverlay;
    let gapPointHeight;
    let gapCheckers;

    let lastPos;
    let highlightItem;
    let moveItem;
    let pointerStartPos;
    let boardZoomed = false;

    let imageMap = new Map();

    let gameOverSprites = [];
    let gameOverImageData;
    let gameOverDelay = 10;
    let gameOverMaxSpeed = 3;

    let computerGame = false;
    let computerActionCount = 0;
    let computerNoMoveRemaining;
    let computerNoMoveLastFrame;
    let computerFrameTime;
    let computerFrameRemainder = 0;
    let computerMoveData;

    const animateGameOver = (canvas, winner) => {
        const ctx = canvas.getContext("2d");
        addGameOverSprite(canvas, winner);
        if (gameOverImageData) {
            ctx.putImageData(gameOverImageData, 0, 0);
        }
        gameOverImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        gameOverSprites.forEach((sprite) => {
            sprite.rotate = (sprite.rotate + sprite.drotate) % 360;
            if (sprite.drotate < 0) {
                sprite.drotate = 360 + sprite.drotate;
            }
            sprite.x = (sprite.x + sprite.dx) % (canvas.width - pointWidth - borderWidth);
            if (sprite.x < 0) {
                sprite.x = canvas.width - pointWidth - borderWidth;
            }
            sprite.y = (sprite.y + sprite.dy) % canvas.height;
            if (sprite.y < 0) {
                sprite.y = canvas.height;
            }
            sprite.scale = pointWidth < 64 ? pointWidth / 64 : 1;
            sprite.draw(ctx);
        });
    };

    const addGameOverSprite = (canvas, winner) => {
        if (gameOverSprites.length < 15) {
            gameOverDelay -= 1;
            if (gameOverDelay <= 0) {
                gameOverDelay = 10;
                const img = winner ? imageMap.get("winner") : imageMap.get("looser");
                const sprite = new Sprite(img, 32, 32);
                sprite.x = Math.floor(Math.random() * (canvas.width - pointWidth - borderWidth - 16)) + 16;
                sprite.y = 0;
                sprite.dx = winner ? Math.random() * gameOverMaxSpeed * 2 + 1 : 0;
                if (sprite.dx > gameOverMaxSpeed) {
                    sprite.dx = gameOverMaxSpeed - sprite.dx + 2;
                }
                sprite.dy = winner ? Math.random() * gameOverMaxSpeed * 2 + 1 : Math.random() * gameOverMaxSpeed + 1;
                if (sprite.dy > gameOverMaxSpeed) {
                    sprite.dy = gameOverMaxSpeed - sprite.dy + 2;
                }
                sprite.drotate = winner ? Math.random() * gameOverMaxSpeed * 2 + 1 : 0;
                if (sprite.drotate > gameOverMaxSpeed) {
                    sprite.drotate = gameOverMaxSpeed - sprite.drotate + 2;
                }
                gameOverSprites.push(sprite);
            }
        }
    };

    // helper

    const handleError = (err) => {
        console.error(err);
        let error = document.getElementById("game-error");
        if (!error) {
            error = controls.create(document.body, "p", "text-warning mt-3");
            error.id = "game-error";
            error.setAttribute("role", "alert");
        }
        error.textContent = String(err);
        utils.remove_session_storage("backgammonstate");
        endGameClicked = false;
        giveUpClicked = false;
        enablePollState();
    };

    const clearTicket = () => {
        ticket = undefined;
        utils.remove_session_storage("backgammonticket");
        utils.remove_local_storage("backgammonticket");
    };

    const setTicket = (t) => {
        ticket = t;
        utils.set_session_storage("backgammonticket", t);
        utils.set_local_storage("backgammonticket", t);
    };

    const getTicket = () => {
        let t = utils.get_session_storage("backgammonticket");
        if (!t) {
            t = utils.get_local_storage("backgammonticket");
            if (t) {
                utils.set_session_storage("backgammonticket", t);
            }
        }
        return t;
    };

    const getState = () => {
        return utils.get_session_storage("backgammonstate");
    };

    const setState = (state) => {
        utils.set_session_storage("backgammonstate", state);
    };

    const enablePollState = () => {
        if (!pollStateEnabled && !helpDiv?.open && !computerGame) {
            if (utils.is_debug()) utils.debug("POLL STATE ENABLED.");
            pollStateEnabled = true;
        }
    };

    const disablePollState = () => {
        if (pollStateEnabled) {
            if (utils.is_debug()) utils.debug("POLL STATE DISABLED.");
            pollStateEnabled = false;
        }
    };

    const isPlaying = (m) => {
        m = m || model;
        return m && m.board && !m.board.gameOver;
    };

    const isActivePlayer = (m) => {
        m = m || model;
        return m && m.board && m.currentUser && m.currentUser.name === getActivePlayer(m);
    };

    const isBlackPlayer = (m) => {
        m = m || model;
        return m && m.currentUser && m.board && m.currentUser.name === m.board.blackPlayer;
    };

    const hasRolledDice = (m) => {
        m = m || model;
        return m && m.board && m.board.currentRollNumbers.length > 0;
    };

    const canRollDice = (m) => {
        m = m || model;
        if (m && m.board && !m.board.gameOver) {
            if (!m.board.gameStarted) {
                return m.currentUser && !m.board.hasStartRoll;
            }
            return isActivePlayer(m) && m.board.currentRollNumbers.length == 0;
        }
        return false;
    };

    const getOpponentPlayer = (m) => {
        m = m || model;
        if (isBlackPlayer(m)) {
            return m.board.whitePlayer;
        }
        return m.board.blackPlayer;
    };

    const getActivePlayer = (m) => {
        m = m || model;
        if (m.board.currentColor === "B") {
            return m.board.blackPlayer;
        }
        else if (m.board.currentColor === "W") {
            return m.board.whitePlayer;
        }
        return undefined;
    };

    const setActive = (isActive) => {
        if (!embedded) {
            document.body.className = `bg-success ${isActive ? "bg-opacity-75" : "bg-opacity-25"} text-body p-2 p-md-3`;
        }
        const canvas = document.getElementById("player-canvas-id");
        if (canvas) {
            canvas.classList.toggle("d-none", !isActive);
        }
    };

    const getStateMessage = () => {
        let isActive = false;
        let msg = "";
        const pConfirmNextGame = document.getElementById("confirmnextgame");
        controls.removeAllChildren(pConfirmNextGame);
        if (model && model.board) {
            if (model.board.gameOver) {
                if (model.currentUser && model.currentUser.name === model.board.winner) {
                    msg = _T("INFO_YOU_HAVE_WON");
                }
                else {
                    msg = _T("INFO_HAS_WON_1", model.board.winner);
                }
                if (model.board.backgammon) {
                    msg += " " + _T("INFO_BACKGAMMON");
                }
                else if (model.board.gammon) {
                    msg += " " + _T("INFO_GAMMON");
                }
                if (model.board.giveUp) {
                    msg += " " + _T("INFO_GIVE_UP");
                }
                if (computerGame) {
                    controls.createButton(pConfirmNextGame, _T("BUTTON_NEXT_GAME"), () => {
                        computerGame = false;
                        render();
                    }, "newgame").id = "newgame";
                    isActive = true;
                }
                else if (ticket && model.currentUser) {
                    if (model.board.nextGameRequested) {
                        if (model.currentUser.startGameConfirmed) {
                            controls.create(pConfirmNextGame, "p", undefined, _T("INFO_WAIT_CONFIRMATION"));
                        }
                        else {
                            controls.create(pConfirmNextGame, "span", "me-2", _T("INFO_QUESTION_NEXT_GAME"));
                            controls.createButton(pConfirmNextGame, _T("BUTTON_YES"), () => btnConfirmNextGame_click(true));
                            controls.createButton(pConfirmNextGame, _T("BUTTON_NO"), () => btnConfirmNextGame_click(false));
                            isActive = true;
                        }
                    }
                    else {
                        controls.createButton(pConfirmNextGame, _T("BUTTON_NEXT_GAME"), btnNextGame_click, "newgame").id = "newgame";
                        isActive = true;
                    }
                }
            }
            else {
                controls.removeAllChildren(pConfirmNextGame);
                // roll to find out which player starts
                if (!model.board.gameStarted) {
                    if (model.board.doubleRoll) {
                        msg = _T("INFO_DOUBLE");
                        if (model.currentUser) {
                            msg += " " +_T("INFO_ROLL_DICE_AGAIN");
                            isActive = true;
                        }
                    }
                    else if (model.board.currentRollNumbers.length == 0) {
                        msg = _T("INFO_QUESTION_WHO_STARTS");
                        if (model.currentUser) {
                            isActive = true;
                        }
                    }
                    else {
                        if (model.currentUser && !model.board.hasStartRoll) {
                            msg = _T("INFO_YOUR_TURN");
                            isActive = true;
                        }
                        else {
                            msg = _T("INFO_TURN_1", getOpponentPlayer());
                        }
                    }
                }
                // game started
                else {
                    if (isActivePlayer()) {                        
                        msg = _T("INFO_ITS_YOUR_TURN");
                        if (model.board.currentRollNumbers.length > 0) {
                            if (model.board.moves.length == 0) {
                                msg += " " + _T("INFO_NO_MOVE_AVAILABLE");
                            }
                            else {
                                msg += " " + _T("INFO_REMAINING_MOVES_1", model.board.remainingRollNumbers.join(", "));
                            }
                        }
                        isActive = true;
                    }
                    else {
                        msg = _T("INFO_TURN_1", getActivePlayer());
                        if (model.board.currentRollNumbers.length > 0) {
                            if (model.board.moves.length == 0) {
                                msg += " " + _T("INFO_NO_MOVE_AVAILABLE");
                            }
                            else {
                                msg += " " + _T("INFO_REMAINING_MOVES_1", model.board.remainingRollNumbers.join(", "));
                            }
                        }
                    }
                }
            }
        }
        setActive(isActive);
        return msg;
    };

    const updateCanvasWidthAndHeight = (canvas) => {
        canvas.width = pointWidth * 14 + 2 * borderWidth + 2;
        canvas.height = pointHeight * 2 + gapPointHeight + 2 * borderHeight + 2;
        gameOverMaxSpeed = Math.floor(canvas.height / 100);
    };

    const calculatePointWidth = (canvas) => {
        let w = Math.min(canvas.parentElement.clientWidth, window.innerWidth - 16,
            Math.max(240, window.innerHeight - 260), 900);
        if (canvas.id === "playground-id" && boardZoomed) w = Math.max(w, 660);
        setPointWidth(w);
    };

    const setPointWidth = (w) => {
        pointWidth = Math.max(4, Math.floor((w - 2) / (14 + 2 / 3)));
        gapCheckers = Math.max(2, Math.floor(pointWidth / 8));
        checkerRadius = Math.max(1, Math.floor(pointWidth / 2) - gapCheckers);
        pointHeight = 5 * checkerRadius * 2;
        gapPointHeight = 4 * checkerRadius;
        checkerOverlay = Math.floor(checkerRadius / 2);
        borderWidth = Math.floor(pointWidth / 3);
        borderHeight = borderWidth;
    };

    const getCanvasPoint = (evt) => {
        const canvas = evt.currentTarget;
        const rect = canvas.getBoundingClientRect();
        return {
            x: (evt.clientX - rect.left) * canvas.width / rect.width,
            y: (evt.clientY - rect.top) * canvas.height / rect.height,
        };
    };

    const getPositionFromEvent = (evt) => {
        const point = getCanvasPoint(evt);
        if (point.y > borderHeight && point.y < pointHeight * 2 + gapPointHeight + borderHeight) {
            if (point.x > borderWidth && point.x < borderWidth + 13 * pointWidth) {
                let x = Math.floor((point.x - borderWidth) / pointWidth);
                let y = Math.floor((point.y - borderHeight) / pointHeight);
                let pos;
                if (isBlackPlayer()) {
                    if (x >= 7 && x <= 12) {
                        if (y == 0) {
                            pos = 11 + x;
                        }
                        else {
                            pos = 12 - x;
                        }
                    }
                    else if (x == 6) {
                        pos = -1; // bar
                    }
                    else {
                        if (y == 0) {
                            pos = 12 + x;
                        }
                        else {
                            pos = 11 - x;
                        }
                    }
                }
                else {
                    if (x >= 7 && x <= 12) {
                        if (y == 0) {
                            pos = 12 - x;
                        }
                        else {
                            pos = 23 - (12 - x);
                        }
                    }
                    else if (x == 6) {
                        pos = -1; // bar
                    }
                    else {
                        if (y == 0) {
                            pos = 11 - x;
                        }
                        else {
                            pos = 12 + x;
                        }
                    }
                }
                return pos;
            }
            else if (point.x > borderWidth + 13 * pointWidth) {
                return -2; // off board
            }
        }
        return undefined;
    };
    
    const drawBoard = (ctx, items) => {
        const xm = pointWidth * 13 + 2 * borderWidth;
        const ym = pointHeight * 2 + gapPointHeight + 2 * borderHeight;
        // dark brown border
        ctx.fillStyle = colorDarkBrown;
        ctx.fillRect(0, 0, xm, ym);
        // light brown background
        ctx.fillStyle = colorLightBrown;
        ctx.fillRect(borderWidth, borderHeight, xm - 2 * borderWidth, ym - 2 * borderHeight);
        // bar
        ctx.fillStyle = colorDarkBrown;
        ctx.fillRect(borderWidth + pointWidth * 6, borderHeight, pointWidth, ym - 2 * borderHeight);
        // outer border
        ctx.strokeStyle = colorShadowDark;
        ctx.strokeRect(0, 0, xm, ym);
        // shadow black
        ctx.beginPath();
        ctx.moveTo(borderWidth, borderHeight);
        ctx.lineTo(borderWidth, ym - 1 * borderHeight);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(borderWidth, borderHeight);
        ctx.lineTo(borderWidth + 6 * pointWidth, borderHeight);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(borderWidth + 7 * pointWidth, borderHeight);
        ctx.lineTo(borderWidth + 7 * pointWidth, ym - 1 * borderHeight);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(borderWidth + 7 * pointWidth, borderHeight);
        ctx.lineTo(borderWidth + 13 * pointWidth, borderHeight);
        ctx.stroke();
        // shadow white
        ctx.strokeStyle = colorShadowLight;
        ctx.beginPath();
        ctx.moveTo(borderWidth + 6 * pointWidth, borderHeight);
        ctx.lineTo(borderWidth + 6 * pointWidth, ym - 1 * borderHeight);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(borderWidth, ym - 1 * borderHeight);
        ctx.lineTo(borderWidth + 6 * pointWidth, ym - 1 * borderHeight);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(borderWidth + 13 * pointWidth, borderHeight);
        ctx.lineTo(borderWidth + 13 * pointWidth, ym - 1 * borderHeight);
        ctx.lineTo(borderWidth + 7 * pointWidth, ym - 1 * borderHeight);
        ctx.stroke();
        // points
        for (let pos = 0; pos <= 23; pos++) {
            drawPoint(ctx, pos);
        }
        // checkers
        items.forEach((item) => {
            let cnt = item.count;
            if (computerMoveData && computerMoveData.from == item.position) {
                cnt -= 1;
            }
            drawCheckers(ctx, item.position, cnt, item.color);
        });
    };

    const drawCurrentMove = (ctx, steps) => {
        if (!computerMoveData) return;
        const items = computerMoveData.model.board.items;
        const fromItem = items.find(item => item.position == computerMoveData.from);
        const toItem = items.find(item => item.position == computerMoveData.to);
        if (computerMoveData.coordinates == undefined) {
            computerMoveData.coordinates = getCheckerCoordinates(fromItem.position, fromItem.count, fromItem.color);
            computerMoveData.destCoordinates = getCheckerCoordinates(computerMoveData.to, !toItem ? 1 : toItem.count + 1, fromItem.color);
            computerMoveData.yMoveMidddle = true;
            computerMoveData.xMoveDest = false;
            computerMoveData.yMoveDest = false;
        }
        drawCheckerArc(ctx, computerMoveData.coordinates, fromItem.color);
        for (let step = 0; step < steps && computerMoveData; step++) {
            advanceComputerMove();
        }
    };

    const advanceComputerMove = () => {
        const moveSpeed = 5;
        if (computerMoveData.yMoveMidddle) {
            const ymiddle = borderHeight + pointHeight + 2 * checkerRadius;
            const ydiff = (computerMoveData.coordinates.y > ymiddle) ? -moveSpeed : moveSpeed;
            if (ydiff > 0 && computerMoveData.coordinates.y + ydiff >= ymiddle ||
                ydiff < 0 && computerMoveData.coordinates.y + ydiff <= ymiddle) {
                computerMoveData.coordinates.y = ymiddle;
                computerMoveData.yMoveMidddle = false;
                computerMoveData.xMoveDest = true;
            }
            else {
                computerMoveData.coordinates.y += ydiff;
            }
        }
        else if (computerMoveData.xMoveDest) {
            const xdiff = (computerMoveData.coordinates.x > computerMoveData.destCoordinates.x) ? -moveSpeed : moveSpeed;
            if (xdiff > 0 && computerMoveData.coordinates.x + xdiff >= computerMoveData.destCoordinates.x ||
                xdiff < 0 && computerMoveData.coordinates.x + xdiff <= computerMoveData.destCoordinates.x) {
                computerMoveData.coordinates.x = computerMoveData.destCoordinates.x;
                computerMoveData.xMoveDest = false;
                computerMoveData.yMoveDest = true;
            }
            else {
                computerMoveData.coordinates.x += xdiff;
            }
        }
        if (computerMoveData.yMoveDest) {
            const ydiff = (computerMoveData.coordinates.y > computerMoveData.destCoordinates.y) ? -moveSpeed : moveSpeed;
            if (ydiff > 0 && computerMoveData.coordinates.y + ydiff >= computerMoveData.destCoordinates.y ||
                ydiff < 0 && computerMoveData.coordinates.y + ydiff <= computerMoveData.destCoordinates.y) {
                move(computerMoveData.from, computerMoveData.to, computerMoveData.model);
                computerMoveData = undefined;
            }
            else {
                computerMoveData.coordinates.y += ydiff;
            }
        }
    };

    const drawCheckers = (ctx, pos, count, col) => {
        for (let idx = 1; idx <= count; idx++) {
            drawChecker(ctx, pos, idx, col);
        }
    };

    const getCheckerCoordinates = (pos, nr, col) => {
        const ym = pointHeight * 2 + gapPointHeight + 2 * borderHeight;
        let x, y;
        // y
        const n = Math.floor((nr - 1) / 5);
        const y1 = borderHeight + 1 + (nr - 1 - n * 5) * checkerRadius * 2 + checkerRadius - n * checkerOverlay;
        const y2 = ym - borderHeight - 1 - (nr - 1 - n * 5) * checkerRadius * 2 - checkerRadius - n * checkerOverlay;
        if (isBlackPlayer() && pos >= 12 && pos <= 23 ||
            !isBlackPlayer() && pos >= 0 && pos <= 11 ||
            (pos === -1 && (isBlackPlayer() && col === "B" || !isBlackPlayer() && col === "W")) ||
            (pos === -2 && (isBlackPlayer() && col === "W" || !isBlackPlayer() && col === "B"))) {
            y = y1;
        }
        else {
            y = y2;
        }
        // x
        if (pos === -1) {
            x = borderWidth + 6 * pointWidth + gapCheckers + checkerRadius;
        }
        else if (pos === -2) {
            x = 2 * borderWidth + 13 * pointWidth + checkerRadius + gapCheckers;
        }
        else if (pos >= 0 && pos <= 5) {
            x = borderWidth + 7 * pointWidth + (5 - pos) * pointWidth + gapCheckers + checkerRadius;
        }
        else if (pos >= 6 && pos <= 11) {
            x = borderWidth + (11 - pos) * pointWidth + gapCheckers + checkerRadius;
        }
        else if (pos >= 12 && pos <= 17) {
            x = borderWidth + (pos - 12) * pointWidth + gapCheckers + checkerRadius;
        }
        else if (pos >= 18 && pos <= 23) {
            x = borderWidth + 7 * pointWidth + (pos - 18) * pointWidth + gapCheckers + checkerRadius;
        }
        return { x, y };
    };

    const drawChecker = (ctx, pos, nr, col, fillColor) => {
        const coordinates = getCheckerCoordinates(pos, nr, col);
        drawCheckerArc(ctx, coordinates, col, fillColor);
    };

    const drawCheckerArc = (ctx, coordinates, col, fillColor) => {
        if (fillColor) {
            ctx.fillStyle = fillColor;
        }
        else {
            ctx.fillStyle = col === "W" ? colorCheckerWhite : colorCheckerBlack;
        }
        ctx.beginPath();
        ctx.arc(coordinates.x, coordinates.y, checkerRadius, 0, 2 * Math.PI);
        ctx.fill();
        ctx.strokeStyle = colorShadowDark;
        ctx.beginPath();
        ctx.arc(coordinates.x, coordinates.y, checkerRadius, 0, 2 * Math.PI);
        ctx.stroke();
    };

    const drawPoint = (ctx, pos) => {
        const w = pointWidth - gapCheckers;
        const ym = pointHeight * 2 + gapPointHeight + 2 * borderHeight;
        let x, y, yt;
        if (pos >= 0 && pos <= 5) {
            x = borderWidth + 7 * pointWidth + (5 - pos) * pointWidth + gapCheckers;
            y = borderHeight + 1;
            yt = y + pointHeight;
        }
        else if (pos >= 6 && pos <= 11) {
            x = borderWidth + (11 - pos) * pointWidth + gapCheckers;
            y = borderHeight + 1;
            yt = y + pointHeight;
        }
        else if (pos >= 12 && pos <= 17) {
            x = borderWidth + (pos - 12) * pointWidth + gapCheckers;
            y = ym - borderHeight - 1;
            yt = y - pointHeight;
        }
        else if (pos >= 18 && pos <= 23) {
            x = borderWidth + (7 + pos - 18) * pointWidth + gapCheckers;
            y = ym - borderHeight - 1;
            yt = y - pointHeight;
        }
        ctx.fillStyle = pos % 2 == 0 ? colorPointLight : colorPointDark;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w / 2, yt);
        ctx.lineTo(x + pointWidth - 2 * gapCheckers, y);
        ctx.fill();
        // shadow
        ctx.strokeStyle = colorShadowLight;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w / 2, yt);
        ctx.stroke();
        ctx.strokeStyle = colorShadowDark;
        ctx.beginPath();
        ctx.moveTo(x + w / 2, yt);
        ctx.lineTo(x + pointWidth - 2 * gapCheckers, y);
        ctx.stroke();
    };

    const drawRollButton = (ctx) => {
        if (canRollDice()) {
            const rollImage = imageMap.get("roll");
            if (!rollImage) return;
            ctx.drawImage(rollImage,
                borderWidth + 6 * pointWidth + Math.floor((pointWidth - checkerRadius * 2) / 2),
                borderHeight + pointHeight + checkerRadius,
                checkerRadius * 2,
                checkerRadius * 2);
        }
    };

    const drawDice = (ctx) => {
        if (model && model.board && (model.board.currentRollNumbers.length > 0 || model.board.doubleRoll)) {
            const numbers = [];
            if (model.board.doubleRoll) {
                numbers.push(model.board.doubleRoll);
                numbers.push(model.board.doubleRoll);
            }
            else {
                model.board.currentRollNumbers.forEach((nr) => {
                    numbers.push(nr);
                });
            }
            let count = 0;
            numbers.forEach((nr) => {
                const image = imageMap.get(`dice${nr}`);
                if (!image) return;
                let x = borderWidth + 2 * pointWidth + count * checkerRadius * 3;
                if (isActivePlayer()) {
                    x += 7 * pointWidth;
                }
                ctx.drawImage(image, x, borderHeight + pointHeight + checkerRadius, checkerRadius * 2, checkerRadius * 2);
                count++;
            });
        }
    };

    const draw = (timestamp) => {
        window.requestAnimationFrame(draw);
        const moveWasActive = !!computerMoveData;
        let computerSteps = 0;
        if (computerGame && (computerMoveData || computerActionCount > 0) &&
            (!helpDiv?.open || computerMoveData)) {
            if (computerFrameTime !== undefined) {
                computerFrameRemainder += Math.min(Math.max(timestamp - computerFrameTime, 0), 100);
                const frameDuration = 1000 / 60;
                computerSteps = Math.floor((computerFrameRemainder + 0.000001) / frameDuration);
                computerFrameRemainder = Math.max(0, computerFrameRemainder - computerSteps * frameDuration);
            }
            computerFrameTime = timestamp;
        }
        else computerFrameTime = undefined;
        if (computerGame && !helpDiv?.open) {
            if (computerNoMoveRemaining !== undefined) {
                if (computerNoMoveLastFrame !== undefined) {
                    // Avoid consuming the notice while animation frames are suspended.
                    computerNoMoveRemaining -= Math.min(timestamp - computerNoMoveLastFrame, 100);
                }
                computerNoMoveLastFrame = timestamp;
                if (computerNoMoveRemaining <= 0.001) {
                    computerNoMoveRemaining = undefined;
                    computerNoMoveLastFrame = undefined;
                    onComputerAction();
                }
            }
            else if (computerActionCount > 0) {
                computerActionCount = Math.max(0, computerActionCount - computerSteps);
                if (computerActionCount === 0) {
                    onComputerAction();
                }
            }
        }
        else computerNoMoveLastFrame = undefined;
        const canvas = document.getElementById("playground-id");
        if (canvas && dirty) {
            gameOverImageData = undefined;
            if (utils.is_debug()) utils.debug("DRAW.");
            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const colorCheckerMoveItem = model.board.currentColor == "W" ? colorCheckerWhiteMoveItem : colorCheckerBlackMoveItem;
            const colorCheckerHighlightItem = model.board.currentColor == "W" ? colorCheckerWhiteHighlightItem : colorCheckerBlackHighlightItem;
            if (model && model.board && model.board.items) {
                drawBoard(ctx, model.board.items);
                drawDice(ctx);
                drawRollButton(ctx);
                if (moveItem !== undefined) {
                    drawChecker(ctx, moveItem.position, moveItem.count, model.board.currentColor, colorCheckerMoveItem);
                    const destinations = new Set(model.board.moves
                        .filter(move => move.from === moveItem.position)
                        .map(move => move.to));
                    destinations.forEach((destination) => {
                        const item = model.board.items.find(item => item.position === destination);
                        const count = item && item.color === model.board.currentColor ? item.count + 1 : 1;
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        drawChecker(ctx, destination, count, model.board.currentColor, colorCheckerHighlightItem);
                        ctx.restore();
                    });
                }
                else if (highlightItem) {
                    drawChecker(ctx, highlightItem.position, highlightItem.count, model.board.currentColor, colorCheckerHighlightItem);
                }
                drawCurrentMove(ctx, moveWasActive ? computerSteps : 0);
            }
            dirty = computerMoveData;
        }
        if (canvas && model && model.board && model.board.gameOver && model.currentUser) {
            animateGameOver(canvas, model.currentUser.name === model.board.winner);
        }
        else if (gameOverSprites.length > 0) {
            gameOverSprites = [];
        }
    };

    const updateMessage = () => {
        const messageElem = document.getElementById("message-id");
        if (messageElem) {
            messageElem.textContent = getStateMessage();
        }
    };

    const updateGiveUpButton = () => {
        const giveup = document.getElementById("giveupbutton");
        if (giveup) {
            const hide =
                !isPlaying() ||
                !isActivePlayer() ||
                !model.board.gameStarted;
            giveup.classList.toggle("d-none", hide);
        }
    };

    const updateSkipButton = () => {
        const skip = document.getElementById("skipbutton");
        if (skip) {
            const hide =
                !isPlaying() ||
                !isActivePlayer() ||
                !model.board.gameStarted ||
                model.board.currentRollNumbers.length == 0 ||
                model.board.moves.length > 0;
            skip.classList.toggle("d-none", hide);
        }
    };

    const updateComputerAction = () => {
        computerActionCount = 0;
        computerNoMoveRemaining = undefined;
        computerNoMoveLastFrame = undefined;
        computerFrameTime = undefined;
        computerFrameRemainder = 0;
        if (computerGame && !(model.board.gameStarted && isActivePlayer() || !model.board.gameStarted && canRollDice())) {
            if (model.board.gameStarted && !model.board.gameOver && model.board.currentRollNumbers.length > 0 &&
                model.board.moves.length === 0) {
                computerNoMoveRemaining = 3000;
            }
            else {
                computerActionCount = 50;
            }
        }
    };

    const updateRollButton = () => {
        const roll = document.getElementById("rollbutton");
        if (roll) {
            roll.classList.toggle("d-none", !canRollDice());
        }
    };

    const updatePhoto = (img, name, fallback) => {
        let photo = photos[name.toLowerCase()];
        if (!photo) {
            photo = new URL(`./assets/default${fallback}.png`, import.meta.url).href;
            photos[name.toLowerCase()] = photo;
            img.src = photo;
            utils.fetch_photo(name,
                (p) => {
                    if (utils.is_debug()) utils.debug(`PHOTO RETRIEVED: ${p}.`);
                    if (p) {
                        photos[name.toLowerCase()] = p;
                        img.src = p;
                    }
                },
                (errMsg) => console.error(errMsg));
        }
        else {
            img.src = photo;
        }
    };

    const update = (to) => {
        if (computerGame) {
            updateRollButton();
            updateSkipButton();
            updateGiveUpButton();
            updateComputerAction();
            updateMessage();
            if (to !== undefined) {
                updateHighlightItem(to);
            }
            dirty = true;
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/model", { headers: { "ticket": ticket } },
            (m) => {
                if (utils.is_debug()) {
                    utils.debug(`MODEL RETRIEVED (update): new state is ${m.state}.`);
                    utils.debug(m);
                }
                setState(m.state);
                model = m;
                if (isPlaying()) {
                    updateRollButton();
                    updateSkipButton();
                    updateGiveUpButton();
                    updateMessage();
                    if (to !== undefined) {
                        updateHighlightItem(to);
                    }
                    dirty = true;
                    enablePollState();
                }
                else {
                    renderModel(model);
                }
            },
            handleError);
    };

    const login = (name, fromPortal = false) => {
        const token = utils.get_authentication_token();
        if (!name || name.length == 0 || !token) {
            if (fromPortal) {
                loginError = portalLoginMessage("missingSession", utils.get_locale());
                render();
                return;
            }
            handleError("Authentication is required to play with this name.");
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/login",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                body: JSON.stringify(name)
            },
            (loginModel) => {
                if (utils.is_debug()) {
                    utils.debug(`LOGIN (login with name): new state is ${loginModel.state}.`);
                    utils.debug(loginModel);
                }
                setState(loginModel.state);
                if (loginModel.ticket && loginModel.ticket.length > 0) {
                    setTicket(loginModel.ticket);
                    if (fromPortal) suppressSavedTicket = false;
                }
                else if (fromPortal) {
                    loginError = portalLoginMessage("noTicket", utils.get_locale());
                }
                render();
            },
            (errMsg) => {
                if (fromPortal) {
                    loginError = _T(errMsg);
                    render();
                    return;
                }
                handleError(errMsg);
            });
    };

    const loadImages = () => {
        for (let idx = 1; idx < 7; idx++) {
            const image = new Image();
            image.src = new URL(`./assets/dice-${idx}.svg`, import.meta.url).href;
            imageMap.set(`dice${idx}`, image);
        }
        const rollImage = new Image();
        rollImage.src = new URL("./assets/roll.png", import.meta.url).href;
        imageMap.set("roll", rollImage);
        const winnerImage = new Image();
        winnerImage.src = new URL("./assets/rating.png", import.meta.url).href;
        imageMap.set("winner", winnerImage);
        const looserImage = new Image();
        looserImage.src = new URL("./assets/clanbomber-2.png", import.meta.url).href;
        imageMap.set("looser", looserImage);
    };

    const getCurrentItem = (pos) => {
        let posItem;
        model.board.items.forEach((item) => {
            if (item.position === pos && item.color == model.board.currentColor) {
                posItem = item;
            }
        });
        return posItem;
    };

    const updateHighlightItem = (pos) => {
        highlightItem = undefined;
        const posItem = getCurrentItem(pos);
        if (posItem) {
            model.board.moves.forEach((move) => {
                if (move.from == posItem.position) {
                    if (!moveItem || moveItem.position != move.from) {
                        highlightItem = posItem;
                    }
                }
            });
        }
    };

    const updateMoveItem = (pos) => {
        moveItem = undefined;
        const posItem = getCurrentItem(pos);
        if (posItem) {
            model.board.moves.forEach((move) => {
                if (move.from == posItem.position) {
                    moveItem = posItem;
                }
            });
        }
    };


    const startMove = (from, to, m) => {
        // start computer move animation
        computerFrameTime = undefined;
        computerFrameRemainder = 0;
        computerMoveData = {};
        computerMoveData.from = from;
        computerMoveData.to = to;
        computerMoveData.model = m;
        dirty = true;
    };

    const move = (from, to, m) => {
        const isComputer = m;
        m = m || model;
        moveItem = undefined;
        let toMove;
        m.board.moves.forEach((move) => {
            if (!toMove && move.from === from && move.to === to) {
                toMove = move;
            }
        });
        if (toMove) {
            if (computerGame) {
                utils.fetch_api_call("api/backgammon/computer/move",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ CurrentPlayerName: m.currentUser.name, State: m.internalState, Move: { from: toMove.from, to: toMove.to } })
                    },
                    (mnew) => {
                        if (isComputer) {
                            model.internalState = mnew.internalState;
                            onUpdateModel();
                        }
                        else {
                            model = mnew;
                            update(to);
                        }
                    },
                    handleError);
                return;
            }
            disablePollState();
            utils.fetch_api_call("api/backgammon/move",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                    body: JSON.stringify({ from: toMove.from, to: toMove.to })
                },
                (state) => {
                    if (utils.is_debug()) utils.debug(`MOVE: new state is ${state}.`);
                    setState(state);
                    update(to);
                    enablePollState();
                },
                handleError);
        }
    };

    // rendering

    const renderBoardFull = (parent, ignoreToken) => {
        if (ignoreToken || !currentUser || loginError) {
            controls.create(parent, "p", undefined, _T("INFO_BOARD_FULL"));
            controls.createButton(parent, _T("BUTTON_GUEST_VIEW"), () => window.open(`${window.location.pathname}?guest`, "_blank"));
            setActive(false);
        }
        else {
            let divParent = controls.createDiv(parent);
            model.allUsers.forEach((backgammonuser) => {
                if (backgammonuser.name == currentUser.name) {
                    login(currentUser.name);
                    return;
                }
            });
            renderBoardFull(divParent, true);
        }
    };

    const renderHeader = (parent) => {
        if (!embedded) {
            const header = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2 mb-3");
            controls.create(header, "h1", "h4 mb-0 me-auto", _T("HEADER_BACKGAMMON"));
            controls.createImageButton(header, _T("BUTTON_HELP"), () => onUpdateHelp(true),
                new URL("./assets/help.png", import.meta.url).href, 24);
        }
    };

    const renderUserList = (parent, showPlayers = true) => {
        renderHeader(parent);
        // draw sample board
        const boardContainer = controls.createDiv(parent, "d-flex justify-content-center mb-3");
        const sampleCanvas = controls.create(boardContainer, "canvas", "img-fluid d-block");
        sampleCanvas.id = "sample-playground-id";
        sampleCanvas.setAttribute("role", "img");
        sampleCanvas.setAttribute("aria-label", _T("HEADER_BACKGAMMON"));
        calculatePointWidth(sampleCanvas);
        updateCanvasWidthAndHeight(sampleCanvas);
        const ctx = sampleCanvas.getContext("2d");
        drawBoard(ctx, []);
        // render content area        
        const divContent = controls.createDiv(parent);
        if (showPlayers && model.allUsers.length > 0) {
            controls.create(divContent, "p", undefined, _T("LABEL_LOGGED_IN_PLAYERS"));
            const ul = controls.create(divContent, "ul", "list-unstyled");
            let idx = 1;
            model.allUsers.forEach((user) => {
                const li = controls.create(ul, "li", "d-flex align-items-center gap-2 mb-2 text-break");
                const img = controls.createImg(li, "rounded-circle", 45, 45, undefined, user.name);
                updatePhoto(img, user.name, idx == 1 ? 2 : 1);
                controls.create(li, "span", undefined, user.name);
                idx++;
            });
        }
    };

    const renderLogin = (parent) => {
        setActive(true);
        if (!currentUser) {
            controls.create(parent, "p", undefined, _T("INFO_YOU_CAN_PLAY"));
            const login = controls.createDiv(parent, "row g-2 align-items-end mb-3");
            const field = controls.createDiv(login, "col-12 col-sm-6 col-lg-4");
            const label = controls.createLabel(field, "form-label", _T("LABEL_NAME"));
            label.htmlFor = "username-id";
            const inputUsername = controls.createInputField(field, _T("TEXT_NAME"), btnLogin_click, "form-control", 20, 32);
            inputUsername.placeholder = _T("TEXT_NAME");
            inputUsername.id = "username-id";
            if (!utils.is_mobile()) {
                inputUsername.focus();
            }
            controls.createButton(controls.createDiv(login, "col-12 col-sm-auto"), _T("BUTTON_LOGIN"), btnLogin_click);
        }
        else {
            const parentdiv = controls.createDiv(parent);
            controls.create(parentdiv, "p", undefined, _T("INFO_YOU_CAN_PLAY_1", currentUser.name));
            const inputUsername = controls.createInputField(parentdiv, _T("TEXT_NAME"), btnLogin_click, "d-none", 20, 32);
            inputUsername.value = currentUser.name;
            inputUsername.id = "username-id";
            controls.createButton(parentdiv, _T("BUTTON_PLAY_WITH"), btnLogin_click);
        }
    };

    const renderGameModes = (parent) => {
        setActive(true);
        controls.create(parent, "h2", "h5 mb-3", gameModeMessage("choose", utils.get_locale()));
        const row = controls.createDiv(parent, "row g-3 mb-3");
        for (const mode of ["computer", "multiplayer"]) {
            const body = controls.createDiv(controls.createDiv(controls.createDiv(row, "col-12 col-md-6"),
                "card h-100"), "card-body d-flex flex-column");
            const title = mode === "computer" ? _T("BUTTON_COMPUTER_GAME") : gameModeMessage("multiplayer", utils.get_locale());
            controls.create(body, "h3", "card-title h5", title);
            controls.create(body, "p", "card-text", gameModeMessage(
                mode === "computer" ? "computerDescription" : "multiplayerDescription", utils.get_locale()));
            const button = controls.createButton(body, title, () => {
                loginError = undefined;
                if (mode === "computer") onStartComputerGame();
                else {
                    multiplayerSelected = true;
                    render();
                }
            }, undefined, "btn btn-primary mt-auto align-self-start");
            button.id = `backgammon-mode-${mode}`;
        }
    };

    const renderWaitForUsers = (parent) => {
        controls.create(parent, "p", "text-body-secondary", _T("INFO_WAIT_FOR_OTHER_PLAYER"));
        setActive(false);
    };

    const renderStartGame = (parent) => {
        const divActions = controls.createDiv(parent);
        if (model && model.board) {
        }
        else {
            controls.createButton(divActions, _T("BUTTON_START_GAME"), btnStartGame_click);
            setActive(true);
        }
    };

    const renderActions = (parent) => {
        if (model && model.board) {
            const opponent = document.getElementById("opponent-player-id");
            const current = document.getElementById("current-player-id");
            current.className = "fw-bold text-light text-break";
            opponent.className = "fw-bold text-danger-emphasis text-break";
            if (isBlackPlayer()) {
                current.className = "fw-bold text-danger-emphasis text-break";
                opponent.className = "fw-bold text-light text-break";
            }
            else {
                current.className = "fw-bold text-light text-break";
                opponent.className = "fw-bold text-danger-emphasis text-break";
            }
            if (model.currentUser) {
                opponent.textContent = getOpponentPlayer();
                current.textContent = model.currentUser.name;
            }
            else {
                opponent.textContent = model.board.blackPlayer;
                current.textContent = model.board.whitePlayer;
            }
        }
        controls.create(parent, "p", "w-100 mb-1").id = "message-id";
        controls.createDiv(parent, "w-100").id = "confirmnextgame";
        if (endGameClicked) {
            controls.create(parent, "span", "w-100", _T("INFO_REALLY_LOGOUT"));
            controls.createButton(parent, _T("BUTTON_YES"), btnEndGame_click, "EndGameYes");
            controls.createButton(parent, _T("BUTTON_NO"), btnEndGame_click, "EndGameNo");
            setActive(true);
            return true;
        }
        if (giveUpClicked) {
            controls.create(parent, "span", "w-100", _T("INFO_REALLY_GIVE_UP"));
            controls.createButton(parent, _T("BUTTON_YES"), btnGiveUp_click, "GiveUpYes");
            controls.createButton(parent, _T("BUTTON_NO"), btnGiveUp_click, "GiveUpNo");
            setActive(true);
            return true;
        }
        controls.createButton(parent, _T("BUTTON_ROLL_DICE"), () => rollDice(), "rollbutton").id = "rollbutton";
        updateRollButton();
        controls.createButton(parent, _T("BUTTON_CONTINUE"), () => skip(), "skipbutton").id = "skipbutton";
        updateSkipButton();
        controls.createButton(parent, _T("BUTTON_GIVE_UP"), btnGiveUp_click, "giveupbutton").id = "giveupbutton";
        updateGiveUpButton();
        updateComputerAction();
        return false;
    };

    const renderFooter = (parent) => {
        if (embedded) return;
        const div = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2 mt-3");
        controls.create(div, "small", "text-body-secondary", `${_T("HEADER_BACKGAMMON")} v${APP_VERSION}`);
        if (ticket || computerGame) {
            if (!model.board && !computerGame) {
                controls.createButton(div, _T("BUTTON_LOGOUT"), btnLogout_click, "Logout", "btn btn-outline-light btn-sm");
            }
            else {
                controls.createButton(div, _T("BUTTON_LOGOUT"), btnEndGame_click, "EndGame", "btn btn-outline-light btn-sm");
            }
        }
    };

    const renderPlayerCanvas = (parent, isBlackPlayer) => {
        const canvas = controls.create(parent, "canvas", "d-none flex-shrink-0");
        canvas.width = 45;
        canvas.height = 45;
        canvas.id = "player-canvas-id";
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = isBlackPlayer ? colorCheckerBlack : colorCheckerWhite;
        ctx.beginPath();
        ctx.arc(22, 22, 16, 0, 2 * Math.PI);
        ctx.fill();
        ctx.strokeStyle = colorShadowDark;
        ctx.beginPath();
        ctx.arc(22, 22, 16, 0, 2 * Math.PI);
        ctx.stroke();
    };

    const renderMainPage = (parent) => {
        renderHeader(parent);
        let playerTop;
        let playerBottom;
        if (model.currentUser) {
            playerTop = getOpponentPlayer();
            playerBottom = model.currentUser.name;
        }
        else {
            playerTop = model.board.blackPlayer;
            playerBottom = model.board.whitePlayer;
        }
        const playerTopDiv = controls.createDiv(parent, "d-flex align-items-center justify-content-center gap-2 mb-2");
        const topImg = controls.createImg(playerTopDiv, "rounded-circle", 45, 45, undefined, playerTop);
        updatePhoto(topImg, playerTop, playerTop === model.board.blackPlayer ? 1 : 2);
        const zoomControls = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2 mb-2");
        const zoomButton = controls.createButton(zoomControls, gameModeMessage("zoomBoard", utils.get_locale()), () => {
            boardZoomed = !boardZoomed;
            boardContainer.classList.toggle("is-zoomed", boardZoomed);
            zoomHint.hidden = !boardZoomed;
            zoomButton.setAttribute("aria-pressed", String(boardZoomed));
            onResize();
        }, undefined, "btn btn-outline-secondary btn-sm");
        const zoomHint = controls.create(zoomControls, "span", "small text-body-secondary", gameModeMessage("zoomHint", utils.get_locale()));
        zoomButton.setAttribute("aria-pressed", String(boardZoomed));
        zoomHint.hidden = !boardZoomed;
        const boardContainer = controls.createDiv(parent, "backgammon-board-container mb-2");
        boardContainer.classList.toggle("is-zoomed", boardZoomed);
        const canvas = controls.create(boardContainer, "canvas", "backgammon-board img-fluid d-block");
        controls.createSpan(playerTopDiv).id = "opponent-player-id";
        canvas.id = "playground-id";
        canvas.setAttribute("aria-label", _T("HEADER_BACKGAMMON"));
        calculatePointWidth(canvas);
        updateCanvasWidthAndHeight(canvas);
        canvas.addEventListener("pointerdown", onCanvasPointerDown);
        canvas.addEventListener("pointerup", onCanvasPointerUp);
        canvas.addEventListener("pointermove", onCanvasPointerMove);
        canvas.addEventListener("pointerleave", onCanvasPointerLeave);
        canvas.addEventListener("pointercancel", onCanvasPointerCancel);
        canvas.addEventListener("dblclick", onCanvasDoubleClick);
        const playerBottomDiv = controls.createDiv(parent, "d-flex align-items-center justify-content-center gap-2 mb-2");
        renderPlayerCanvas(playerBottomDiv, playerBottom === model.board.blackPlayer);
        const bottomImg = controls.createImg(playerBottomDiv, "rounded-circle", 45, 45, undefined, playerBottom);
        updatePhoto(bottomImg, playerBottom, playerTop === model.board.blackPlayer ? 2 : 1);
        controls.createSpan(playerBottomDiv).id = "current-player-id";
        const divActions = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2");
        divActions.id = "actions";
        if (!renderActions(divActions)) {
            updateMessage();
        }
        renderFooter(parent);
        dirty = true;
    };

    const renderUsername = (parent) => {
        if (!model.currentUser) {
            clearTicket();
            render();
            return;
        }
        document.title = `${_T("HEADER_BACKGAMMON")} - ${model.currentUser.name}`;
        if (model && model.board) {
            renderMainPage(parent);
        }
        else {
            renderUserList(parent);
            if (model.allUsers.length < 2) {
                renderWaitForUsers(parent);
            }
            else {
                renderStartGame(parent);
            }
            renderFooter(parent);
        }
    };

    const renderModelContent = (m) => {
        model = m;
        controls.removeAllChildren(document.body);
        helpDiv = undefined;
        setActive(false);
        if (model.allUsers && model.allUsers.length == 0) {
            clearTicket();
        }
        const divMain = controls.createDiv(document.body, "container-fluid px-0");
        if (computerGame) {
            renderMainPage(divMain);
            return;
        }
        if (!ticket) {
            if (embedded) {
                onStartComputerGame();
                return;
            }
            if (guestMode) {
                document.title = `${_T("HEADER_BACKGAMMON")} - ${_T("INFO_GUEST_VIEW")}`;
                if (model.board) {
                    renderMainPage(divMain);
                }
                else {
                    controls.create(divMain, "p", undefined, _T("INFO_NO_RUNNING_GAME"));
                    controls.createButton(divMain, _T("BUTTON_COMPUTER_GAME"), () => onStartComputerGame());
                    renderFooter(divMain);
                }
            }
            else {
                renderUserList(divMain, multiplayerSelected);
                if (!multiplayerSelected) {
                    renderGameModes(divMain);
                }
                else {
                    controls.createButton(divMain, _T("BUTTON_BACK"), () => {
                        multiplayerSelected = false;
                        loginError = undefined;
                        render();
                    }, undefined, "btn btn-outline-light mb-3");
                    if (model.isBoardFull) renderBoardFull(divMain);
                    else renderLogin(divMain);
                }
                const error = controls.createDiv(divMain, "text-warning mt-3");
                error.id = "login-error-id";
                error.setAttribute("role", "alert");
                if (loginError) error.textContent = loginError;
                renderFooter(divMain);
            }
        }
        else {
            renderUsername(divMain);
        }
        enablePollState();
    };

    const renderModel = (m) => {
        preserveBoardViewport(() => renderModelContent(m));
    };

    const onStartComputerGame = () => {
        const name = currentUser ? currentUser.name : _T("TEXT_YOU");
        disablePollState();
        utils.fetch_api_call("api/backgammon/computer/model", {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: name, OpponentPlayerName: _T("TEXT_COMPUTER") })
            },
            m => {
                computerGame = true;
                renderModel(m);
            },
            handleError);
        return;
    };

    const onUpdateModel = () => {
            utils.fetch_api_call("api/backgammon/computer/model", {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: model.currentUser.name, State: model.internalState })
            },
            m => renderModel(m),
            handleError);
    };

    const onComputerAction = () => {
        if (!computerGame || !model || !model.board || isActivePlayer()) return;
        utils.fetch_api_call("api/backgammon/computer/model", {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: _T("TEXT_COMPUTER"), State: model.internalState })
            },
            m => {
                if (canRollDice(m)) {
                    rollDice(m);
                }
                else if (m.board.gameStarted && !m.board.gameOver && m.board.currentRollNumbers.length) {
                    if (m.board.moves.length > 0) {
                        onChooseComputerMove(m);
                    }
                    else
                    {
                        skip(m);
                    }
                }
            },
            handleError);
    };

    const onChooseComputerMove = (m) => {
        utils.fetch_api_call("api/backgammon/computer/movetree", {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: _T("TEXT_COMPUTER"), State: m.internalState, BuildMoveTree: true })
            },
            mnew => {
                const bestNodes = collectBestNodes(mnew);
                const bestNode = chooseBestNode(bestNodes, mnew);
                if (utils.is_debug()) utils.debug(`Use best move ${bestNode.from} -> ${bestNode.to}.`);
                startMove(bestNode.from, bestNode.to, mnew);
            },
            handleError);
    };

    const collectBestNodes = (m) => {
        if (utils.is_debug()) utils.debug(m.board.moveTree);
        const moveNodesInPlayerHome = m.board.moveTree.filter(mn => mn.from >= 18);
        if (moveNodesInPlayerHome.length > 0) {
            const computerPosOnBoard = m.board.items.filter(item => item.color == "B" && item.position >= 0).map(item => item.position);
            const highestComputerPosOutsidePlayerHome = computerPosOnBoard
                .filter(p => p < 18)
                .reduce((p, v) => p > v ? p : v, 0);
            const lowestPlayerPos = m.board.items
                .filter(item => item.color == "W" && item.position >= -1)
                .map(item => item.position)
                .reduce((p, v) => p < v ? p : v, 24);
            if (highestComputerPosOutsidePlayerHome < lowestPlayerPos) {
                if (utils.is_debug()) utils.debug("choose move from player home.");
                return getBestNodesFromMoveTree(moveNodesInPlayerHome);
            }
        }
        return getBestNodesFromMoveTree(m.board.moveTree);
    };

    const getBestNodesFromMoveTree = (moveTree) => {
        let bestProp;
        let bestNodes = [];
        moveTree.forEach(mn => {
            let p = getLowestHitPropability(mn);
            if (utils.is_debug()) utils.debug(`hit prop for ${mn.from} - ${mn.to} => ${p}`);
            if (p != undefined && (bestProp == undefined || p <= bestProp)) {
                if (bestProp != undefined && p < bestProp) {
                    bestNodes = [];
                }
                bestNodes.push(mn);
                bestProp = p;
            }
        });
        if (utils.is_debug()) {
            bestNodes.forEach(n => utils.debug(`best move is ${n.from} -> ${n.to} with hit prop ${bestProp}.`));
        }
        return bestNodes;
    };

    const chooseBestNode = (bestNodes, m) => {
        const hitable = m.board.items
            .filter(item => item.color == "W" && item.count == 1 && item.position >= 0)
            .map(item => item.position);
        let hit = false;
        let bestNode;
        bestNodes.forEach(n => {
            if (bestNode == undefined) {
                bestNode = n;
            }
            else if (bestNode.to != -2) {
                if (n.to == -2) {
                    bestNode = n;
                }
                else if (!hit) {
                    if (hitable.includes(n.to)) {
                        bestNode = n;
                        hit = true;
                    }
                    else if (bestNode.from <= 5 && n.from <= 5) {
                        if (n.to < bestNode.to) {
                            bestNode = n;
                        }
                    }
                    else if (n.from > bestNode.from || n.from == bestNode.from && n.to < bestNode.to) {
                        bestNode = n;
                    }
                }
            }
        });
        return bestNode;
    };

    const getLowestHitPropability = (node) => {
        if (node.childNodes.length === 0) {
            return node.hitPropability;
        }
        let bestChild;
        node.childNodes.forEach(childNode => {
            let p = getLowestHitPropability(childNode);
            if (p != undefined && (bestChild == undefined || p < bestChild)) {
                bestChild = p;
            }
        });
        return bestChild;
    };

    const render = () => {
        if (computerGame && model) {
            renderModel(model);
            return;
        }
        const params = new URLSearchParams(window.location.search);
        if (params.has("debug")) {
            utils.debug("DEBUG enabled.");
        }
        embedded = params.has("embedded");
        if (params.has("portal-login")) {
            multiplayerSelected = true;
            window.history.replaceState(null, "", window.location.pathname);
            suppressSavedTicket = true;
            const name = utils.get_session_storage("backgammon-portal-login-name");
            utils.remove_session_storage("backgammon-portal-login-name");
            if (!name || !currentUser || !utils.get_authentication_token()) {
                loginError = portalLoginMessage("missingSession", utils.get_locale());
            }
            else if (name.toLowerCase() !== currentUser.name.toLowerCase()) {
                loginError = portalLoginMessage("wrongAccount", utils.get_locale());
            }
            else {
                login(name, true);
                return;
            }
        }
        ticket = suppressSavedTicket ? undefined : getTicket();
        if (params.has("guest")) {
            guestMode = true;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/model", { headers: { "ticket": ticket } },
            (m) => {
                if (utils.is_debug()) {
                    utils.debug(`MODEL RETRIEVED (render): new state: ${m.state}!`);
                    utils.debug(m);
                }
                setState(m.state);
                renderModel(m);
            },
            handleError);
    };

    const renderInit = () => {
        currentUser = undefined;
        multiplayerSelected = false;
        loginError = undefined;
        dirty = false;
        loadImages();
        const token = utils.get_authentication_token();
        if (!token) {
            render();
            window.requestAnimationFrame(draw);
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/pwdman/user", { headers: { "token": token } },
            (user) => {
                if (utils.is_debug()) {
                    utils.debug("USER RETRIEVED (renderInit).");
                    utils.debug(user);
                }
                currentUser = user;
                render();
                window.requestAnimationFrame(draw);
            },
            (errmsg) => {
                console.error(errmsg);
                render();
                window.requestAnimationFrame(draw);
            });
    };

    // callbacks

    const onCanvasPointerDown = (evt) => {
        if (!evt.isPrimary || evt.button !== 0) return;
        evt.currentTarget.setPointerCapture(evt.pointerId);
        pointerStartPos = getPositionFromEvent(evt);
    };

    const onCanvasPointerUp = (evt) => {
        if (!evt.isPrimary || evt.button !== 0) return;
        let moved = false;
        if (isActivePlayer() && model.board.gameStarted && hasRolledDice()) {
            const pos = getPositionFromEvent(evt);
            const result = resolveBoardGesture(model.board.moves, moveItem?.position, pointerStartPos, pos);
            if (result.move) {
                moved = true;
                move(result.move.from, result.move.to);
                updateHighlightItem(pos);
            }
            else if (result.selected === undefined) moveItem = undefined;
            else updateMoveItem(result.selected);
            lastPos = undefined;
            dirty = true;
        }
        pointerStartPos = undefined;
        if (!moved && canRollDice()) {
            const x = borderWidth + 6 * pointWidth + Math.floor((pointWidth - checkerRadius * 2) / 2);
            const y = borderHeight + pointHeight + checkerRadius;
            const point = getCanvasPoint(evt);
            if (point.x >= x && point.x <= x + 2 * checkerRadius &&
                point.y >= y && point.y <= y + 2 * checkerRadius) {
                rollDice();
            }
        }
    };

    const onCanvasPointerMove = (evt) => {
        if (!evt.isPrimary) return;
        if (isActivePlayer() && model.board.gameStarted && hasRolledDice()) {
            const pos = getPositionFromEvent(evt);
            if (lastPos != pos) {
                if (utils.is_debug()) utils.debug(`MOUSE MOVE: update hightlight item at position ${pos}.`);
                updateHighlightItem(pos);
                lastPos = pos;
                dirty = true;
            }
        }
    };

    const onCanvasPointerLeave = () => {
        if (isActivePlayer() && model.board.gameStarted && hasRolledDice()) {
            if (utils.is_debug()) utils.debug("MOUSE LEAVE.");
            highlightItem = undefined;
            lastPos = undefined;
            dirty = true;
        }
    };

    const onCanvasPointerCancel = (evt) => {
        if (!evt.isPrimary) return;
        pointerStartPos = undefined;
        highlightItem = undefined;
        lastPos = undefined;
        dirty = true;
    };

    const onCanvasDoubleClick = (evt) => {
        if (isActivePlayer() && model.board.gameStarted && hasRolledDice()) {
            const pos = getPositionFromEvent(evt);
            if (utils.is_debug()) utils.debug(`DOUBLE CLICK: bear off item at position ${pos}.`);
            const posItem = getCurrentItem(pos);
            if (posItem) {
                let toMove;
                model.board.moves.forEach((move) => {
                    if (move.from == posItem.position && move.to == -2) {
                        toMove = move;
                    }
                });
                if (toMove) {
                    highlightItem = undefined;
                    lastPos = undefined;
                    move(toMove.from, -2);
                    dirty = true;
                }
            }
        }
    };

    const onUpdateHelp = (show) => {
        computerNoMoveLastFrame = undefined;
        computerFrameTime = undefined;
        if (!show) {
            if (helpDiv) {
                helpDiv.close();
                helpDiv.remove();
                helpDiv = undefined;
            }
            enablePollState();
        }
        else if (!helpDiv) {
            disablePollState();
            helpDiv = controls.create(document.body, "dialog", "col-11 col-md-8 col-lg-6 border-0 rounded p-3 bg-body text-body");
            helpDiv.setAttribute("aria-label", _T("BUTTON_HELP"));
            helpDiv.addEventListener("cancel", event => {
                event.preventDefault();
                onUpdateHelp(false);
            });
            helpDiv.addEventListener("keydown", event => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    onUpdateHelp(false);
                }
            });
            const contentDiv = controls.createDiv(helpDiv);
            controls.create(contentDiv, "h2", "h5", _T("BUTTON_HELP"));
            const mdDiv = controls.createDiv(contentDiv, "text-break");
            controls.create(contentDiv, "p", "small text-body-secondary mt-3 mb-2",
                `${_T("TEXT_COPYRIGHT_YEAR")} ${_T("COPYRIGHT")}`);
            utils.fetch_api_call(`/api/pwdman/markdown/help-backgammon?locale=${encodeURIComponent(utils.get_locale())}`, undefined,
                (html) => {
                    if (utils.is_debug()) utils.debug("HELP RETRIEVED");
                    mdDiv.innerHTML = html;
                },
                (error) => {
                    console.error(error);
                    mdDiv.textContent = error;
                    mdDiv.className = "alert alert-danger";
                    mdDiv.setAttribute("role", "alert");
                }
            );
            helpDiv.showModal();
            controls.createButton(contentDiv, _T("BUTTON_OK"), () => onUpdateHelp(false)).focus();
        }
    };

    const btnLogin_click = () => {
        const inputUsername = document.getElementById("username-id");
        const name = inputUsername.value.trim();
        if (name.length > 0) {
            loginError = undefined;
            disablePollState();
            let token = utils.get_authentication_token();
            if (!token) {
                token = "";
            }
            utils.fetch_api_call("api/backgammon/login",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                    body: JSON.stringify(name)
                },
                (loginModel) => {
                    if (utils.is_debug()) {
                        utils.debug(`LOGIN: new state is ${loginModel.state}.`);
                        utils.debug(loginModel);
                    }
                    setState(loginModel.state);
                    if (loginModel.isAuthenticationRequired) {
                        utils.set_session_storage("backgammon-portal-login-name", name);
                        window.location.href = `/desktop/?return=backgammon&username=${encodeURIComponent(name)}`;
                        return;
                    }
                    else if (loginModel.ticket && loginModel.ticket.length > 0) {
                        setTicket(loginModel.ticket);
                        suppressSavedTicket = false;
                    }
                    render();
                },
                (errMsg) => {
                    loginError = _T(errMsg);
                    document.getElementById("login-error-id").textContent = loginError;
                    enablePollState();
                });
        }
    };

    const rollDice = (m) => {
        const isComputer = m;
        m = m || model;
        if (computerGame) {
            utils.fetch_api_call("api/backgammon/computer/roll", {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: m.currentUser.name, State: m.internalState })
            },
                (mnew) => {
                    if (isComputer) {
                        model.internalState = mnew.internalState;
                        onUpdateModel();
                    }
                    else {
                        model = mnew;
                        update();
                    }
                },
                handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/roll", { method: "POST", headers: { "ticket": ticket } },
            (state) => {
                if (utils.is_debug()) utils.debug(`ROLL DICE: new state is ${state}.`);
                setState(state);
                update();
                enablePollState();
            },
            handleError);
    };

    const btnNextGame_click = () => {
        if (computerGame) {
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/nextgame", { method: "POST", headers: { "ticket": ticket } },
            (state) => {
                if (utils.is_debug()) utils.debug(`NEXT GAME REQUESTED: new state is ${state}.`);
                setState(state);
                render();
            },
            handleError);
    };

    const btnConfirmNextGame_click = (ok) => {
        disablePollState();
        utils.fetch_api_call("api/backgammon/confirmnextgame",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                body: JSON.stringify(ok)
            },
            (state) => {
                if (utils.is_debug()) utils.debug(`CONFIRM NEXT GAME: new state is ${state}.`);
                setState(state);
                render();
            },
            handleError);
    };

    const btnStartGame_click = () => {
        disablePollState();
        utils.fetch_api_call("api/backgammon/newgame",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket }
            },
            (state) => {
                if (utils.is_debug()) utils.debug(`NEW GAME: new state is ${state}.`);
                setState(state);
                render();
            },
            handleError);
    };

    const skip = (m) => {
        if (computerGame) {
            const isComputer = m;
            m = m || model;
            utils.fetch_api_call("api/backgammon/computer/skip",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ CurrentPlayerName: m.currentUser.name, State: m.internalState })
                },
                (mnew) => {
                    if (isComputer) {
                        model.internalState = mnew.internalState;
                        onUpdateModel();
                    }
                    else {
                        model = mnew;
                        update();
                    }
                },
                handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("api/backgammon/skip", { method: "POST", headers: { "ticket": ticket } },
            (state) => {
                if (utils.is_debug()) utils.debug(`SKIP: new state is ${state}.`);
                setState(state);
                update();
                enablePollState();
            },
            handleError);
    };

    const btnGiveUp_click = (elem) => {
        if (elem.value == "GiveUpYes") {
            if (computerGame) {
                utils.fetch_api_call("api/backgammon/computer/giveup",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ CurrentPlayerName: model.currentUser.name, State: model.internalState })
                    },
                    (mnew) => {
                        model = mnew;
                        giveUpClicked = false;
                        render();
                    },
                    handleError);
                return;
            }
            disablePollState();
            utils.fetch_api_call("api/backgammon/giveup", { method: "POST", headers: { "ticket": ticket } },
                (state) => {
                    if (utils.is_debug()) utils.debug(`GIVE UP: new state is ${state}.`);
                    setState(state);
                    giveUpClicked = false;
                    render();
                },
                handleError);
        }
        else if (elem.value == "GiveUpNo") {
            giveUpClicked = false;
            render();
        }
        else {
            giveUpClicked = true;
            render();
        }
    };

    const btnEndGame_click = (elem) => {
        if (elem.value == "EndGameYes") {
            if (computerGame) {
                computerGame = false;
                endGameClicked = false;
                render();
                return;
            }
            disablePollState();
            utils.fetch_api_call("api/backgammon/logout", { method: "POST", headers: { "ticket": ticket } },
                (state) => {
                    if (utils.is_debug()) utils.debug(`LOGOUT (game): new state is ${state}.`);
                    setState(state);
                    endGameClicked = false;
                    render();
                },
                handleError);
        }
        else if (elem.value == "EndGameNo") {
            endGameClicked = false;
            render();
        }
        else {
            endGameClicked = true;
            render();
        }
    };

    const btnLogout_click = () => {
        disablePollState();
        utils.fetch_api_call("api/backgammon/logout", { method: "POST", headers: { "ticket": ticket } },
            (state) => {
                if (utils.is_debug()) utils.debug(`LOGOUT (ticket): new state is ${state}.`);
                setState(state);
                ticket = undefined;
                utils.remove_session_storage("backgammonticket");
                utils.remove_local_storage("backgammonticket");
                render();
            },
            handleError);
    };

    const onResize = () => {
        const canvas = document.getElementById("playground-id");
        if (canvas && model && model.board && model.board.items) {
            if (gameOverSprites.length > 0) {
                gameOverSprites = [];
            }
            calculatePointWidth(canvas);
            updateCanvasWidthAndHeight(canvas);
            dirty = true;
        }
        const sampleCanvas = document.getElementById("sample-playground-id");
        if (sampleCanvas) {
            calculatePointWidth(sampleCanvas);
            updateCanvasWidthAndHeight(sampleCanvas);
            drawBoard(sampleCanvas.getContext("2d"), []);
        }
    };

    const sleep = (interval) => new Promise(r => setTimeout(r, interval));

    const pollState = async () => {
        try {
            if (!pollStateEnabled) {
                if (utils.is_debug()) utils.debug("Poll state disabled. Retry in 1 second.");
                await sleep(1000);
                await pollState();
            } else {
                if (utils.is_debug()) utils.debug("Poll state (up to 1 minute).");
                let clientstate = getState();
                if (clientstate == undefined) {
                    clientstate = 0;
                }
                const response = await fetch(`/api/backgammon/longpollstate/${clientstate}`);
                if (response.status != 200) {
                    const jsonError = await response.json();
                    console.error(`Poll state error: ${jsonError.title} Retry in 5 seconds.`);
                    await sleep(5000);
                    await pollState();
                } else {
                    const serverState = await response.json();
                    if (utils.is_debug()) utils.debug(`Received server state ${serverState}.`);
                    if (pollStateEnabled && serverState > clientstate) {
                        if (utils.is_debug()) utils.debug("State has changed. Rerender.");
                        setState(serverState);
                        if (model && model.board) {
                            update();
                        }
                        else {
                            render();
                        }
                    }
                    await pollState();
                }
            }
        } catch (err) {
            console.error(`Poll state error: ${err} Retry in 10 seconds.`);
            await sleep(10000);
            await pollState();
        }
    };

    // --- public API

    return {
        renderInit: renderInit,
        pollState: pollState,
        onResize: onResize,
        loadImages: loadImages
    };
})();

export { backgammon };
