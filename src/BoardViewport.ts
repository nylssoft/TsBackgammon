export function preserveBoardViewport(render: () => void): void {
    const board = document.querySelector<HTMLElement>(".backgammon-board-container.is-zoomed");
    const position = board && {
        left: board.scrollLeft,
        top: board.scrollTop,
        pageX: window.scrollX,
        pageY: window.scrollY,
    };

    render();

    if (position) {
        const newBoard = document.querySelector<HTMLElement>(".backgammon-board-container.is-zoomed");
        if (newBoard) {
            newBoard.scrollLeft = position.left;
            newBoard.scrollTop = position.top;
            window.scrollTo({ left: position.pageX, top: position.pageY, behavior: "instant" });
        }
    }
}
