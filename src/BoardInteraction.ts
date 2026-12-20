type Move = { from: number; to: number };

export function resolveBoardGesture(
    moves: Move[],
    selected: number | undefined,
    start: number | undefined,
    end: number | undefined,
): { selected: number | undefined; move?: Move } {
    const movable = (position: number | undefined): position is number =>
        position !== undefined && moves.some(move => move.from === position);
    const legalMove = (from: number, to: number | undefined): Move | undefined =>
        moves.find(move => move.from === from && move.to === to);

    if (start !== end) {
        if (!movable(start)) return { selected };
        const move = legalMove(start, end);
        return move ? { selected: undefined, move } : { selected: start };
    }

    if (start === undefined) return { selected };
    if (selected === start) return { selected: undefined };
    if (selected !== undefined) {
        const move = legalMove(selected, start);
        if (move) return { selected: undefined, move };
    }
    return { selected: movable(start) ? start : selected };
}
