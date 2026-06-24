// CanvasFlow Whiteboard Engine

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const canvas = document.getElementById('whiteboard');
  const ctx = canvas.getContext('2d');
  const brushCursor = document.getElementById('brush-cursor');
  const statusHUD = document.getElementById('status-hud');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const flashIndicator = document.getElementById('flash-indicator');
  const toastContainer = document.getElementById('toast-container');
  const appContainer = document.getElementById('app-container');

  // Toolbar Elements
  const colorPalette = document.getElementById('color-palette');
  const customColorBtn = document.getElementById('custom-color-btn');
  const customColorPicker = document.getElementById('custom-color-picker');
  const penSizeSlider = document.getElementById('pen-size');
  const sizeDisplay = document.getElementById('size-display');
  const gridControls = document.getElementById('grid-controls');
  const undoBtn = document.getElementById('undo-btn');
  const redoBtn = document.getElementById('redo-btn');
  const exportBtn = document.getElementById('export-btn');

  // Application State
  let isTracking = false;
  let currentColor = '#ffffff';
  let currentSize = 4;
  let currentGrid = 'grid-dots';
  
  // Stroke tracking points for smoothing
  let points = [];
  
  // History Stacks (Undo/Redo)
  let undoStack = [];
  let redoStack = [];
  const MAX_HISTORY = 30;

  // Double-right-click timer
  let lastRightClickTime = 0;
  const DOUBLE_RIGHT_CLICK_DELAY = 280; // ms

  // Initialize Canvas Size
  function initCanvas() {
    // Create temporary canvas to hold current drawings during resize
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    
    // Copy content if width/height are valid
    if (canvas.width > 0 && canvas.height > 0) {
      tempCtx.drawImage(canvas, 0, 0);
    }

    // Set new dimensions (accounting for device pixel ratio for sharp lines)
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    // Restore contents
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    if (tempCanvas.width > 0 && tempCanvas.height > 0) {
      ctx.drawImage(tempCanvas, 0, 0, tempCanvas.width / dpr, tempCanvas.height / dpr);
    }
  }

  // Setup Canvas
  initCanvas();
  window.addEventListener('resize', initCanvas);

  // --- STATE MANAGEMENT ---

  function startTracking(x, y) {
    if (isTracking) return;
    
    // Save state before starting the new path
    saveCanvasState();
    
    isTracking = true;
    appContainer.classList.add('drawing-active');
    
    statusDot.className = 'status-dot active';
    statusText.textContent = 'Tracking Active';
    
    // Clear previous points and initialize path at starting mouse coords
    points = [{ x, y }];
    
    // Setup drawing settings
    ctx.lineWidth = currentSize;
    ctx.strokeStyle = currentColor;
    ctx.fillStyle = currentColor;
    
    // Show cursor follower
    updateCursorFollower(x, y);
    brushCursor.style.display = 'block';
    
    showToast('Pen Active - Draw by moving mouse');
  }

  function stopTracking() {
    if (!isTracking) return;
    
    isTracking = false;
    appContainer.classList.remove('drawing-active');
    
    statusDot.className = 'status-dot paused';
    statusText.textContent = 'Pen Paused';
    
    // End current stroke path
    points = [];
    
    // Hide cursor follower
    brushCursor.style.display = 'none';
    
    showToast('Drawing Paused');
  }

  function toggleTracking(x, y) {
    if (isTracking) {
      stopTracking();
    } else {
      startTracking(x, y);
    }
  }

  function clearCanvas() {
    // Save state before clearing, allowing undo of clear operation!
    saveCanvasState();
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Play flash clear animation
    flashIndicator.classList.remove('flash-active');
    void flashIndicator.offsetWidth; // Trigger reflow to restart animation
    flashIndicator.classList.add('flash-active');
    
    showToast('Canvas Cleared');
  }

  // --- DRAWING ENGINE ---

  function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    // Return relative coordinates (independent of CSS sizing or high DPR scale)
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function handleMouseMove(e) {
    const pos = getMousePos(e);
    
    // Update cursor follower position & style
    updateCursorFollower(e.clientX, e.clientY);

    if (!isTracking) return;

    points.push({ x: pos.x, y: pos.y });

    if (points.length < 3) {
      // Draw a tiny dot if we don't have enough points for a Bezier curve yet
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, currentSize / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Drawing with Quadratic Bezier curves for smooth strokes (prevents jagged angles)
    ctx.beginPath();
    ctx.moveTo(points[points.length - 3].x, points[points.length - 3].y);
    
    // Midpoint between last two points
    const xc1 = (points[points.length - 3].x + points[points.length - 2].x) / 2;
    const yc1 = (points[points.length - 3].y + points[points.length - 2].y) / 2;
    
    // Midpoint between current point and previous point
    const xc2 = (points[points.length - 2].x + points[points.length - 1].x) / 2;
    const yc2 = (points[points.length - 2].y + points[points.length - 1].y) / 2;

    ctx.lineTo(xc1, yc1);
    ctx.quadraticCurveTo(points[points.length - 2].x, points[points.length - 2].y, xc2, yc2);
    
    ctx.stroke();
  }

  function updateCursorFollower(x, y) {
    brushCursor.style.left = `${x}px`;
    brushCursor.style.top = `${y}px`;
    brushCursor.style.width = `${currentSize}px`;
    brushCursor.style.height = `${currentSize}px`;
    brushCursor.style.backgroundColor = currentColor;
    brushCursor.style.boxShadow = `0 0 10px ${currentColor}`;
  }

  // --- MOUSE LISTENERS ---

  // Double left-click to start pen tracking
  canvas.addEventListener('dblclick', (e) => {
    if (e.button === 0) { // Left mouse button
      const pos = getMousePos(e);
      toggleTracking(pos.x, pos.y);
    }
  });

  // Handle mousedown for right-click logic
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) { // Right mouse button
      e.preventDefault();
      
      const currentTime = Date.now();
      const timeDiff = currentTime - lastRightClickTime;
      
      if (timeDiff < DOUBLE_RIGHT_CLICK_DELAY) {
        // Double right-click: Clear Canvas
        clearCanvas();
        lastRightClickTime = 0; // reset
      } else {
        // Single right-click: Pause tracking
        stopTracking();
        lastRightClickTime = currentTime;
      }
    }
  });

  // Prevent default context menu
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  // Pause drawing if mouse leaves canvas boundaries (prevents strange line extensions)
  canvas.addEventListener('mouseleave', () => {
    if (isTracking) {
      // Just temporarily pause stroke paths
      points = [];
      brushCursor.style.display = 'none';
    }
  });

  canvas.addEventListener('mouseenter', (e) => {
    if (isTracking) {
      const pos = getMousePos(e);
      points = [{ x: pos.x, y: pos.y }];
      brushCursor.style.display = 'block';
    }
  });

  window.addEventListener('mousemove', handleMouseMove);

  // --- UNDO / REDO / HISTORY SYSTEM ---

  function saveCanvasState() {
    // Keep stack within bounds
    if (undoStack.length >= MAX_HISTORY) {
      undoStack.shift();
    }
    
    // Save raw pixel data
    const state = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStack.push(state);
    
    // Clear redo stack on new action
    redoStack = [];
    updateUndoRedoButtons();
  }

  function undo() {
    if (undoStack.length === 0) return;
    
    // Save current state to redo stack
    const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
    redoStack.push(currentState);
    
    // Restore previous state
    const previousState = undoStack.pop();
    ctx.putImageData(previousState, 0, 0);
    
    updateUndoRedoButtons();
    showToast('Undo');
  }

  function redo() {
    if (redoStack.length === 0) return;
    
    // Save current state to undo stack
    const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStack.push(currentState);
    
    // Restore next state
    const nextState = redoStack.pop();
    ctx.putImageData(nextState, 0, 0);
    
    updateUndoRedoButtons();
    showToast('Redo');
  }

  function updateUndoRedoButtons() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
  }

  // Bind history buttons
  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);

  // Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Esc)
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
    if (e.key === 'Escape') {
      stopTracking();
    }
  });

  // --- TOOLBAR CONTROLS ---

  // Pen Preset Color Selection
  colorPalette.addEventListener('click', (e) => {
    const dot = e.target.closest('.color-dot');
    if (!dot) return;

    // Reset active states
    document.querySelectorAll('.color-dot, .custom-color-btn').forEach(el => el.classList.remove('active'));
    
    dot.classList.add('active');
    currentColor = dot.dataset.color;
    
    // Synchronize stroke settings
    ctx.strokeStyle = currentColor;
    ctx.fillStyle = currentColor;
    
    // Update cursor follower color immediately
    brushCursor.style.backgroundColor = currentColor;
    brushCursor.style.boxShadow = `0 0 10px ${currentColor}`;
  });

  // Custom Color Picker Interaction
  customColorPicker.addEventListener('input', (e) => {
    currentColor = e.target.value;
    ctx.strokeStyle = currentColor;
    ctx.fillStyle = currentColor;
    
    // Set custom button active
    document.querySelectorAll('.color-dot, .custom-color-btn').forEach(el => el.classList.remove('active'));
    customColorBtn.classList.add('active');
    
    // Update follower
    brushCursor.style.backgroundColor = currentColor;
    brushCursor.style.boxShadow = `0 0 10px ${currentColor}`;
  });

  customColorPicker.addEventListener('change', (e) => {
    showToast(`Custom Color: ${e.target.value.toUpperCase()}`);
  });

  // Pen Size Slider
  penSizeSlider.addEventListener('input', (e) => {
    currentSize = parseInt(e.target.value);
    sizeDisplay.textContent = `${currentSize}px`;
    ctx.lineWidth = currentSize;
    
    // Dynamic resize of follower
    brushCursor.style.width = `${currentSize}px`;
    brushCursor.style.height = `${currentSize}px`;
  });

  // Background Grid Control
  gridControls.addEventListener('click', (e) => {
    const btn = e.target.closest('.action-btn');
    if (!btn) return;

    // Toggle active state
    gridControls.querySelectorAll('.action-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // Remove existing grid class
    canvas.classList.remove('grid-dots', 'grid-lines', 'grid-blueprint', 'grid-none');
    
    // Apply new grid
    currentGrid = btn.dataset.grid;
    if (currentGrid !== 'grid-none') {
      canvas.classList.add(currentGrid);
    }
    
    showToast(`Grid changed to: ${btn.textContent}`);
  });

  // --- EXPORT FUNCTIONALITY ---

  exportBtn.addEventListener('click', () => {
    // Create an export canvas to merge background grid + drawings
    const exportCanvas = document.createElement('canvas');
    const exportCtx = exportCanvas.getContext('2d');
    
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    
    exportCtx.scale(dpr, dpr);

    // 1. Fill base background color depending on grid selection
    if (currentGrid === 'grid-blueprint') {
      exportCtx.fillStyle = '#0b1a30';
    } else {
      exportCtx.fillStyle = '#0b0d14'; // base dark canvas bg
    }
    exportCtx.fillRect(0, 0, width, height);

    // 2. Draw background grid onto exported image
    if (currentGrid === 'grid-dots') {
      exportCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      const dotSpacing = 28;
      for (let x = 0; x < width; x += dotSpacing) {
        for (let y = 0; y < height; y += dotSpacing) {
          exportCtx.beginPath();
          exportCtx.arc(x, y, 1.5, 0, Math.PI * 2);
          exportCtx.fill();
        }
      }
    } else if (currentGrid === 'grid-lines') {
      exportCtx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      exportCtx.lineWidth = 1;
      const lineSpacing = 40;
      for (let x = 0; x < width; x += lineSpacing) {
        exportCtx.beginPath();
        exportCtx.moveTo(x, 0);
        exportCtx.lineTo(x, height);
        exportCtx.stroke();
      }
      for (let y = 0; y < height; y += lineSpacing) {
        exportCtx.beginPath();
        exportCtx.moveTo(0, y);
        exportCtx.lineTo(width, y);
        exportCtx.stroke();
      }
    } else if (currentGrid === 'grid-blueprint') {
      exportCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      exportCtx.lineWidth = 1;
      const lineSpacing = 30;
      for (let x = 0; x < width; x += lineSpacing) {
        exportCtx.beginPath();
        exportCtx.moveTo(x, 0);
        exportCtx.lineTo(x, height);
        exportCtx.stroke();
      }
      for (let y = 0; y < height; y += lineSpacing) {
        exportCtx.beginPath();
        exportCtx.moveTo(0, y);
        exportCtx.lineTo(width, y);
        exportCtx.stroke();
      }
    }

    // 3. Draw main canvas drawings on top
    exportCtx.drawImage(canvas, 0, 0, width, height);

    // 4. Download file
    const link = document.createElement('a');
    link.download = `whiteboard-${Date.now()}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
    
    showToast('Whiteboard exported as PNG!');
  });

  // --- TOAST NOTIFICATIONS ---

  function showToast(message) {
    // Clear older toasts if there are too many (keep max 3)
    while (toastContainer.children.length >= 3) {
      toastContainer.removeChild(toastContainer.firstChild);
    }

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toastContainer.appendChild(toast);

    // Auto-remove toast from DOM after animation completes
    setTimeout(() => {
      if (toast && toast.parentNode === toastContainer) {
        toastContainer.removeChild(toast);
      }
    }, 2500);
  }

  // Initial feedback button update
  updateUndoRedoButtons();
  
  // Welcome toast
  showToast('Welcome! Double Left-Click on canvas to draw.');
});
