function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function insideBoard(r, c) {
  // If a board is supplied as the third argument, use its dimensions.
  // Backwards-compatible: allow calls without board (defaults to 12x11).
  const args = Array.from(arguments);
  if (args.length >= 3 && args[2]) {
    const board = args[2];
    return r >= 0 && r < board.length && c >= 0 && c < board[0].length;
  }
  return r >= 0 && r < 12 && c >= 0 && c < 11;
}