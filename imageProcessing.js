// Reference ball templates (shirt, bag, pants, shoe) loaded at startup
let ballTemplates = {
  shirt: null,
  bag: null,
  pants: null,
  shoe: null
};

// Load reference templates from PNG files
let templatesReadyPromise = null;

function loadReferenceTemplates() {
  if (templatesReadyPromise) return templatesReadyPromise;
  
  templatesReadyPromise = new Promise((resolve) => {
    const templates = ['shirt', 'bag', 'pants', 'shoe'];
    let loadedCount = 0;
    
    function checkDone() {
      loadedCount++;
      if (loadedCount === templates.length) {
        const loaded = Object.keys(ballTemplates).filter(k => ballTemplates[k] !== null);
        console.log('✓ All templates processed:', loaded.join(', '), `(${loaded.length}/4)`);
        resolve();
      }
    }
    
    for (let type of templates) {
      const url = `${type}.png`;
      const img = new Image();
      img.onload = function() {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        ballTemplates[type] = canvas;
        console.log(`✓ Template loaded: ${type}.png (${img.width}x${img.height})`);
        checkDone();
      };
      img.onerror = function() {
        console.error(`✗ Failed to load template: ${type}.png`);
        checkDone();
      };
      img.src = url;
    }
  });
  
  return templatesReadyPromise;
}

// Load templates immediately when script loads
loadReferenceTemplates();

function rgbToHex([r, g, b]) {
  const toHex = n => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function sampleCellEdges(ctx, x, y, w, h) {
  const points = [
    [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8],
    [0.5, 0.1], [0.5, 0.9], [0.1, 0.5], [0.9, 0.5]
  ];
  let samples = [];
  for (let [px, py] of points) {
    const sx = Math.floor(x + px * w);
    const sy = Math.floor(y + py * h);
    try {
      const p = ctx.getImageData(sx, sy, 1, 1).data;
      samples.push([p[0], p[1], p[2]]);
    } catch (e) {
      // ignore out-of-bounds
    }
  }
  return samples;
}

function averageRGB(samples) {
  if (!samples || samples.length === 0) return [0,0,0];
  let r=0,g=0,b=0;
  for (let [R,G,B] of samples) { r+=R; g+=G; b+=B; }
  const n = samples.length;
  return [Math.round(r/n), Math.round(g/n), Math.round(b/n)];
}

function kmeans(samples, k=4, maxIter=20) {
  // samples: array of [r,g,b]
  if (samples.length === 0) return {labels:[], centroids:[]};

  // Ensure k is not larger than number of samples
  k = Math.min(k, samples.length);

  // Deterministic centroid init: pick first sample, then iteratively choose the sample
  // with the maximum minimum distance to already chosen centroids (deterministic farthest heuristic)
  let centroids = [];
  centroids.push([...samples[0]]);
  while (centroids.length < k) {
    let bestIdx = -1;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      // compute distance squared to nearest existing centroid
      let minD = Infinity;
      for (let c of centroids) {
        const d = (s[0]-c[0])**2 + (s[1]-c[1])**2 + (s[2]-c[2])**2;
        if (d < minD) minD = d;
      }
      if (minD > bestDist) { bestDist = minD; bestIdx = i; }
    }
    centroids.push([...samples[bestIdx]]);
  }

  let labels = new Array(samples.length).fill(0);
  for (let iter=0; iter<maxIter; iter++) {
    // assign
    let changed = false;
    for (let i=0;i<samples.length;i++) {
      let best = 0, bestD = Infinity;
      for (let j=0;j<centroids.length;j++) {
        const d = (samples[i][0]-centroids[j][0])**2 + (samples[i][1]-centroids[j][1])**2 + (samples[i][2]-centroids[j][2])**2;
        if (d < bestD) { bestD = d; best = j; }
      }
      if (labels[i] !== best) { labels[i] = best; changed = true; }
    }
    // recompute
    let sums = Array.from({length:k},()=>[0,0,0]);
    let counts = Array(k).fill(0);
    for (let i=0;i<samples.length;i++) {
      const l = labels[i];
      sums[l][0]+=samples[i][0]; sums[l][1]+=samples[i][1]; sums[l][2]+=samples[i][2];
      counts[l]++;
    }
    for (let j=0;j<k;j++) {
      if (counts[j] > 0) {
        centroids[j][0] = Math.round(sums[j][0]/counts[j]);
        centroids[j][1] = Math.round(sums[j][1]/counts[j]);
        centroids[j][2] = Math.round(sums[j][2]/counts[j]);
      }
    }
    if (!changed) break;
  }
  return { labels, centroids };
}

