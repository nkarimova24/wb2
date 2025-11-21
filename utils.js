function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function insideBoard(r, c) {
  return r >= 0 && r < 12 && c >= 0 && c < 11;
}