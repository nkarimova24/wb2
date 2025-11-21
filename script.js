const upload = document.getElementById("imageUpload");
const canvas = document.getElementById("boardCanvas");
const output = document.getElementById("output");
const stepContainer = document.getElementById("stepContainer");
const stepInfo = document.getElementById("stepInfo");
const stepCanvas = document.getElementById("stepCanvas");
const nextStepBtn = document.getElementById("nextStepBtn");
const prevStepBtn = document.getElementById("prevStepBtn");
const solveBtn = document.getElementById("solveBtn");
const templatesLoaded = document.getElementById("templatesLoaded");

const templateInputs = {
  pink: document.getElementById("templatePink"),
  purple: document.getElementById("templatePurple"),
  green: document.getElementById("templateGreen"),
  blue: document.getElementById("templateBlue")
};

let board = null;
let originalImage = null;
let currentSteps = [];
let currentStepIndex = 0;
let templatesReady = false;

// Load templates
for (let [type, input] of Object.entries(templateInputs)) {
  input.addEventListener("change", async (e) => {
    if (e.target.files[0]) {
      await loadTemplate(type, e.target.files[0]);
      
      // Check if all templates are loaded
      const allLoaded = templateInputs.pink.files[0] && templateInputs.purple.files[0] && 
                       templateInputs.green.files[0] && templateInputs.blue.files[0];
      
      if (allLoaded) {
        templatesReady = true;
        templatesLoaded.textContent = "✓ All templates loaded! Now upload your board.";
        solveBtn.disabled = false;
      }
    }
  });
}

upload.addEventListener("change", async (e) => {
  if (!templatesReady) {
    output.textContent = "Please load all ball templates first!";
    return;
  }

  const file = e.target.files[0];
  const img = new Image();
  img.src = URL.createObjectURL(file);

  await new Promise(res => img.onload = res);

  canvas.width = img.width;
  canvas.height = img.height;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);

  // Store the original image data
  originalImage = ctx.getImageData(0, 0, canvas.width, canvas.height);

  board = extractBoardFromImage(canvas);

  if (!board) {
    output.textContent = "Error extracting board!";
    return;
  }

  output.textContent = "Board loaded.\n";
  output.textContent += JSON.stringify(board, null, 2);
  
  // Hide step container on new image load
  stepContainer.style.display = "none";
});

document.getElementById("solveBtn").addEventListener("click", () => {
  if (!board) {
    output.textContent = "Upload an image first.";
    return;
  }

  output.textContent = "Solving...\n";

  setTimeout(() => {
    console.log("Current board state:", board);
    console.log("Board dimensions:", board.length, "x", board[0].length);
    
    const steps = solveBoard(board);
    if (!steps) {
      output.textContent += "No solution found.";
      stepContainer.style.display = "none";
    } else {
      currentSteps = steps;
      currentStepIndex = 0;
      stepContainer.style.display = "block";
      
      let result = `Solution found with ${steps.length} steps!\n\n`;
      steps.forEach((s, i) => {
        result += `Step ${i+1}: Click (${s.click[0]},${s.click[1]}) - removes ${s.clusterSize}\n`;
      });
      output.textContent = result;
      
      console.log("All steps:", steps);
      
      // Show first step
      displayStep(0);
    }
  }, 50);
});

nextStepBtn.addEventListener("click", () => {
  if (currentStepIndex < currentSteps.length - 1) {
    currentStepIndex++;
    displayStep(currentStepIndex);
  }
});

prevStepBtn.addEventListener("click", () => {
  if (currentStepIndex > 0) {
    currentStepIndex--;
    displayStep(currentStepIndex);
  }
});

function displayStep(stepIndex) {
  if (!currentSteps || stepIndex >= currentSteps.length) return;

  const step = currentSteps[stepIndex];
  const [clickRow, clickCol] = step.click;

  // Simulate the board state after all previous steps
  let boardState = deepCopy(board);
  for (let i = 0; i < stepIndex; i++) {
    const prevStep = currentSteps[i];
    const cluster = getCluster(boardState, prevStep.click[0], prevStep.click[1]);
    boardState = removeCluster(boardState, cluster);
  }

  // Calculate canvas dimensions based on current board width
  const boardWidth = boardState[0].length;
  const cellW = originalImage.width / 11; // Original cell width
  const cellH = originalImage.height / 12;
  
  stepCanvas.width = cellW * boardWidth;
  stepCanvas.height = originalImage.height;
  
  const ctx = stepCanvas.getContext("2d");
  
  // Redraw the board
  drawBoard(ctx, boardState, stepCanvas.width, stepCanvas.height);

  // Highlight the cell to click
  const x = clickCol * cellW;
  const y = clickRow * cellH;

  // Draw a pulsing circle around the cell to click
  ctx.strokeStyle = "#00FF00";
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(x + cellW / 2, y + cellH / 2, cellW / 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Update step info
  stepInfo.textContent = `Step ${stepIndex + 1} of ${currentSteps.length}: Click the highlighted ball (removes ${step.clusterSize} balls)`;

  // Update button states
  prevStepBtn.disabled = stepIndex === 0;
  nextStepBtn.disabled = stepIndex === currentSteps.length - 1;
}

function drawBoard(ctx, boardState, width, height) {
  const boardWidth = boardState[0].length;
  const cellW = width / boardWidth;
  const cellH = height / 12;

  // Clear canvas
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, width, height);

  // Draw grid
  ctx.strokeStyle = "#333";
  ctx.lineWidth = 1;
  for (let r = 0; r <= 12; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * cellH);
    ctx.lineTo(width, r * cellH);
    ctx.stroke();
  }
  for (let c = 0; c <= boardWidth; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cellW, 0);
    ctx.lineTo(c * cellW, height);
    ctx.stroke();
  }

  // Define color mappings
  const colorMap = {
    red: "#FF4444",
    green: "#44FF44",
    blue: "#4444FF",
    yellow: "#FFFF44",
    purple: "#BB44FF",
    pink: "#FF88DD",
    brown: "#AA6644"
  };

  // Draw balls
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < boardWidth; c++) {
      const color = boardState[r][c];
      if (color) {
        const x = c * cellW + cellW / 2;
        const y = r * cellH + cellH / 2;
        const radius = Math.min(cellW, cellH) / 2.5;

        ctx.fillStyle = colorMap[color] || "#999";
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Add border
        ctx.strokeStyle = "#333";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}