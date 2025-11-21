let ballTemplates = {
  pink: null,
  purple: null,
  green: null,
  blue: null
};

async function loadTemplate(type, file) {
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

function extractBoardFromImage(canvas) {
  if (!ballTemplates.pink || !ballTemplates.purple || !ballTemplates.green || !ballTemplates.blue) {
    alert("Please load all ball templates first!");
    return null;
  }

  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;

  const cellW = width / 11;
  const cellH = height / 12;

  let board = [];

  for (let r = 0; r < 12; r++) {
    board[r] = [];
    for (let c = 0; c < 11; c++) {
      const x = Math.floor(c * cellW);
      const y = Math.floor(r * cellH);
      const cellWidth = Math.floor(cellW);
      const cellHeight = Math.floor(cellH);

      // Extract cell image
      const cellImageData = ctx.getImageData(x, y, cellWidth, cellHeight);

      // Match against templates
      const scores = {
        pink: matchTemplate(cellImageData, ballTemplates.pink),
        purple: matchTemplate(cellImageData, ballTemplates.purple),
        green: matchTemplate(cellImageData, ballTemplates.green),
        blue: matchTemplate(cellImageData, ballTemplates.blue)
      };

      // Find best match
      let bestType = null;
      let bestScore = -1;
      for (let [type, score] of Object.entries(scores)) {
        if (score > bestScore) {
          bestScore = score;
          bestType = type;
        }
      }

      // Only classify if score is above threshold
      board[r][c] = bestScore > 0.35 ? bestType : null;

      if (r < 2) {
        console.log(`Cell [${r},${c}]: scores=${JSON.stringify(scores)}, best=${bestType}(${bestScore.toFixed(2)})`);
      }
    }
  }

  console.log("Board extracted:", board);
  return board;
}

function matchTemplate(cellImageData, templateImageData) {
  // Improved template matching using multiple techniques
  const cellData = cellImageData.data;
  const templateData = templateImageData.data;

  // Resize/normalize both to same size for better comparison
  const cellWidth = Math.sqrt(cellData.length / 4);
  const cellHeight = cellWidth;
  const templateWidth = Math.sqrt(templateData.length / 4);
  const templateHeight = templateWidth;

  let colorMatch = 0;
  let edgeMatch = 0;
  let pixelCount = 0;

  // Compare pixels with stride for performance
  const step = Math.max(1, Math.floor(Math.min(cellData.length, templateData.length) / 1000));
  
  for (let i = 0; i < Math.min(cellData.length, templateData.length); i += step * 4) {
    const cR = cellData[i];
    const cG = cellData[i + 1];
    const cB = cellData[i + 2];
    const cA = cellData[i + 3];
    
    const tR = templateData[i];
    const tG = templateData[i + 1];
    const tB = templateData[i + 2];
    const tA = templateData[i + 3];

    // Skip fully transparent pixels
    if (cA < 50 || tA < 50) continue;

    // Calculate color distance (0-1, where 1 is perfect match)
    const rDiff = Math.abs(cR - tR) / 255;
    const gDiff = Math.abs(cG - tG) / 255;
    const bDiff = Math.abs(cB - tB) / 255;
    
    const colorDistance = (rDiff + gDiff + bDiff) / 3;
    colorMatch += Math.max(0, 1 - colorDistance * 1.2); // Slightly penalize differences
    
    pixelCount++;
  }

  if (pixelCount === 0) return 0;
  
  // Return normalized correlation score
  const score = colorMatch / pixelCount;
  return Math.min(1, score); // Clamp to 0-1
}