function extractBoardFromImage(canvas) {
  // Make sure templates are loaded before attempting extraction
  // (they load async, so we access whatever is available at extraction time)
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;

  const cellW = width / 11;
  const cellH = height / 12;

  // Check if reference templates are available
  const availableTypes = Object.keys(ballTemplates).filter(t => ballTemplates[t] !== null);
  
  if (availableTypes.length === 0) {
    console.warn('No reference templates loaded yet. Falling back to auto-clustering.');
    // Fallback to old auto-clustering behavior (kept for robustness)
    return extractBoardUsingAutoClustering(canvas);
  }

  console.log('Using reference templates:', availableTypes);
  
  // Verify templates have pixel data
  for (let type of availableTypes) {
    const canvas = ballTemplates[type];
    const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
    const testPixel = ctx2d.getImageData(0, 0, 1, 1).data;
    const hasData = testPixel[0] + testPixel[1] + testPixel[2] + testPixel[3] > 0;
    console.log(`  ${type}: ${canvas.width}x${canvas.height}, pixel(0,0): rgba(${testPixel[0]},${testPixel[1]},${testPixel[2]},${testPixel[3]}), hasData: ${hasData}`);
  }

  // Sample a test cell from the screenshot to see if screenshot has data
  const testCellX = Math.floor(5 * cellW);
  const testCellY = Math.floor(5 * cellH);
  try {
    const testCellData = ctx.getImageData(testCellX, testCellY, 1, 1).data;
    console.log(`  Screenshot cell(5,5) at (${testCellX},${testCellY}): rgba(${testCellData[0]},${testCellData[1]},${testCellData[2]},${testCellData[3]})`);
  } catch (e) {
    console.error(`  Cannot sample screenshot:`, e);
  }

  // Template matching function: compare cell image to a reference template, return score [0..1]
  // Use a temporary canvas to avoid tainted canvas issues with file uploads
  const tempCellCanvas = document.createElement('canvas');
  tempCellCanvas.width = Math.floor(cellW);
  tempCellCanvas.height = Math.floor(cellH);
  const tempCellCtx = tempCellCanvas.getContext('2d', { willReadFrequently: true });
  
  function matchCellToTemplate(cellX, cellY, cw, ch, templateCanvas, dx=0, dy=0) {
    try {
      // Draw the cell region from the screenshot onto a fresh canvas (avoids taint)
      tempCellCtx.clearRect(0, 0, cw, ch);
      tempCellCtx.drawImage(canvas, cellX + dx, cellY + dy, cw, ch, 0, 0, cw, ch);
      
      const cellData = tempCellCtx.getImageData(0, 0, cw, ch);
      const cellPixels = cellData.data;
      const tctx = templateCanvas.getContext('2d', { willReadFrequently: true });
      const tw = templateCanvas.width;
      const th = templateCanvas.height;
      
      const step = 4; // sample every 4th pixel for speed
      let score = 0; let count = 0;
      
      for (let yy = 0; yy < ch; yy += step) {
        for (let xx = 0; xx < cw; xx += step) {
          const i = (yy * cw + xx) * 4;
          const cR = cellPixels[i], cG = cellPixels[i+1], cB = cellPixels[i+2];
          
          const tx = Math.floor(xx * tw / cw);
          const ty = Math.floor(yy * th / ch);
          const tData = tctx.getImageData(tx, ty, 1, 1).data;
          const tR = tData[0], tG = tData[1], tB = tData[2];
          
          const dist = Math.sqrt((cR - tR)**2 + (cG - tG)**2 + (cB - tB)**2);
          score += Math.max(0, 1 - dist / 255);
          count++;
        }
      }
      const result = count > 0 ? score / count : 0;
      // Debug: log first few matches
      if (cellX === 0 && cellY === 0 && dx === 0 && dy === 0) {
        console.log(`  [DEBUG] Cell(0,0) vs template ${tw}x${th}: score=${result.toFixed(3)}, samples=${count}`);
      }
      return result;
    } catch (e) {
      console.error('Match error at', cellX, cellY, ':', e);
      return 0;
    }
  }

  // Grid offset search to find best alignment
  const maxOffset = Math.max(2, Math.round(Math.min(cellW, cellH) * 0.15));
  let bestOffset = [0, 0];
  let bestTotal = -Infinity;

  console.log(`Starting offset search: maxOffset=${maxOffset}, testing ${(2*maxOffset+1)**2} offsets...`);
  
  // Collect first-pass scores at offset (0,0) to diagnose
  let firstPassScores = [];

  for (let oy = -maxOffset; oy <= maxOffset; oy++) {
    for (let ox = -maxOffset; ox <= maxOffset; ox++) {
      let total = 0;
      let offsetScores = [];
      
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 11; c++) {
          const x = Math.floor(c * cellW);
          const y = Math.floor(r * cellH);
          let best = 0;
          let bestType = null;
          for (let type of availableTypes) {
            const tpl = ballTemplates[type];
            const sc = matchCellToTemplate(x, y, Math.floor(cellW), Math.floor(cellH), tpl, ox, oy);
            if (sc > best) { best = sc; bestType = type; }
          }
          total += best;
          if (ox === 0 && oy === 0) {
            offsetScores.push(best);
          }
        }
      }
      
      if (ox === 0 && oy === 0) {
        firstPassScores = offsetScores;
        const avgScore = offsetScores.reduce((a,b)=>a+b,0) / offsetScores.length;
        const maxScore = Math.max(...offsetScores);
        const nonZero = offsetScores.filter(s=>s>0).length;
        console.log(`[Offset 0,0] Avg score: ${avgScore.toFixed(4)}, Max: ${maxScore.toFixed(4)}, Non-zero cells: ${nonZero}/132`);
      }
      
      if (total > bestTotal) { bestTotal = total; bestOffset = [ox, oy]; }
    }
  }

  console.log('Best alignment offset:', bestOffset, 'total score:', bestTotal);
  console.log(`Cell dimensions: ${Math.floor(cellW)}x${Math.floor(cellH)}, maxOffset: ${maxOffset}`);

  // Try multiple thresholds and pick the one with most labeled cells
  const thresholds = [0.25, 0.3, 0.35, 0.4, 0.45, 0.5];
  let bestChoice = null;
  window.lastBoardCandidates = [];

  for (let thr of thresholds) {
    let candidate = Array.from({length:12}, () => Array(11).fill(null));
    let labeledCount = 0;
    let totalScore = 0;

    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 11; c++) {
        const x = Math.floor(c * cellW);
        const y = Math.floor(r * cellH);
        
        let bestLabel = null;
        let bestScore = 0;
        
        for (let type of availableTypes) {
          const tpl = ballTemplates[type];
          const sc = matchCellToTemplate(x, y, Math.floor(cellW), Math.floor(cellH), tpl, bestOffset[0], bestOffset[1]);
          if (sc > bestScore) { bestScore = sc; bestLabel = type; }
        }
        
        totalScore += bestScore;
        if (bestScore > thr) {
          candidate[r][c] = bestLabel;
          labeledCount++;
        } else {
          candidate[r][c] = null;
        }
      }
    }

    const candidateObj = { threshold: thr, board: candidate, labeledCount, totalScore };
    window.lastBoardCandidates.push(candidateObj);
    
    if (!bestChoice || labeledCount > bestChoice.labeledCount || 
        (labeledCount === bestChoice.labeledCount && totalScore > bestChoice.totalScore)) {
      bestChoice = candidateObj;
    }
  }

  if (bestChoice) {
    console.log('Chosen threshold:', bestChoice.threshold, 'labeledCount:', bestChoice.labeledCount, 'totalScore:', bestChoice.totalScore);
    console.log('Board extracted (using reference templates):', bestChoice.board);
    return bestChoice.board;
  }

  console.warn('Failed to extract board using reference templates.');
  return Array.from({length:12}, () => Array(11).fill(null));
}

// Fallback: auto-cluster if reference templates unavailable
function extractBoardUsingAutoClustering(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;

  const cellW = width / 11;
  const cellH = height / 12;

  // Sample edges for all cells
  let samples = [];
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 11; c++) {
      const x = Math.floor(c * cellW);
      const y = Math.floor(r * cellH);
      const s = sampleCellEdges(ctx, x, y, Math.floor(cellW), Math.floor(cellH));
      const avg = averageRGB(s);
      samples.push(avg);
    }
  }

  // Try to find 4 clusters
  const K = 4;
  const { labels, centroids } = kmeans(samples, K, 30);

  let board = Array.from({length:12}, () => Array(11).fill(null));
  let idx = 0;
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 11; c++) {
      const l = labels[idx++];
      const [rr, gg, bb] = centroids[l];
      const max = Math.max(rr, gg, bb);
      board[r][c] = max < 50 ? null : `auto_c${l}`;
    }
  }

  console.log('Board extracted (auto-clustering fallback):', board);
  return board;
}

// Keep a lightweight template matcher if user wants manual templates later
function loadTemplate(type, file) {
  // Not used in automatic flow, kept for backward compatibility
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        ballTemplates[type] = ctx.getImageData(0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}