function getCluster(board, r, c) {
  const color = board[r][c];
  if (!color) return [];

  let stack = [[r,c]];
  let visited = {};
  let cluster = [];

  while (stack.length) {
    let [rr, cc] = stack.pop();
    let key = rr + "," + cc;
    if (visited[key]) continue;
    visited[key] = true;

    if (board[rr][cc] === color) {
      cluster.push([rr,cc]);

      for (let [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        let nr = rr+dr, nc = cc+dc;
        // Use a board-aware insideBoard to handle dynamic width after gravity/shift
        if (insideBoard(nr, nc, board) && board[nr][nc] === color)
          stack.push([nr,nc]);
      }
    }
  }
  return cluster;
}

function applyGravity(board) {
  const width = board[0].length;
  
  // Step 1: Apply vertical gravity - balls fall down in each column
  for (let c = 0; c < width; c++) {
    let col = [];
    for (let r = 0; r < 12; r++) if (board[r][c] !== null) col.push(board[r][c]);
    while (col.length < 12) col.unshift(null);
    for (let r = 0; r < 12; r++) board[r][c] = col[r];
  }

  // Step 2: Find non-empty columns and shift left
  let nonEmptyCols = [];
  for (let c = 0; c < width; c++) {
    let isEmpty = true;
    for (let r = 0; r < 12; r++) if (board[r][c]) isEmpty = false;
    if (!isEmpty) nonEmptyCols.push(c);
  }

  // Create new board with only non-empty columns
  let newBoard = Array.from({length:12},()=>Array(nonEmptyCols.length).fill(null));
  for (let i = 0; i < nonEmptyCols.length; i++) {
    for (let r = 0; r < 12; r++) {
      newBoard[r][i] = board[r][nonEmptyCols[i]];
    }
  }

  return newBoard;
}

function removeCluster(board, cluster) {
  let b = deepCopy(board);
  for (let [r,c] of cluster) b[r][c] = null;
  return applyGravity(b);
}

function isSolved(board) {
  return board.every(row => row.every(cell => cell === null));
}

function solveBoard(board) {
  const start = Date.now();
  const timeLimitMs = (typeof window !== 'undefined' && window.solverTimeLimitMs) ? window.solverTimeLimitMs : 8000; // ms
  let visited = new Set();

  // Try DFS with pruning instead of BFS for better performance
  function dfs(b, steps, depth) {
    // Time cutoff
    if (Date.now() - start > timeLimitMs) return null;

    // Limit depth to prevent infinite recursion
    if (depth > 100) return null;

    let key = JSON.stringify(b);
    if (visited.has(key)) return null;
    visited.add(key);

    if (isSolved(b)) return steps;

    const width = b[0].length;

    // Enumerate unique clusters (avoid duplicate moves for multiple cells in same cluster)
    let moves = [];
    let seen = {};
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < width; c++) {
        if (!b[r][c]) continue;
        const keyPos = r + ',' + c;
        if (seen[keyPos]) continue;

        const cluster = getCluster(b, r, c);
        if (cluster.length < 2) continue;

        // mark all cells in this cluster as seen
        for (let [rr, cc] of cluster) seen[rr+','+cc] = true;

        moves.push({ r, c, cluster, clusterSize: cluster.length });
      }
    }

    // Sort by cluster size (larger first) - greedy heuristic
    moves.sort((a, b) => b.clusterSize - a.clusterSize);

    // Try each move
    for (let move of moves) {
      let newBoard = removeCluster(b, move.cluster);
      let result = dfs(newBoard, [...steps, { click: [move.r, move.c], clusterSize: move.clusterSize }], depth + 1);
      if (result) return result;
    }

    return null;
  }

  return dfs(deepCopy(board), [], 0);
}